// Nöbet hesabı. Sunucudaki karşılığı sunucu/motor.php; ikisi test/karsilastir.mjs ile birbirine karşı sınanır.
// Gün i = bu haftanın Pazartesi'sinden itibaren gün sayısı (kurumun saat dilimine göre).
import { dil, t } from './dil.js';

const iki = (n) => String(n).padStart(2, '0');
const gunNo = (s) => { const [y, a, g] = s.split('-').map(Number); return Math.round(Date.UTC(y, a - 1, g) / 864e5); };
const gunIso = (n) => new Date(n * 864e5).toISOString().slice(0, 10);
const haftaGunu = (n) => (((n + 3) % 7) + 7) % 7; // 0 = Pazartesi (1 Ocak 1970 Perşembe)

/** Verilen saat dilimindeki tarih ve saat. */
function suAn(dilim, sabit) {
  if (sabit) return sabit; // yalnız sınama
  const d = new Date();
  if (dilim) {
    try {
      const p = Object.fromEntries(new Intl.DateTimeFormat('en-CA', { timeZone: dilim, year: 'numeric', month: '2-digit', day: '2-digit', hour: '2-digit', minute: '2-digit', hourCycle: 'h23' })
        .formatToParts(d).map((x) => [x.type, x.value]));
      return { tarih: `${p.year}-${p.month}-${p.day}`, saat: `${p.hour}:${p.minute}` };
    } catch { /* bilinmeyen dilim: tarayıcının saati */ }
  }
  return { tarih: `${d.getFullYear()}-${iki(d.getMonth() + 1)}-${iki(d.getDate())}`, saat: `${iki(d.getHours())}:${iki(d.getMinutes())}` };
}

let SIMDI = suAn();
let PAZARTESI = gunNo(SIMDI.tarih) - haftaGunu(gunNo(SIMDI.tarih));
export let BUGUN = gunNo(SIMDI.tarih) - PAZARTESI;

export const iso = (i) => gunIso(PAZARTESI + i);
export const indeks = (s) => gunNo(s) - PAZARTESI;

export function tarih(i) {
  const d = new Date((PAZARTESI + i) * 864e5);
  const yer = dil() === 'en' ? 'en-GB' : 'tr-TR';
  const al = (secenek) => new Intl.DateTimeFormat(yer, { ...secenek, timeZone: 'UTC' }).format(d);
  return { gun: d.getUTCDate(), ay: al({ month: 'long' }), uzunGun: al({ weekday: 'long' }), kisaGun: al({ weekday: 'short' }), haftaSonu: haftaGunu(PAZARTESI + i) > 4 };
}
export const gunBasligi = (i) => (i === BUGUN ? t('Bugün') : i === BUGUN + 1 ? t('Yarın') : tarih(i).uzunGun);
export function aralikYazisi(a, b) {
  const x = tarih(a), y = tarih(b);
  if (a === b) return `${x.gun} ${x.ay}`;
  return x.ay === y.ay ? `${x.gun} – ${y.gun} ${y.ay}` : `${x.gun} ${x.ay} – ${y.gun} ${y.ay}`;
}

export const sade = (s) =>
  s.toLocaleLowerCase('tr').replace(/ç/g, 'c').replace(/ğ/g, 'g').replace(/ı/g, 'i').replace(/i̇/g, 'i').replace(/ö/g, 'o').replace(/ş/g, 's').replace(/ü/g, 'u');

const BOS = { ben: { id: 0, yonetici: false, yonettigi: [] }, kisiler: [], ekipler: [], siralar: [], degisiklikler: [], yokluklar: [], tatiller: [], kurum: {} };
let M = BOS;
let kisiHaritasi = new Map();

