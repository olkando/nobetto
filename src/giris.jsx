// Giriş ekranı, tarayıcıdan ilk kurulum ve tek kullanımlık bağlantıyla parola belirleme.
import { useEffect, useState } from 'react';
import { motion } from 'motion/react';
import { api } from './depo.js';
import { dil, dilKur, t } from './dil.js';
import { Alan, Dilimler, YUZEY, YuzSecici, useGonder, yuzResmi } from './ortak.jsx';
import { DilimSecimi } from './kurum.jsx';
import { Marka } from './pano.jsx';

const VITRIN = [['23,13,22,', 'mavi'], ['34,23,05,03', 'turkuaz'], ['28,03,23,11', 'mercan'], ['27,20,17,', 'mor'], ['41,16,22,', 'yesil']];

// Dört kare: "Microsoft hesabı" düğmesinin tanıdık işareti.
function MsIsareti() {
  return <span className="ms-isareti" aria-hidden="true"><i /><i /><i /><i /></span>;
}

function Destek({ kurum }) {
  if (!kurum?.destekMetni && !kurum?.destekTelefon) return null;
  return (
    <p className="destek">
      {kurum.destekMetni}
      {kurum.destekTelefon && <a href={'tel:' + kurum.destekTelefon.replace(/[^\d+]/g, '')}>{kurum.destekTelefon}</a>}
    </p>
  );
}

function Cerceve({ kurum, children }) {
  return (
    <div className="giris">
      <div className="vitrin" aria-hidden="true">
        {VITRIN.map(([y, r], n) => (
          <motion.span key={y} className={'renk-' + r} initial={{ opacity: 0, y: 24 }} animate={{ opacity: 1, y: 0 }} transition={{ ...YUZEY, delay: n * 0.06 }}>
            <img src={yuzResmi(y)} alt="" />
          </motion.span>
        ))}
      </div>
      <motion.div className="giris-kutu" initial={{ opacity: 0, y: 16 }} animate={{ opacity: 1, y: 0 }} transition={YUZEY}>
        <Marka kurum={kurum || {}} />
        {children}
      </motion.div>
      <Destek kurum={kurum} />
    </div>
  );
}

const tarayiciDilimi = () => { try { return Intl.DateTimeFormat().resolvedOptions().timeZone || 'UTC'; } catch { return 'UTC'; } };

/** İlk açılış: henüz hiç yönetici yok. Sunucudaki dosyada duran kodu bilen kurar. */
function IlkKurulum({ kurum }) {
  const [, ciz] = useState(0);
  const [v, setV] = useState(() => ({
    dil: dil(), kurumAdi: '', saatDilimi: tarayiciDilimi(), siteAdresi: location.origin + location.pathname.replace(/\/(index\.php)?$/, ''),
    kurulumKodu: '', ad: '', eposta: '', telefon: '', yuz: '', parola: '', tekrar: '',
  }));
  const al = (a) => (ev) => setV({ ...v, [a]: ev.target.value });
  const dilSec = (d) => { dilKur(d); setV({ ...v, dil: d }); ciz((n) => n + 1); };
  const { bekliyor, hata, gonder } = useGonder(async () => {
    if (v.parola !== v.tekrar) throw new Error('İki parola aynı değil');
    const { tekrar, ...govde } = v;
    await api('kurulum_yap', govde);
    location.reload();
  });
  return (
    <Cerceve kurum={{ ...kurum, ad: v.kurumAdi || 'Nobetto' }}>
      <h1>{t('İlk kurulum')}</h1>
      <Dilimler ad={t('Dil')} anahtar="kurulum-dil" deger={v.dil} sec={dilSec} secenekler={[['tr', 'Türkçe'], ['en', 'English']]} />
      <form className="form" onSubmit={gonder}>
        <Alan ad={t('Kurulum kodu')} name="kurulumKodu" value={v.kurulumKodu} onChange={al('kurulumKodu')} required autoComplete="off" spellCheck="false" />
        <p className="aciklama">{t('Sunucuda veri/kurulum-kodu.txt dosyasının içinde yazar.')}</p>
        <h2 className="alt-baslik">{t('Kurum')}</h2>
        <Alan ad={t('Kurum ya da ekran adı')} name="kurumAdi" value={v.kurumAdi} onChange={al('kurumAdi')} required maxLength={60} />
        <DilimSecimi deger={v.saatDilimi} degistir={(d) => setV({ ...v, saatDilimi: d })} />
        <Alan ad={t('Sitenin adresi')} name="siteAdresi" type="url" value={v.siteAdresi} onChange={al('siteAdresi')} required />
        <h2 className="alt-baslik">{t('Yönetici hesabı')}</h2>
        <Alan ad={t('Ad soyad')} name="ad" value={v.ad} onChange={al('ad')} required maxLength={80} autoComplete="name" />
        <Alan ad={t('E-posta')} name="eposta" type="email" value={v.eposta} onChange={al('eposta')} required autoComplete="username" />
        <Alan ad={t('Telefon')} name="telefon" type="tel" value={v.telefon} onChange={al('telefon')} maxLength={30} autoComplete="tel" />
        <div className="alan"><small>{t('Yüzünüz')}</small><YuzSecici deger={v.yuz} sec={(yuz) => setV({ ...v, yuz })} /></div>
        <Alan ad={t('Parola (en az 10 karakter)')} name="parola" type="password" value={v.parola} onChange={al('parola')} required minLength={10} autoComplete="new-password" />
        <Alan ad={t('Parola tekrar')} name="tekrar" type="password" value={v.tekrar} onChange={al('tekrar')} required minLength={10} autoComplete="new-password" />
        {hata && <p className="form-hata" role="alert">{hata}</p>}
        <button type="submit" className="hap koyu buyuk" disabled={bekliyor}>{t('Kurulumu bitir')}</button>
      </form>
    </Cerceve>
  );
}

