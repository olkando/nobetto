// Yönetimde tek ekip: kişiler, nöbet sırası, yokluklar, ekip bilgisi.
import { useEffect, useState } from 'react';
import { motion } from 'motion/react';
import { ArrowDown, ArrowUp, Check, Copy, Link2, Pencil, Plus, UserMinus, X } from 'lucide-react';
import { BUGUN, aralikYazisi, indeks, iso, kisi, model, siraOnizle, siraTaslagi, sonSira, tarih, uyeler } from './motor.js';
import { t } from './dil.js';
import { Alan, Dilimler, Kutu, Metin, Onay, OTUR, Yuz, YuzSecici, useGonder, useUyg } from './ortak.jsx';
import { DizinDugmesi, DizindenSec } from './ayarlar.jsx';

export const RENKLER = ['mavi', 'turkuaz', 'mercan', 'mor', 'yesil', 'bal', 'gul'];
const renkAdi = (r) => ({ mavi: t('Mavi'), turkuaz: t('Turkuaz'), mercan: t('Mercan'), mor: t('Mor'), yesil: t('Yeşil'), bal: t('Bal'), gul: t('Gül') }[r]);

export function Kisi({ deger, onSubmit, dugme, yoneticiSecimi, dizin }) {
  const [v, setV] = useState(() => ({ ad: '', eposta: '', telefon: '', yuz: '', yonetici: false, ...deger }));
  const al = (a) => (ev) => setV({ ...v, [a]: ev.target.value });
  const { bekliyor, hata, gonder } = useGonder(() => onSubmit(v));
  // Excel'den e-postasız gelen kişi boş e-postayla kaydedilebilir.
  const epostasiz = deger && deger.eposta === '';
  return (
    <form className="form" onSubmit={gonder}>
      <Alan ad={dizin ? t('Ad soyad (dizinden)') : t('Ad soyad')} name="ad" value={v.ad} onChange={al('ad')} required maxLength={80} autoComplete="off" disabled={dizin} />
      <Alan ad={dizin ? t('E-posta (dizinden)') : t('E-posta')} name="eposta" type="email" value={v.eposta} onChange={al('eposta')} required={!epostasiz} autoComplete="off" disabled={dizin} />
      <Alan ad={t('Telefon')} name="telefon" type="tel" value={v.telefon} onChange={al('telefon')} maxLength={30} autoComplete="off" />
      <div className="alan"><small>{t('Yüz')}</small><YuzSecici deger={v.yuz} sec={(yuz) => setV({ ...v, yuz })} /></div>
      {yoneticiSecimi && <Onay etiket={t('Yönetici (bütün ekipler ve ayarlar)')} checked={!!v.yonetici} onChange={(ev) => setV({ ...v, yonetici: ev.target.checked })} />}
      {hata && <p className="form-hata" role="alert">{hata}</p>}
      <button type="submit" className="hap koyu genis" disabled={bekliyor}>{dugme}</button>
    </form>
  );
}

function Davet({ veri, kapat }) {
  const adres = veri ? `${location.origin}${location.pathname}#davet=${veri.kod}` : '';
  return (
    <Kutu acik={!!veri} kapat={kapat} baslik={t('Davet bağlantısı')}>
      <p className="aciklama">{t('{ad} bu bağlantıyla kendi parolasını belirler. 7 gün geçerli, bir kez kullanılır; yalnız o kişiye gönderin.', { ad: veri?.ad })}</p>
      {veri?.gonderildi && <p className="sonuc">{t('Bağlantı e-postayla da gönderildi.')}</p>}
      <p className="baglanti">{adres}</p>
      <KopyaKutusu adres={adres} />
    </Kutu>
  );
}

function KopyaKutusu({ adres }) {
  const [tamam, setTamam] = useState(false);
  return (
    <button type="button" className="hap koyu genis" onClick={async () => { await navigator.clipboard.writeText(adres); setTamam(true); }}>
      {tamam ? <><Check size={17} />{t('Kopyalandı')}</> : <><Copy size={17} />{t('Bağlantıyı kopyala')}</>}
    </button>
  );
}