export function modelKur(ham) {
  SIMDI = suAn(ham.kurum?.saatDilimi, ham.simdi);
  PAZARTESI = gunNo(SIMDI.tarih) - haftaGunu(gunNo(SIMDI.tarih));
  BUGUN = gunNo(SIMDI.tarih) - PAZARTESI;
  const kisiler = ham.kisiler.map((k) => ({ ...k, tel: k.telefon }));
  kisiHaritasi = new Map(kisiler.map((k) => [k.id, k]));
  M = {
    ...BOS,
    ...ham,
    kisiler,
    ekipler: ham.ekipler.map((e) => ({ ...e, sistemler: e.sistemler.split(/[,\n]/).map((s) => s.trim()).filter(Boolean), sistemMetni: e.sistemler })),
    siralar: [...ham.siralar].sort((a, b) => a.baslangic.localeCompare(b.baslangic) || a.id - b.id),
  };
  return M;
}

export const model = () => M;
export const kisi = (id) => kisiHaritasi.get(id) || null;
export const ekip = (id) => M.ekipler.find((e) => e.id === id) || null;
export const yonetebilir = (e) => M.ben.yonetici || M.ben.yonettigi.includes(e.id);
export const uyeler = (e) => e.uyeler.map((u) => ({ ...u, ...kisi(u.kisi) })).filter((u) => u.ad);
export const lider = (e) => { const u = uyeler(e); return u.find((x) => x.rol === 'sorumlu') || u.find((x) => x.rol === 'vekil') || null; };
export const sonSira = (e) => M.siralar.filter((s) => s.ekip === e.id).sort((a, b) => a.id - b.id).pop() || null;
export const tatil = (i) => M.tatiller.find((x) => x.tarih === iso(i))?.ad || null;

// ---- rotasyon (gün numarasıyla) ----
function gecerliSira(e, g, siralar = M.siralar) {
  const s = gunIso(g);
  let bulunan = null;
  for (const x of siralar) if (x.ekip === e.id && x.baslangic <= s) bulunan = x;
  return bulunan;
}

/** [ilk, g) aralığındaki hafta içi gün sayısı. */
function haftaIciSayisi(ilk, g) {
  const tam = Math.floor((g - ilk) / 7);
  let n = tam * 5;
  for (let x = ilk + tam * 7; x < g; x++) if (haftaGunu(x) < 5) n++;
  return n;
}

function rota(e, g, siralar) {
  const s = gecerliSira(e, g, siralar);
  if (!s || !s.kisiler.length) return null;
  const ilk = gunNo(s.baslangic);
  const periyot = s.periyot || 7;
  const ayri = s.haftaSonu?.length;
  let liste = s.kisiler;
  let idx;
  if (ayri && haftaGunu(g) > 4) {
    // Hafta sonu sırası: her hafta sonu bir kişi. İlk hafta sonu, başlangıçtan sonraki (Pazar başlarsa o) hafta sonu.
    const cumartesi = haftaGunu(g) === 5 ? g : g - 1;
    const ilkCumartesi = ilk - 1 + ((5 - haftaGunu(ilk - 1) + 7) % 7);
    liste = s.haftaSonu;
    idx = Math.max(0, Math.floor((cumartesi - ilkCumartesi) / 7));
  } else if (ayri && periyot < 7) {
    idx = Math.floor(haftaIciSayisi(ilk, g) / periyot);
  } else {
    idx = Math.floor((g - ilk) / periyot);
  }
  const asil = liste[idx % liste.length];
  let yedek = null;
  if (s.yedek?.length) {
    yedek = s.yedek[idx % s.yedek.length];
    if (yedek === asil) yedek = s.yedek[(idx + 1) % s.yedek.length];
    if (yedek === asil) yedek = null;
  }
  return { asil, yedek, sira: liste, saat: s.saat };
}

