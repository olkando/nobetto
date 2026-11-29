// Demo verisi (demo.jsx): kişiler ve numaralar uydurmadır. Uygulamaya ve kurulum paketine girmez; hiçbir yere yazılmaz.
import { BUGUN, indeks, iso, modelKur, nobetci, saatli, tarih, tatil } from './motor.js';
import { dil } from './dil.js';

// Örnek dizinde "size bağlı" görünen kişiler.
const ORNEK_BAGLI = [
  { kimlik: 'ornek-1', ad: 'Deniz Akın', eposta: 'deniz.akin@ornek.com', unvan: 'Sistem uzmanı', bolum: 'BT' },
  { kimlik: 'ornek-2', ad: 'Okan Sarı', eposta: 'okan.sari@ornek.com', unvan: 'Ağ mühendisi', bolum: 'BT' },
  { kimlik: 'ornek-3', ad: 'Yasemin Ekin', eposta: 'yasemin.ekin@ornek.com', unvan: 'Uzman yardımcısı', bolum: 'BT' },
];

// ---- Demo: kişiler ve numaralar uydurmadır; değişiklikler sayfa yenilenince sıfırlanır. ----
const REF = '2026-08-10'; // rotasyonun örnek başlangıcı (Pazartesi); geçmiş dolu olsun diye 15 hafta geride, sıra aynı

const EN_TAKIM = {
  Veritabanı: ['Database', 'database db dba'],
  Sistem: ['Systems', 'server storage infrastructure'],
  'Uygulama Destek': ['Application Support', 'erp payroll leave hr'],
};
const EN_SISTEM = [['İK Portalı', 'HR Portal'], ['Yedekleme', 'Backup'], ['Antivirüs', 'Antivirus']];