// Dizin açıkken elle ekleme ikinci planda durur.
function Katla({ kapali, baslik, children }) {
  return kapali ? <details><summary>{baslik}</summary>{children}</details> : children;
}

function Uyeler({ e }) {
  const { yap, bildir } = useUyg();
  const ben = model().ben;
  const [ekle, setEkle] = useState(false);
  const [duzenle, setDuzenle] = useState(null);
  const [davet, setDavet] = useState(null);
  const liste = uyeler(e);
  const digerleri = ben.yonetici ? model().kisiler.filter((k) => !e.uyeler.some((u) => u.kisi === k.id)) : [];
  const dene = async (is) => { try { await is(); } catch (x) { bildir(t(x.message)); } };
  const roller = [['uye', t('Üye')], ['vekil', t('Vekil')], ['sorumlu', t('Sorumlu')]];

  return (
    <section className="bolum" data-r="kisiler">
      <header>
        <h2>{t('Kişiler')}</h2>
        <span className="satir-eylem">
          <DizinDugmesi ekip={e.id} />
          <button type="button" data-r="kisi-ekle" className="hap yumusak" onClick={() => setEkle(true)}><Plus size={16} />{t('Kişi ekle')}</button>
        </span>
      </header>
      <ul className="satirlar">
        {liste.map((u) => {
          const kilitli = u.rol === 'sorumlu' && (!ben.yonetici || u.dizinden);
          return (
            <li key={u.id}>
              <span className="kucuk-yuz"><Yuz kisi={u} /></span>
              <span className="satir-yazi">
                <b>{u.ad}</b>
                <small>{[u.tel, u.eposta].filter(Boolean).join(' · ')}</small>
                {u.dizinden && <small>{t('Dizinden geliyor')}</small>}
                {!u.girisYapti && <small className="soluk-uyari">{t('Henüz giriş yapmadı')}</small>}
              </span>
              <span className="satir-eylem">
                <select aria-label={t('{ad} rolü', { ad: u.ad })} value={u.rol} disabled={kilitli} onChange={(ev) => dene(() => yap('uye_rol', { ekip: e.id, kisi: u.id, rol: ev.target.value }))}>
                  {roller.filter(([r]) => ben.yonetici || r !== 'sorumlu' || u.rol === 'sorumlu').map(([r, ad]) => <option key={r} value={r}>{ad}</option>)}
                </select>
                {(u.duzenlenebilir || u.id === ben.id) && <button type="button" className="yuvarlak" title={t('Düzenle')} aria-label={t('{ad} düzenle', { ad: u.ad })} onClick={() => setDuzenle(u)}><Pencil size={15} /></button>}
                {u.duzenlenebilir && !u.dizin && u.id !== ben.id && (!u.girisYapti || ben.yonetici) && (
                  <button type="button" className="yuvarlak" title={t('Davet bağlantısı')} aria-label={t('{ad} davet bağlantısı', { ad: u.ad })} onClick={() => dene(async () => setDavet({ ad: u.ad, ...(await yap('davet_uret', { kisi: u.id, gonder: !!model().kurum.epostaAcik })) }))}><Link2 size={15} /></button>
                )}
                {!kilitli && !u.dizinden && <button type="button" className="yuvarlak" title={t('Ekipten çıkar')} aria-label={t('{ad} ekipten çıkar', { ad: u.ad })} onClick={() => dene(() => yap('uye_cikar', { ekip: e.id, kisi: u.id }))}><UserMinus size={15} /></button>}
              </span>
            </li>
          );
        })}
      </ul>
      {!liste.length && <p className="aciklama">{t('Henüz kimse yok.')}</p>}

      <Kutu acik={ekle} kapat={() => setEkle(false)} baslik={t('{ad} ekibine kişi ekle', { ad: e.ad })}>
        {model().dizinAcik && ekle && <DizindenSec e={e} bitti={() => setEkle(false)} />}
        <Katla kapali={model().dizinAcik} baslik={t('Dizinde olmayan birini elle ekle')}>
          {digerleri.length > 0 && (
            <label className="alan">
              <small>{t('Sistemde kayıtlı biri')}</small>
              <select value="" onChange={(ev) => dene(async () => { await yap('uye_ekle', { ekip: e.id, kisi: Number(ev.target.value) }); setEkle(false); })}>
                <option value="">{t('Seçin')}</option>
                {digerleri.map((k) => <option key={k.id} value={k.id}>{k.ad}</option>)}
              </select>
            </label>
          )}
          {ekle && <Kisi dugme={t('Ekle')} onSubmit={async (v) => { await yap('uye_ekle', { ekip: e.id, ad: v.ad, eposta: v.eposta, telefon: v.telefon, yuz: v.yuz }); setEkle(false); }} />}
        </Katla>
      </Kutu>

      <Kutu acik={!!duzenle} kapat={() => setDuzenle(null)} baslik={t('Kişiyi düzenle')}>
        {duzenle && (
          <Kisi
            deger={{ ad: duzenle.ad, eposta: duzenle.eposta, telefon: duzenle.telefon, yuz: duzenle.yuz, yonetici: duzenle.yonetici }}
            yoneticiSecimi={ben.yonetici}
            dizin={duzenle.dizin}
            dugme={t('Kaydet')}
            onSubmit={async (v) => { await yap('kisi_kaydet', { id: duzenle.id, ...v }); setDuzenle(null); bildir(t('Kaydedildi')); }}
          />
        )}
      </Kutu>
      <Davet veri={davet} kapat={() => setDavet(null)} />
    </section>
  );
}