/** Henüz kaydedilmemiş bir sıranın ilk devirleri: [{i, kisi, yedek, haftaSonu}] */
export function siraOnizle(taslak, adet = 8) {
  if (!taslak.baslangic || !taslak.kisiler?.length) return [];
  const liste = [{ ...taslak, id: 1, ekip: -1 }];
  const sonuc = [];
  let once = null;
  const ilk = gunNo(taslak.baslangic);
  for (let g = ilk; g < ilk + 400 && sonuc.length < adet; g++) {
    const r = rota({ id: -1 }, g, liste);
    if (!r) continue;
    const anahtar = r.asil + ':' + (taslak.haftaSonu?.length ? haftaGunu(g) > 4 : '');
    if (anahtar !== once) sonuc.push({ i: g - PAZARTESI, kisi: r.asil, yedek: r.yedek, haftaSonu: !!taslak.haftaSonu?.length && haftaGunu(g) > 4 });
    once = anahtar;
  }
  return sonuc;
}

/** Kayıtlı sıradan düzenlemeye başlarken: yeni başlangıç günü ve o güne göre döndürülmüş listeler. */
export function siraTaslagi(e) {
  const son = sonSira(e);
  if (!son) return null;
  const periyot = son.periyot || 7;
  let g = gunNo(son.baslangic);
  const bugunNo = PAZARTESI + BUGUN;
  if (g <= bugunNo) g += (Math.floor((bugunNo - g) / periyot) + 1) * periyot;
  const dondur = (liste, kim) => {
    const n = liste ? liste.indexOf(kim) : -1;
    return n > 0 ? [...liste.slice(n), ...liste.slice(0, n)] : liste;
  };
  const kayitli = [son];
  let hafta = g;
  while (haftaGunu(hafta) > 4) hafta++;
  let sonu = g;
  while (haftaGunu(sonu) !== 5) sonu++;
  const r = rota(e, hafta, kayitli);
  return {
    baslangic: gunIso(g), saat: son.saat, periyot,
    kisiler: dondur(son.kisiler, r?.asil),
    haftaSonu: son.haftaSonu ? dondur(son.haftaSonu, rota(e, sonu, kayitli)?.asil) : null,
    yedek: son.yedek ? dondur(son.yedek, r?.yedek) : null,
  };
}

/** Devir saati gelmeden, o gün başlayacak kişi değil önceki nöbettedir. */
function gecerliRota(e, g) {
  const r = rota(e, g);
  if (r && g === gunNo(SIMDI.tarih) && SIMDI.saat < r.saat) {
    const dun = rota(e, g - 1);
    if (dun && dun.asil !== r.asil) return dun;
  }
  return r;
}

function degisiklik(e, i, saatlik) {
  const s = iso(i);
  let d = null;
  for (const x of M.degisiklikler) if (x.ekip === e.id && !!x.basSaat === saatlik && x.baslangic <= s && s <= x.bitis && (!d || x.id > d.id)) d = x;
  return d;
}

export const yokMu = (kisiId, ilk, son = ilk) => M.yokluklar.some((y) => y.kisi === kisiId && y.baslangic <= iso(son) && y.bitis >= iso(ilk));

/** rol 0: asıl, 1: yedek. Kimse yoksa null. */
export function nobetci(e, i, rol = 0) {
  const d = degisiklik(e, i, false);
  const r = gecerliRota(e, PAZARTESI + i);
  const asilId = d && kisi(d.kisi) ? d.kisi : r?.asil;
  const asil = kisi(asilId);
  if (!asil) return null;
  if (!rol) {
    return d && d.kisi === asilId
      ? { ...asil, degisti: true, degisiklikId: d.id, yerine: kisi(d.yerine)?.ad || null }
      : { ...asil, degisti: false };
  }
  const uygun = (id) => id && id !== asilId && id !== d?.yerine && kisi(id) && !yokMu(id, i);
  if (uygun(r?.yedek)) return kisi(r.yedek);
  const sira = r?.sira || e.uyeler.map((u) => u.kisi);
  const n = sira.length;
  const bas = Math.max(0, sira.indexOf(asilId));
  for (let a = 1; a <= n; a++) {
    const id = sira[(bas - a + n * 2) % n];
    if (uygun(id)) return kisi(id);
  }
  return null;
}

export function saatli(e, i) {
  const d = degisiklik(e, i, true);
  return d && kisi(d.kisi) ? { ...kisi(d.kisi), bas: d.basSaat, son: d.sonSaat, degisiklikId: d.id } : null;
}