/** Giriş yapmadan gösterilen ekranlar için kurum adı, logo, dil. */
function useGirisBilgisi() {
  const [bilgi, setBilgi] = useState(null);
  useEffect(() => {
    api('giris_bilgisi').then(
      (v) => { dilKur(v.kurum?.dil || (navigator.language.startsWith('tr') ? 'tr' : 'en')); document.title = (v.kurum?.ad || 'Nobetto') + ' · ' + t('Kim nöbette?'); setBilgi(v); },
      () => setBilgi({ o365: false, kurum: null }),
    );
  }, []);
  return bilgi;
}

export function Giris({ ilkHata }) {
  const bilgi = useGirisBilgisi();
  const [yerel, setYerel] = useState(false);
  const [eposta, setEposta] = useState('');
  const [parola, setParola] = useState('');
  const { bekliyor, hata, gonder } = useGonder(async () => {
    await api('giris', { eposta, parola });
    location.reload(); // giriş sonrası temiz sayfa
  });
  if (!bilgi) return null;
  if (bilgi.kurulumGerekli) return <IlkKurulum kurum={bilgi.kurum} />;
  const { o365, kurum } = bilgi;
  return (
    <Cerceve kurum={kurum}>
      <h1>{t('Kim nöbette?')}</h1>
      {ilkHata && <p className="form-hata" role="alert">{t(ilkHata)}</p>}
      {o365 && (
        <>
          <a className="hap koyu buyuk" href="api.php?is=o365_basla"><MsIsareti />{t('Microsoft hesabıyla giriş')}</a>
          {!yerel && <button type="button" className="alt-baglanti" onClick={() => setYerel(true)}>{t('Yerel hesapla gir')}</button>}
        </>
      )}
      {(!o365 || yerel) && (
        <form className="form" onSubmit={gonder}>
          <Alan ad={t('E-posta')} type="email" name="eposta" value={eposta} onChange={(ev) => setEposta(ev.target.value)} required autoComplete="username" />
          <Alan ad={t('Parola')} type="password" name="parola" value={parola} onChange={(ev) => setParola(ev.target.value)} required autoComplete="current-password" />
          {hata && <p className="form-hata" role="alert">{hata}</p>}
          <button type="submit" className={'hap buyuk ' + (o365 ? 'cizgili' : 'koyu')} disabled={bekliyor}>{t('Giriş yap')}</button>
        </form>
      )}
    </Cerceve>
  );
}

export function DavetEkrani({ kod }) {
  const giris = useGirisBilgisi();
  const [bilgi, setBilgi] = useState(null);
  const [bakHata, setBakHata] = useState('');
  const [v, setV] = useState({ ad: '', eposta: '', telefon: '', yuz: '', parola: '', tekrar: '' });
  const al = (a) => (ev) => setV({ ...v, [a]: ev.target.value });
  useEffect(() => { api('davet_bak', { kod }).then(setBilgi, (x) => setBakHata(x.message)); }, [kod]);
  const { bekliyor, hata, gonder } = useGonder(async () => {
    if (v.parola !== v.tekrar) throw new Error('İki parola aynı değil');
    const { tekrar, ...govde } = v;
    await api('davet_kullan', { kod, ...govde });
    history.replaceState(null, '', location.pathname);
    location.reload();
  });
  if (!giris) return null;
  const kurulum = bilgi?.tur === 'kurulum';
  return (
    <Cerceve kurum={giris.kurum}>
      {bakHata ? (
        <>
          <h1>{t('Bağlantı geçersiz')}</h1>
          <p className="aciklama">{t(bakHata)}</p>
          <a className="hap cizgili" href={location.pathname} onClick={() => setTimeout(() => location.reload())}>{t('Giriş ekranına dön')}</a>
        </>
      ) : !bilgi ? (
        <p className="aciklama">{t('Yükleniyor…')}</p>
      ) : (
        <>
          <h1>{kurulum ? t('Yönetici hesabını açın') : t('Hoş geldiniz, {ad}', { ad: bilgi.ad.split(' ')[0] })}</h1>
          <form className="form" onSubmit={gonder}>
            {kurulum ? (
              <>
                <Alan ad={t('Ad soyad')} name="ad" value={v.ad} onChange={al('ad')} required maxLength={80} autoComplete="name" />
                <Alan ad={t('E-posta')} type="email" name="eposta" value={v.eposta} onChange={al('eposta')} required autoComplete="username" />
                <Alan ad={t('Telefon')} type="tel" name="telefon" value={v.telefon} onChange={al('telefon')} maxLength={30} autoComplete="tel" />
                <div className="alan"><small>{t('Yüzünüz')}</small><YuzSecici deger={v.yuz} sec={(yuz) => setV({ ...v, yuz })} /></div>
              </>
            ) : (
              <p className="aciklama">{t('{eposta} hesabı için parola belirleyin.', { eposta: bilgi.eposta })}</p>
            )}
            <Alan ad={t('Parola (en az 10 karakter)')} type="password" name="parola" value={v.parola} onChange={al('parola')} required minLength={10} autoComplete="new-password" />
            <Alan ad={t('Parola tekrar')} type="password" name="tekrar" value={v.tekrar} onChange={al('tekrar')} required minLength={10} autoComplete="new-password" />
            {hata && <p className="form-hata" role="alert">{hata}</p>}
            <button type="submit" className="hap koyu buyuk" disabled={bekliyor}>{kurulum ? t('Hesabı aç') : t('Parolayı kaydet')}</button>
          </form>
        </>
      )}
    </Cerceve>
  );
}