/** Sıradaki kişileri işaretleyip yukarı aşağı taşıma. liste: [{id, var}] */
function SiraListesi({ liste, degistir, ad }) {
  const tasi = (n, yon) => { const k = [...liste]; [k[n], k[n + yon]] = [k[n + yon], k[n]]; degistir(k); };
  return (
    <div className="alan">
      <small>{ad}</small>
      <ol className="sira">
        {liste.map((s, n) => {
          const k = kisi(s.id);
          return k && (
            <motion.li layout="position" transition={OTUR} key={s.id} className={s.var ? '' : 'disarida'}>
              <label>
                <input type="checkbox" checked={s.var} onChange={() => degistir(liste.map((x) => (x.id === s.id ? { ...x, var: !x.var } : x)))} />
                <span className="kucuk-yuz"><Yuz kisi={k} /></span>
                <b>{k.ad}</b>
              </label>
              <button type="button" className="yuvarlak" aria-label={t('{ad} yukarı', { ad: k.ad })} disabled={n === 0} onClick={() => tasi(n, -1)}><ArrowUp size={15} /></button>
              <button type="button" className="yuvarlak" aria-label={t('{ad} aşağı', { ad: k.ad })} disabled={n === liste.length - 1} onClick={() => tasi(n, 1)}><ArrowDown size={15} /></button>
            </motion.li>
          );
        })}
      </ol>
    </div>
  );
}

const SIKLIKLAR = [1, 7, 14];