/** Yerine bakabilecek kişiler; en uygunu önde. */
export function adaylar(e, ilk, son) {
  const mevcut = nobetci(e, ilk)?.id;
  const onceki = nobetci(e, ilk - 7)?.id;
  const liste = uyeler(e)
    .filter((u) => u.id !== mevcut)
    .map((u) => {
      let yuk = 0;
      for (let i = BUGUN - 90; i < BUGUN; i++) if (nobetci(e, i)?.id === u.id) yuk++;
      return { ...u, yuk, uygun: !yokMu(u.id, ilk, son), dinlenmis: u.id !== onceki };
    })
    .sort((a, b) => b.uygun - a.uygun || b.dinlenmis - a.dinlenmis || a.yuk - b.yuk);
  if (liste[0]?.uygun) liste[0].onerilen = true;
  return liste;
}

/** Dikkat isteyenler: sırası kurulmamış ekip, boş gün, "yok" olduğu günde nöbette görünen kişi. */
export function uyarilar() {
  return M.ekipler
    .map((e) => {
      if (!M.siralar.some((s) => s.ekip === e.id)) return { ekip: e, gun: BUGUN, yazi: t('Nöbet sırası kurulmadı') };
      for (let i = BUGUN; i < BUGUN + 21; i++) {
        const k = nobetci(e, i);
        if (k && !yokMu(k.id, i)) continue;
        let j = i;
        while (j < i + 20) {
          const s = nobetci(e, j + 1);
          if (k ? s?.id !== k.id || !yokMu(k.id, j + 1) : s) break;
          j++;
        }
        return { ekip: e, gun: i, yazi: `${aralikYazisi(i, j)} · ${k ? t('{ad} yok', { ad: k.ad }) : t('nöbetçi yok')}` };
      }
      return null;
    })
    .filter(Boolean)
    .sort((a, b) => a.gun - b.gun);
}

/** En yakın devir. */
export function devir() {
  let en = null;
  const bugunNo = PAZARTESI + BUGUN;
  for (const e of M.ekipler) {
    const s = sonSira(e);
    if (!s) continue;
    for (let g = bugunNo; g <= bugunNo + 62; g++) {
      if (g === bugunNo && SIMDI.saat >= s.saat) continue;
      const a = rota(e, g), b = rota(e, g - 1);
      if (a && (!b || a.asil !== b.asil)) {
        const anahtar = gunIso(g) + ' ' + s.saat;
        if (!en || anahtar < en.anahtar) en = { anahtar, g, saat: s.saat };
        break;
      }
    }
  }
  if (!en) return null;
  const i = en.g - PAZARTESI;
  const ne = i === BUGUN ? t('bugün') : i === BUGUN + 1 ? t('yarın') : tarih(i).uzunGun;
  const dk = (en.g - bugunNo) * 1440 + (Number(en.saat.slice(0, 2)) * 60 + Number(en.saat.slice(3))) - (Number(SIMDI.saat.slice(0, 2)) * 60 + Number(SIMDI.saat.slice(3)));
  return { yazi: t('Devir {ne} {saat}', { ne, saat: en.saat }), oran: Math.min(1, Math.max(0.02, 1 - dk / 10080)) };
}

export function ara(q, gun) {
  const a = sade(q.trim());
  return M.ekipler.map((e) => {
    const k = nobetci(e, gun);
    const genel = e.sistemler.slice(0, 3).join(', ');
    if (!a) return { e, k, esleme: genel };
    const sistem = e.sistemler.find((s) => sade(s).includes(a));
    if (sistem) return { e, k, esleme: sistem };
    if (sade(e.ad).includes(a) || sade(e.takma || '').includes(a)) return { e, k, esleme: genel };
    if (k && (sade(k.ad).includes(a) || k.tel.replace(/\D/g, '').includes(a.replace(/\D/g, '') || 'x'))) return { e, k, esleme: e.sistemler[0] || '' };
    return null;
  }).filter(Boolean);
}