function ornekVeri() {
  const en = dil() === 'en';
  const m = (tr, ing) => (en ? ing : tr);
  const takimlar = [
    ['Microsoft', 'mavi', 'Exchange, Active Directory, Teams, Intune, SharePoint', 'office 365 outlook mail eposta windows',
      [['Ayşe Kaya', '23,13,22,'], ['Mert Demir', '06,03,17,11'], ['Elif Şahin', '46,21,23,']]],
    ['Network', 'turkuaz', 'VPN, Switch, Wi-Fi, DNS, Load Balancer', 'ağ internet kablosuz',
      [['Seda Aydın', '10,18,17,'], ['Onur Çelik', '34,23,05,03'], ['Burak Yıldız', '13,16,22,']]],
    ['Security', 'mercan', 'Firewall, SOC, SIEM, Antivirüs, Proxy', 'güvenlik siber',
      [['İrem Koç', '28,03,23,11'], ['Gizem Arslan', '47,12,22,'], ['Kaan Öztürk', '25,05,03,']]],
    ['Middleware', 'mor', 'WebLogic, IBM MQ, Tomcat, IIS', 'mdw uygulama sunucusu',
      [['Tolga Kurt', '27,20,17,'], ['Derya Güneş', '39,16,05,'], ['Volkan Er', '55,14,22,']]],
    ['Veritabanı', 'yesil', 'Oracle, SQL Server, PostgreSQL', 'database db dba',
      [['Nazlı Erdem', '41,16,22,'], ['Cem Aksoy', '21,18,23,'], ['Hakan Polat', '01,17,17,11']]],
    ['Sistem', 'bal', 'VMware, Linux, Yedekleme, Storage', 'sunucu server depolama',
      [['Serkan Ünal', '05,05,22,'], ['Umut Taş', '38,23,23,'], ['Pelin Yavuz', '02,13,03,']]],
    ['Uygulama Destek', 'gul', 'SAP, İK Portalı, CRM', 'erp bordro izin',
      [['Barış Kılıç', '16,21,22,03'], ['Sena Uslu', '36,12,17,'], ['Ece Doğan', '08,01,23,']]],
  ];
  const sade = (s) => s.toLocaleLowerCase('tr').replace(/ç/g, 'c').replace(/ğ/g, 'g').replace(/ı/g, 'i').replace(/ö/g, 'o').replace(/ş/g, 's').replace(/ü/g, 'u');
  const kisiler = [], ekipler = [], siralar = [];
  let no = 0;
  takimlar.forEach(([ad, renk, sistemler, takma, liste], t) => {
    const uyeler = liste.map(([kad, yuz], n) => {
      const id = ++no;
      kisiler.push({ id, ad: kad, yuz, telefon: `0500 000 0${t + 1} 0${n + 1}`, eposta: sade(kad).replace(' ', '.') + '@ornek.com', yonetici: id === 1, girisYapti: n === 0, duzenlenebilir: true });
      return { kisi: id, rol: n === 0 ? 'sorumlu' : 'uye' };
    });
    const [gorunenAd, gorunenTakma] = (en && EN_TAKIM[ad]) || [ad, takma];
    const gorunenSistem = en ? EN_SISTEM.reduce((x, [a, b]) => x.replace(a, b), sistemler) : sistemler;
    ekipler.push({ id: t + 1, ad: gorunenAd, renk, sistemler: gorunenSistem, takma: gorunenTakma, notu: '', eposta: '', ustAd: '', ustTelefon: '', uyeler });
    const idler = uyeler.map((u) => u.kisi);
    // Sistem ekibi günlük döner; Uygulama Destek'in hafta sonu sırası ayrıdır.
    siralar.push({ id: t + 1, ekip: t + 1, baslangic: REF, saat: '09:00', periyot: ad === 'Sistem' ? 1 : 7, kisiler: idler, haftaSonu: ad === 'Uygulama Destek' ? [...idler].reverse() : null, yedek: null });
  });
  Object.assign(ekipler[1], {
    notu: m('VPN için aramadan önce kullanıcıdan hata kodunu ve bağlandığı yeri alın.', 'For VPN issues, ask the user for the error code and their location before calling.'),
    eposta: 'network@ornek.com', ustAd: m('Aylin Tan (operasyon müdürü)', 'Aylin Tan (operations manager)'), ustTelefon: '0500 000 00 99',
  });
  ekipler[2].notu = m('Güvenlik olayında önce olay kaydı açın, sonra arayın.', 'For security incidents, open a ticket first, then call.');
  const kim = (ad) => kisiler.find((k) => k.ad === ad).id;
  const yok = (id, ad, ilk, adet) => ({ id, kisi: kim(ad), baslangic: iso(ilk), bitis: iso(ilk + adet - 1) });
  // Network'te Onur'un nöbetçi olacağı ilk gün: o güne "yok" yazılır ki lider çakışmayı görsün.
  let cakisma = BUGUN + 1;
  while (Math.floor((cakisma - indeks(REF)) / 7) % 3 !== 1) cakisma++;
  const degisim = (id, ekip, ad, yerine, ilk, son, basSaat = null, sonSaat = null) => ({
    id, ekip, kisi: kim(ad), yerine: yerine ? kim(yerine) : null, baslangic: iso(ilk), bitis: iso(son), basSaat, sonSaat,
  });
  return {
    ben: { id: 1, yonetici: true, yonettigi: ekipler.map((e) => e.id), bildirim: true, dil: '', takvimVar: false },
    rolAdi: 'Yönetici',
    dizinAcik: true,
    kurum: { ad: 'Nobetto', dil: dil(), destekMetni: m('Kime ulaşacağınızı bulamazsanız yardım masası:', 'Can’t find who to reach? Help desk:'), destekTelefon: '0500 000 00 00', logo: null, epostaAcik: true },
    tatiller: [{ id: 1, tarih: iso(BUGUN + 4), ad: m('Şirket tatili', 'Company holiday') }],
    kisiler, ekipler, siralar,
    degisiklikler: [
      degisim(1, 1, 'Mert Demir', null, BUGUN, BUGUN, '14:00', '18:00'),
      degisim(2, 3, 'Kaan Öztürk', 'Gizem Arslan', BUGUN + 2, BUGUN + 3),
      degisim(3, 4, 'Volkan Er', 'Tolga Kurt', BUGUN, BUGUN + 1),
    ],
    yokluklar: [
      yok(1, 'Elif Şahin', BUGUN, 4), yok(2, 'Onur Çelik', cakisma, 2), yok(3, 'Cem Aksoy', BUGUN + 5, 5),
      yok(4, 'Ece Doğan', 14, 3), yok(5, 'Gizem Arslan', BUGUN + 2, 2), yok(6, 'Tolga Kurt', BUGUN, 2), yok(7, 'Pelin Yavuz', BUGUN + 8, 5),
    ],
  };
}