function Sira({ e }) {
  const { yap, bildir } = useUyg();
  const son = sonSira(e);
  const liste = uyeler(e);
  const ilkDurum = () => {
    const t0 = siraTaslagi(e);
    // Kayıtlı listedekiler önde ve seçili; yeni üyeler altta, seçilmemiş.
    const hazirla = (kayitli, varsayilan) => {
      const sirali = (kayitli || []).filter((id) => liste.some((u) => u.id === id));
      return [...sirali.map((id) => ({ id, var: true })), ...liste.filter((u) => !sirali.includes(u.id)).map((u) => ({ id: u.id, var: varsayilan(u) }))];
    };
    const lidersiz = (u) => u.rol !== 'sorumlu' || liste.length === 1;
    return {
      periyot: t0?.periyot || 7,
      ozel: !!t0 && !SIKLIKLAR.includes(t0.periyot),
      tarihi: t0?.baslangic || iso(0), // ilk kurulumda bu haftanın Pazartesi'si: bugün hemen dolsun
      saat: t0?.saat || '09:00',
      asil: hazirla(t0?.kisiler, t0 ? () => false : lidersiz),
      haftaSonuAyri: !!t0?.haftaSonu,
      haftaSonu: hazirla(t0?.haftaSonu, t0?.haftaSonu ? () => false : lidersiz),
      yedekAyri: !!t0?.yedek,
      yedek: hazirla(t0?.yedek, t0?.yedek ? () => false : lidersiz),
    };
  };
  const [v, setV] = useState(ilkDurum);
  const uyeAnahtari = liste.map((u) => u.id).join();
  useEffect(() => setV(ilkDurum()), [e.id, son?.id, uyeAnahtari]);
  const koy = (a) => (d) => setV((o) => ({ ...o, [a]: d }));
  const secili = (l) => l.filter((s) => s.var).map((s) => s.id);
  const taslak = {
    baslangic: v.tarihi, saat: v.saat, periyot: Number(v.periyot) || 7, kisiler: secili(v.asil),
    haftaSonu: v.haftaSonuAyri ? secili(v.haftaSonu) : null, yedek: v.yedekAyri ? secili(v.yedek) : null,
  };
  const { bekliyor, hata, gonder } = useGonder(async () => {
    if (v.haftaSonuAyri && !taslak.haftaSonu.length) throw new Error('Hafta sonu sırasına en az bir kişi koyun');
    await yap('sira_kaydet', { ekip: e.id, ...taslak });
    bildir(t('Nöbet sırası kaydedildi'));
  });
  const onizleme = siraOnizle(taslak, 8);

  return (
    <section className="bolum" data-r="sira">
      <header><h2>{t('Nöbet sırası')}</h2></header>
      {!liste.length ? <p className="aciklama">{t('Önce ekibe kişi ekleyin.')}</p> : (
        <form className="form" onSubmit={gonder}>
          <div className="alan">
            <small>{t('Devir sıklığı')}</small>
            <Dilimler
              ad={t('Devir sıklığı')}
              anahtar={'siklik-' + e.id}
              deger={v.ozel ? 'ozel' : v.periyot}
              sec={(d) => setV((o) => (d === 'ozel' ? { ...o, ozel: true, periyot: 3 } : { ...o, ozel: false, periyot: d }))}
              secenekler={[[1, t('Günlük')], [7, t('Haftalık')], [14, t('İki haftalık')], ['ozel', t('Özel')]]}
            />
          </div>
          {v.ozel && <Alan ad={t('Kaç günde bir')} type="number" name="periyot" min={1} max={60} value={v.periyot} onChange={(ev) => koy('periyot')(ev.target.value)} required />}
          <SiraListesi liste={v.asil} degistir={koy('asil')} ad={v.haftaSonuAyri ? t('Hafta içi sırası') : t('Sıra')} />
          <Onay etiket={t('Hafta sonu ayrı sırayla dönsün')} checked={v.haftaSonuAyri} onChange={(ev) => koy('haftaSonuAyri')(ev.target.checked)} />
          {v.haftaSonuAyri && <SiraListesi liste={v.haftaSonu} degistir={koy('haftaSonu')} ad={t('Hafta sonu sırası (her hafta sonu bir kişi)')} />}
          <Onay etiket={t('Yedek için ayrı sıra olsun')} checked={v.yedekAyri} onChange={(ev) => koy('yedekAyri')(ev.target.checked)} />
          {v.yedekAyri && <SiraListesi liste={v.yedek} degistir={koy('yedek')} ad={t('Yedek sırası')} />}
          <div className="yan-yana">
            <Alan ad={t('İlk devir günü')} type="date" name="baslangic" value={v.tarihi} onChange={(ev) => koy('tarihi')(ev.target.value)} required />
            <Alan ad={t('Devir saati')} type="time" name="saat" value={v.saat} onChange={(ev) => koy('saat')(ev.target.value)} required />
          </div>
          {onizleme.length > 0 && (
            <ul className="onizleme">
              {onizleme.map((o) => (
                <li key={o.i} className={o.haftaSonu ? 'hs' : ''}>
                  <small>{tarih(o.i).gun} {tarih(o.i).ay.slice(0, 3)} {tarih(o.i).kisaGun}</small>
                  <b>{kisi(o.kisi)?.ad.split(' ')[0]}</b>
                  {o.yedek && <small>{t('yedek {ad}', { ad: kisi(o.yedek)?.ad.split(' ')[0] })}</small>}
                </li>
              ))}
            </ul>
          )}
          <p className="aciklama">{t('Sıra bu günden itibaren geçerli olur; öncesi değişmez.')}</p>
          {hata && <p className="form-hata" role="alert">{hata}</p>}
          <button type="submit" className="hap koyu genis" disabled={bekliyor || !taslak.kisiler.length}>{t('Sırayı kaydet')}</button>
        </form>
      )}
    </section>
  );
}

/** "Bu tarihlerde yok" listesi ve ekleme. kisiler: seçilebilecek kişiler. */
export function Yokluklar({ kisiler }) {
  const { yap, bildir } = useUyg();
  const idler = kisiler.map((k) => k.id);
  const liste = model().yokluklar.filter((y) => idler.includes(y.kisi));
  const [kim, setKim] = useState(idler[0] || '');
  const [ilk, setIlk] = useState(() => iso(BUGUN));
  const [son, setSon] = useState(() => iso(BUGUN));
  useEffect(() => { if (!idler.includes(Number(kim))) setKim(idler[0] || ''); }, [idler.join()]);
  const { bekliyor, hata, gonder } = useGonder(async () => {
    await yap('yokluk_ekle', { kisi: Number(kim), baslangic: ilk, bitis: son < ilk ? ilk : son });
    bildir(t('Kaydedildi'));
  });
  return (
    <>
      {liste.length > 0 && <ul className="satirlar">
        {liste.map((y) => {
          const k = kisi(y.kisi);
          return k && (
            <li key={y.id}>
              <span className="kucuk-yuz"><Yuz kisi={k} /></span>
              <span className="satir-yazi"><b>{k.ad}</b><small>{aralikYazisi(indeks(y.baslangic), indeks(y.bitis))}</small></span>
              <button type="button" className="yuvarlak" aria-label={t('Kaldır')} title={t('Kaldır')} onClick={() => yap('yokluk_iptal', { id: y.id }).catch((x) => bildir(t(x.message)))}><X size={15} /></button>
            </li>
          );
        })}
      </ul>}
      {!liste.length && <p className="aciklama">{t('İşaretlenmiş gün yok.')}</p>}
      {idler.length > 0 && (
        <form className="form" onSubmit={gonder}>
          {idler.length > 1 && (
            <label className="alan">
              <small>{t('Kim')}</small>
              <select value={kim} onChange={(ev) => setKim(ev.target.value)}>{kisiler.map((k) => <option key={k.id} value={k.id}>{k.ad}</option>)}</select>
            </label>
          )}
          <div className="yan-yana">
            <Alan ad={t('İlk gün')} type="date" name="ilk" value={ilk} onChange={(ev) => { setIlk(ev.target.value); if (son < ev.target.value) setSon(ev.target.value); }} required />
            <Alan ad={t('Son gün')} type="date" name="son" value={son} min={ilk} onChange={(ev) => setSon(ev.target.value)} required />
          </div>
          {hata && <p className="form-hata" role="alert">{hata}</p>}
          <button type="submit" className="hap cizgili" disabled={bekliyor}>{t('Bu tarihlerde yok')}</button>
        </form>
      )}
    </>
  );
}