const EN_UNVAN = { 'Sistem uzmanı': 'Systems specialist', 'Ağ mühendisi': 'Network engineer', 'Uzman yardımcısı': 'Junior specialist' };
const bagli = () => (dil() === 'en' ? ORNEK_BAGLI.map((k) => ({ ...k, unvan: EN_UNVAN[k.unvan], bolum: 'IT' })) : ORNEK_BAGLI);

export function ornekDeposu() {
  let ham = ornekVeri();
  let sayac = 1000;
  const kurumAyari = {
    ad: ham.kurum.ad, saatDilimi: 'Europe/Istanbul', dil: ham.kurum.dil, destekMetni: ham.kurum.destekMetni, destekTelefon: ham.kurum.destekTelefon, logo: null,
    siteAdresi: 'https://nobet.sirketiniz.com', aramaGorunur: false, paylasimBaslik: '', paylasimAciklama: '', paylasimGorseli: null,
    bildirimAcik: true, smtpSunucu: 'smtp.sirketiniz.com', smtpPort: 587, smtpGuvenlik: 'starttls', smtpKullanici: 'nobet', smtpParolaVar: true,
    smtpGonderen: 'nobet@sirketiniz.com', hatirlatmaSaati: '17:00', teamsAcik: false, teamsAdresiVar: false, teamsSaati: '09:00',
    apiAnahtariVar: false, panoAnahtariVar: false, sonGorev: `${iso(BUGUN)} 09:00`, bekleyenPosta: 0, hataliPosta: '',
  };
  const kimlikle = (ad) => ham.kisiler.find((k) => k.ad === ad)?.id;
  const gunOnce = (n, saat) => `${iso(BUGUN - n)} ${saat}:00`;
  let defter = [
    { id: 5, zaman: gunOnce(0, '08:41'), kim: 'Seda Aydın', islem: 'degisiklik_ekle', ayrinti: { ekipAdi: 'Network', kisiAdi: 'Onur Çelik', yerineAdi: 'Burak Yıldız', bas: iso(BUGUN), son: iso(BUGUN) } },
    { id: 4, zaman: gunOnce(1, '17:05'), kim: 'Onur Çelik', islem: 'yokluk_ekle', ayrinti: { bas: iso(BUGUN + 1), son: iso(BUGUN + 2) } },
    { id: 3, zaman: gunOnce(2, '11:20'), kim: 'Ayşe Kaya', islem: 'tatil_ekle', ayrinti: { ad: ham.tatiller[0].ad } },
    { id: 2, zaman: gunOnce(4, '10:02'), kim: 'Seda Aydın', islem: 'sira_kaydet', ayrinti: { ekipAdi: 'Network' } },
    { id: 1, zaman: gunOnce(6, '14:37'), kim: 'Ayşe Kaya', islem: 'kurum_kaydet', ayrinti: {} },
  ];
  // Aktarım ön izlemesi için örnek satırlar (dosya okunmaz).
  const aktarimOrnegi = () => {
    const satir = (ekipNo, ad, ilk, son, neden = null) => ({ ekipAdi: ham.ekipler[ekipNo]?.ad || '', ekip: ham.ekipler[ekipNo]?.id, ad, kisi: kimlikle(ad) || null, bas: iso(ilk), son: iso(son), neden });
    return [satir(1, 'Seda Aydın', 21, 27), satir(1, 'Onur Çelik', 28, 34), satir(0, 'Mert Demir', 21, 27), satir(2, 'Selin Ata', 21, 27)];
  };
  const rapor = ({ ay }) => {
    modelKur(ham);
    const [y, a] = ay.split('-').map(Number);
    const gunSayisi = new Date(Date.UTC(y, a, 0)).getUTCDate();
    const ilk = indeks(ay + '-01');
    const satirlar = [];
    for (const e of ham.ekipler) {
      const toplam = new Map();
      const ekipModeli = { ...e, uyeler: e.uyeler };
      const al = (id, adi) => toplam.get(id) || toplam.set(id, { ekip: e.id, kisi: id, ad: adi, gun: 0, haftaSonu: 0, tatil: 0, saatlik: 0 }).get(id);
      for (let i = ilk; i < ilk + gunSayisi; i++) {
        const k = nobetci(ekipModeli, i);
        const s = al(k?.id ?? null, k?.ad ?? null);
        s.gun++;
        if (tarih(i).haftaSonu) s.haftaSonu++;
        if (tatil(i)) s.tatil++;
        const kisa = saatli(ekipModeli, i);
        if (kisa) al(kisa.id, kisa.ad).saatlik++;
      }
      satirlar.push(...toplam.values());
    }
    return { ay, satirlar };
  };
  const ayarlar = {
    acik: false, herkes: true, kiraci: '', istemci: '', sirVar: false,
    liderKurallari: [{ id: 1, tur: 'ou', deger: 'OU=Liderler,OU=BT,DC=sirket,DC=local' }],
    kurallar: [],
  };
  const islemler = {
    degisiklik_ekle: (g) => ham.degisiklikler.push({ id: ++sayac, ...g, yerine: g.yerine ?? null, basSaat: g.basSaat || null, sonSaat: g.sonSaat || null }),
    degisiklik_iptal: (g) => { ham.degisiklikler = ham.degisiklikler.filter((d) => d.id !== g.id); },
    yokluk_ekle: (g) => ham.yokluklar.push({ id: ++sayac, ...g }),
    yokluk_iptal: (g) => { ham.yokluklar = ham.yokluklar.filter((y) => y.id !== g.id); },
    ekip_kaydet: (g) => {
      if (g.id) Object.assign(ham.ekipler.find((e) => e.id === g.id), g);
      else { const id = ++sayac; ham.ekipler.push({ ...g, id, uyeler: [] }); ham.ben.yonettigi.push(id); return { id }; }
      return { id: g.id };
    },
    ekip_kapat: (g) => { ham.ekipler = ham.ekipler.filter((e) => e.id !== g.id); },
    uye_ekle: (g) => {
      let kisi = g.kisi;
      if (!kisi) {
        kisi = ++sayac;
        ham.kisiler.push({ id: kisi, ad: g.ad, eposta: g.eposta, telefon: g.telefon, yuz: g.yuz, yonetici: false, girisYapti: false, duzenlenebilir: true });
      }
      const e = ham.ekipler.find((x) => x.id === g.ekip);
      if (!e.uyeler.some((u) => u.kisi === kisi)) e.uyeler.push({ kisi, rol: 'uye' });
      return { kisi };
    },
    uye_rol: (g) => { ham.ekipler.find((x) => x.id === g.ekip).uyeler.find((u) => u.kisi === g.kisi).rol = g.rol; },
    uye_cikar: (g) => { const e = ham.ekipler.find((x) => x.id === g.ekip); e.uyeler = e.uyeler.filter((u) => u.kisi !== g.kisi); },
    sira_kaydet: (g) => ham.siralar.push({ id: ++sayac, ekip: g.ekip, baslangic: g.baslangic, saat: g.saat, periyot: g.periyot, kisiler: g.kisiler, haftaSonu: g.haftaSonu, yedek: g.yedek }),
    tercih: (g) => { ham.ben = { ...ham.ben, bildirim: g.bildirim, dil: g.dil }; },
    takvim_anahtari: (g) => { ham.ben = { ...ham.ben, takvimVar: !g.kapat }; return g.kapat ? {} : { anahtar: 'demo-takvim-adresi' }; },
    kurum_getir: () => ({ ayarlar: { ...kurumAyari } }),
    kurum_kaydet: (g) => {
      for (const a of ['ad', 'saatDilimi', 'dil', 'destekMetni', 'destekTelefon', 'siteAdresi', 'aramaGorunur', 'paylasimBaslik', 'paylasimAciklama']) kurumAyari[a] = g[a];
      // Saat dilimi demoda ekrana uygulanmaz: örnek günler ziyaretçinin saatine göre kurulur.
      ham.kurum = { ...ham.kurum, ad: g.ad, dil: g.dil, destekMetni: g.destekMetni, destekTelefon: g.destekTelefon };
    },
    gorsel_yukle: (g) => {
      const adres = g.sil ? null : `data:${g.tur};base64,${g.veri}`;
      if (g.ad === 'logo') { kurumAyari.logo = adres; ham.kurum = { ...ham.kurum, logo: adres }; } else kurumAyari.paylasimGorseli = adres;
    },
    bildirim_ayarla: (g) => {
      const { smtpParola, teamsAdresi, ...gerisi } = g;
      for (const a of ['bildirimAcik', 'smtpSunucu', 'smtpPort', 'smtpGuvenlik', 'smtpKullanici', 'smtpGonderen', 'hatirlatmaSaati', 'teamsAcik', 'teamsSaati']) kurumAyari[a] = gerisi[a];
      kurumAyari.smtpParolaVar = kurumAyari.smtpParolaVar || !!smtpParola;
      kurumAyari.teamsAdresiVar = kurumAyari.teamsAdresiVar || !!teamsAdresi;
      ham.kurum = { ...ham.kurum, epostaAcik: g.bildirimAcik };
    },
    deneme_postasi: () => ({ mesaj: 'Demo: e-posta gönderilmez' }),
    // Ekip taslağı: dosya okunmaz; biri sorunsuz, biri hatalı iki örnek.
    taslak_onizle: (g) => {
      const m = (tr, ing) => (dil() === 'en' ? ing : tr);
      const ad = m('Depolama', 'Storage');
      if (g.veri === 'demo-2') {
        return { ekipAdi: m('Santral', 'Telephony'), yeniEkip: true, hatalar: [m('Mehmet Ak: e-posta geçersiz', 'Mehmet Ak: invalid email')], uyarilar: [], kisiler: [], sira: null, siraDurumu: 'yok', dosyadaYok: [] };
      }
      const varMi = ham.ekipler.some((e) => e.ad === ad);
      return {
        ekipAdi: ad, yeniEkip: !varMi, hatalar: [], uyarilar: [], dosyadaYok: [],
        kisiler: [{ ad: 'Mine Ak', rol: 'sorumlu', sira: null, yeni: !varMi }, { ad: 'Ozan Tez', rol: 'uye', sira: 1, yeni: !varMi }, { ad: 'Pınar Su', rol: 'vekil', sira: 2, yeni: !varMi }],
        sira: varMi ? null : { periyot: 7, baslangic: iso(0), saat: '09:00' }, siraDurumu: varMi ? 'ayni' : 'yeni',
      };
    },
    taslak_uygula: () => {
      const m = (tr, ing) => (dil() === 'en' ? ing : tr);
      const ad = m('Depolama', 'Storage');
      if (ham.ekipler.some((e) => e.ad === ad)) return;
      const ekipNo = ++sayac;
      const uyeler = [['Mine Ak', '10,18,17,', 'sorumlu'], ['Ozan Tez', '21,18,23,', 'uye'], ['Pınar Su', '41,16,22,', 'vekil']].map(([kad, yuz, rol], n) => {
        const id = ++sayac;
        ham.kisiler.push({ id, ad: kad, yuz, telefon: `0500 000 08 0${n + 1}`, eposta: `kisi${n + 1}@ornek.com`, yonetici: false, girisYapti: false, duzenlenebilir: true });
        return { kisi: id, rol };
      });
      ham.ekipler = [...ham.ekipler, { id: ekipNo, ad, renk: 'turkuaz', sistemler: 'SAN, NAS, ' + m('Yedekleme', 'Backup'), takma: m('depolama disk', 'storage disk'), notu: '', eposta: '', ustAd: '', ustTelefon: '', uyeler }];
      ham.siralar.push({ id: ++sayac, ekip: ekipNo, baslangic: iso(0), saat: '09:00', periyot: 7, kisiler: [uyeler[1].kisi, uyeler[2].kisi], haftaSonu: null, yedek: null });
    },
    anahtar_uret: (g) => {
      const alan = g.tur === 'api' ? 'apiAnahtariVar' : 'panoAnahtariVar';
      kurumAyari[alan] = !g.kapat;
      return g.kapat ? {} : { anahtar: '0000demo0000demo0000demo' };
    },
    tatil_ekle: (g) => { ham.tatiller = [...ham.tatiller.filter((x) => x.tarih !== g.tarih), { id: ++sayac, tarih: g.tarih, ad: g.ad }].sort((a, b) => a.tarih.localeCompare(b.tarih)); },
    tatil_sil: (g) => { ham.tatiller = ham.tatiller.filter((x) => x.id !== g.id); },
    rapor,
    gecmis: (g) => ({ liste: g.once ? [] : defter }),
    aktar_onizle: () => ({ toplam: 4, uygun: 4, yeniKisi: 1, okunamayan: [], satirlar: aktarimOrnegi() }),
    aktar_uygula: () => {
      const satirlar = aktarimOrnegi().filter((x) => x.kisi);
      for (const x of satirlar) ham.degisiklikler.push({ id: ++sayac, ekip: x.ekip, kisi: x.kisi, yerine: null, baslangic: x.bas, bitis: x.son, basSaat: null, sonSaat: null, kaynak: 'aktarim' });
      return { yazilan: satirlar.length };
    },
    kisi_kaydet: (g) => { Object.assign(ham.kisiler.find((k) => k.id === g.id), g); },
    davet_uret: (g) => ({ kod: 'ornek-baglanti', gonderildi: !!g.gonder }),
    ayar_getir: () => ({
      acik: ayarlar.acik, herkes: ayarlar.herkes, kiraci: ayarlar.kiraci, istemci: ayarlar.istemci, sirVar: ayarlar.sirVar,
      donusAdresi: 'https://nobet.sirketiniz.com/api.php?is=o365_donus', kurallar: ayarlar.kurallar, liderKurallari: ayarlar.liderKurallari,
    }),
    ayar_kaydet: (g) => { Object.assign(ayarlar, { acik: g.acik, herkes: g.herkes, kiraci: g.kiraci, istemci: g.istemci, sirVar: ayarlar.sirVar || !!g.sir }); },
    ayar_sina: () => ({ mesaj: 'Demo: Microsoft’a bağlanılmadı' }),
    kural_ekle: (g) => { ayarlar.kurallar = [...ayarlar.kurallar, { ...g, id: ++sayac }]; },
    kural_sil: (g) => { ayarlar.kurallar = ayarlar.kurallar.filter((k) => k.id !== g.id); },
    dizin_esitle: () => ({ eklenen: 0, cikarilan: 0, atlanan: [] }),
    lider_kurali_ekle: (g) => { ayarlar.liderKurallari = [...ayarlar.liderKurallari, { ...g, id: ++sayac }]; },
    lider_kurali_sil: (g) => { ayarlar.liderKurallari = ayarlar.liderKurallari.filter((k) => k.id !== g.id); },
    ekip_adaylari: () => ({ kisiler: bagli().map((k) => ({ ...k, ekipte: ham.kisiler.some((x) => x.eposta === k.eposta) })) }),
    dizin_ara: (g) => ({ kisiler: bagli().filter((k) => k.ad.toLocaleLowerCase('tr').startsWith(g.q.toLocaleLowerCase('tr'))).map((k) => ({ ...k, ekipte: ham.kisiler.some((x) => x.eposta === k.eposta) })) }),
    uye_dizinden: (g) => {
      const e = ham.ekipler.find((x) => x.id === g.ekip);
      for (const kimlik of g.kimlikler) {
        const k = ORNEK_BAGLI.find((x) => x.kimlik === kimlik);
        const id = ++sayac;
        ham.kisiler.push({ id, ad: k.ad, eposta: k.eposta, telefon: '0500 000 09 0' + (id % 10), yuz: '', yonetici: false, girisYapti: true, duzenlenebilir: true, dizin: true });
        e.uyeler.push({ kisi: id, rol: 'uye' });
      }
      return { eklenen: g.kimlikler.length, atlanan: [] };
    },
    parola_degistir: () => {},
    cikis: () => {},
  };
  // Roller: çalışan (Network üyesi), ekip lideri (Network), yönetici.
  const rolSec = (rol) => {
    const kim = (ad) => ham.kisiler.find((k) => k.ad === ad)?.id;
    const ben = rol === 'calisan' ? { id: kim('Onur Çelik'), yonetici: false, yonettigi: [] }
      : rol === 'lider' ? { id: kim('Seda Aydın'), yonetici: false, yonettigi: [2] }
        : { id: kim('Ayşe Kaya'), yonetici: true, yonettigi: ham.ekipler.map((e) => e.id) };
    ham = { ...ham, ben: { ...ben, bildirim: true, dil: '', takvimVar: false }, rolAdi: { calisan: 'Çalışan', lider: 'Ekip lideri', yonetici: 'Yönetici' }[rol] };
  };
  return {
    ornek: true,
    rolSec,
    ham: () => ham,
    // Duvar ekranının gördüğü: e-posta ve yokluk olmadan.
    duvar: () => ({ ...ham, ben: { id: 0, yonetici: false, yonettigi: [] }, kisiler: ham.kisiler.map((k) => ({ ...k, eposta: '' })), yokluklar: [] }),
    async oku(is, govde) { return islemler[is](govde); },
    async yap(is, govde) {
      const v = islemler[is](govde);
      ham = { ...ham };
      return typeof v === 'object' ? v : {};
    },
    async tazele() {},
  };
}