export function Bilgi({ e, bitti }) {
  const { yap, bildir } = useUyg();
  const ben = model().ben;
  const ilk = () => ({
    ad: e?.ad || '', renk: e?.renk || RENKLER[model().ekipler.length % RENKLER.length], sistemler: e?.sistemMetni || '', takma: e?.takma || '',
    notu: e?.notu || '', eposta: e?.eposta || '', ustAd: e?.ustAd || '', ustTelefon: e?.ustTelefon || '',
  });
  const [v, setV] = useState(ilk);
  const [emin, setEmin] = useState(false);
  useEffect(() => { setV(ilk()); setEmin(false); }, [e?.id]);
  const al = (a) => (ev) => setV({ ...v, [a]: ev.target.value });
  const { bekliyor, hata, gonder } = useGonder(async () => {
    const s = await yap('ekip_kaydet', { ...(e ? { id: e.id } : {}), ...v });
    bildir(t('Ekip kaydedildi'));
    bitti?.(s.id);
  });
  return (
    <form className="form" onSubmit={gonder}>
      <Alan ad={t('Ekip adı')} name="ekip-adi" value={v.ad} onChange={al('ad')} required maxLength={60} />
      <div className="alan">
        <small>{t('Renk')}</small>
        <div className="renkler" role="group" aria-label={t('Renk')}>
          {RENKLER.map((r) => <button key={r} type="button" className={'renk-' + r} aria-label={renkAdi(r)} aria-pressed={v.renk === r} onClick={() => setV({ ...v, renk: r })}>{v.renk === r && <Check size={14} strokeWidth={3} />}</button>)}
        </div>
      </div>
      <Alan ad={t('Baktığı sistemler (virgülle)')} name="sistemler" value={v.sistemler} onChange={al('sistemler')} maxLength={400} />
      <Alan ad={t('Aramada bulunacağı başka sözcükler')} name="takma" value={v.takma} onChange={al('takma')} maxLength={400} />
      <Metin ad={t('Aramadan önce okunacak not')} name="notu" value={v.notu} onChange={al('notu')} maxLength={600} />
      <Alan ad={t('Ekip e-postası')} type="email" name="ekip-eposta" value={v.eposta} onChange={al('eposta')} maxLength={160} />
      <div className="yan-yana">
        <Alan ad={t('Ulaşılamazsa aranacak kişi')} name="ustAd" value={v.ustAd} onChange={al('ustAd')} maxLength={80} />
        <Alan ad={t('Telefonu')} type="tel" name="ustTelefon" value={v.ustTelefon} onChange={al('ustTelefon')} maxLength={30} />
      </div>
      {hata && <p className="form-hata" role="alert">{hata}</p>}
      <button type="submit" className="hap koyu genis" disabled={bekliyor}>{e ? t('Kaydet') : t('Ekibi aç')}</button>
      {e && ben.yonetici && (
        <button type="button" className="hap yumusak" onClick={() => (emin ? yap('ekip_kapat', { id: e.id }).then(() => bildir(t('Ekip kapatıldı')), (x) => bildir(t(x.message))) : setEmin(true))}>
          {emin ? t('Emin misiniz? Ekibi kapat') : t('Ekibi kapat')}
        </button>
      )}
    </form>
  );
}

export function EkipSayfasi({ e }) {
  return (
    <div className="yonetim">
      <div>
        <Uyeler key={e.id} e={e} />
        <section className="bolum">
          <header><h2>{t('Yokluklar')}</h2></header>
          <Yokluklar key={e.id} kisiler={uyeler(e)} />
        </section>
        <section className="bolum">
          <header><h2>{t('Ekip bilgisi')}</h2></header>
          <Bilgi e={e} />
        </section>
      </div>
      <div>
        <Sira key={e.id} e={e} />
      </div>
    </div>
  );
}
