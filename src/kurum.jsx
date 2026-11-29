// Yönetici ayarları: kurum ve görünüm, e-posta ve Teams, resmi tatiller, dış bağlantılar (API, duvar ekranı).
import { useCallback, useEffect, useState } from 'react';
import { ImagePlus, Trash2, X } from 'lucide-react';
import { iso, indeks, model, tarih, BUGUN } from './motor.js';
import { t } from './dil.js';
import { Alan, dosyaOku, KopyalaDugmesi, Metin, Onay, Secim, useGonder, useUyg } from './ortak.jsx';

const DILIMLER = () => {
  try { return Intl.supportedValuesOf('timeZone'); } catch { return ['Europe/Istanbul', 'Europe/London', 'Europe/Berlin', 'America/New_York', 'Asia/Dubai', 'UTC']; }
};

export function DilimSecimi({ deger, degistir }) {
  const liste = DILIMLER();
  if (!liste.includes(deger)) liste.unshift(deger);
  return <Secim ad={t('Saat dilimi')} name="saatDilimi" value={deger} onChange={(ev) => degistir(ev.target.value)} secenekler={liste.map((x) => [x, x.replace('_', ' ')])} />;
}

function useAyarlar() {
  const { yap, bildir } = useUyg();
  const [a, setA] = useState(null);
  const yukle = useCallback(async () => setA((await yap('kurum_getir', {})).ayarlar), [yap]);
  useEffect(() => { yukle().catch((x) => bildir(t(x.message))); }, [yukle]);
  return { a, yukle };
}

function Gorsel({ ad, etiket, aciklama, adres, yukle }) {
  const { yap, bildir, ornek } = useUyg();
  const sec = async (ev) => {
    const d = ev.target.files[0];
    ev.target.value = '';
    if (!d) return;
    if (d.size > 1048576) { bildir(t('Görsel 1 MB’tan küçük olmalı')); return; }
    try {
      const veri = await dosyaOku(d);
      await yap('gorsel_yukle', { ad, veri, tur: ornek ? d.type : undefined });
      await yukle();
      bildir(t('Görsel kaydedildi'));
    } catch (x) { bildir(t(x.message)); }
  };
  const sil = () => yap('gorsel_yukle', { ad, sil: true }).then(yukle).catch((x) => bildir(t(x.message)));
  return (
    <div className="alan gorsel-alani">
      <small>{etiket}</small>
      <div className={'gorsel-kutu ' + ad}>
        {adres ? <img src={adres} alt="" /> : <span>{t('Görsel yok')}</span>}
      </div>
      <p className="aciklama">{aciklama}</p>
      <span className="satir-eylem sol">
        <label className="hap yumusak dosya-dugme"><ImagePlus size={16} />{t('Görsel seç')}<input type="file" accept="image/png,image/jpeg,image/webp" onChange={sec} /></label>
        {adres && <button type="button" className="yuvarlak" aria-label={t('Kaldır')} onClick={sil}><Trash2 size={15} /></button>}
      </span>
    </div>
  );
}

export function KurumAyarlari() {
  const { yap, bildir } = useUyg();
  const { a, yukle } = useAyarlar();
  const [v, setV] = useState(null);
  useEffect(() => { if (a && !v) setV({ ...a, siteAdresi: a.siteAdresi || location.origin + location.pathname.replace(/\/$/, '') }); }, [a]);
  const kaydet = useGonder(async () => {
    await yap('kurum_kaydet', v);
    await yukle();
    bildir(t('Kurum ayarları kaydedildi'));
  });
  if (!v) return <p className="aciklama">{t('Yükleniyor…')}</p>;
  const al = (k) => (ev) => setV({ ...v, [k]: ev.target.value });
  return (
    <form className="yonetim" onSubmit={kaydet.gonder}>
      <div>
        <section className="bolum" data-r="kurum">
          <header><h2>{t('Kurum ve görünüm')}</h2></header>
          <div className="form">
            <Alan ad={t('Kurum ya da ekran adı')} name="kurumAdi" value={v.ad} onChange={al('ad')} required maxLength={60} />
            <Gorsel ad="logo" etiket={t('Logo')} aciklama={t('Kare PNG, JPG ya da WebP; en az 192 piksel, 1 MB’a kadar.')} adres={a.logo} yukle={yukle} />
            <Secim ad={t('Dil')} name="dil" value={v.dil} onChange={al('dil')} secenekler={[['tr', 'Türkçe'], ['en', 'English']]} />
            <DilimSecimi deger={v.saatDilimi} degistir={(d) => setV({ ...v, saatDilimi: d })} />
          </div>
        </section>
        <section className="bolum">
          <header><h2>{t('Destek bilgisi')}</h2></header>
          <div className="form">
            <Metin ad={t('Giriş ekranında ve panonun altında görünecek kısa not')} name="destekMetni" value={v.destekMetni} onChange={al('destekMetni')} maxLength={300} />
            <Alan ad={t('Yardım masası telefonu')} type="tel" name="destekTelefon" value={v.destekTelefon} onChange={al('destekTelefon')} maxLength={30} />
          </div>
        </section>
      </div>
      <div>
        <section className="bolum" data-r="paylasim">
          <header><h2>{t('Bağlantı paylaşımı ve arama')}</h2></header>
          <div className="form">
            <Alan ad={t('Sitenin adresi (e-postalarda ve paylaşımda kullanılır)')} type="url" name="siteAdresi" value={v.siteAdresi} onChange={al('siteAdresi')} />
            <Alan ad={t('Paylaşım başlığı (OpenGraph)')} name="paylasimBaslik" value={v.paylasimBaslik} onChange={al('paylasimBaslik')} maxLength={90} placeholder={v.ad + ' · ' + t('Kim nöbette?')} />
            <Metin ad={t('Paylaşım açıklaması')} name="paylasimAciklama" value={v.paylasimAciklama} onChange={al('paylasimAciklama')} maxLength={200} />
            <Gorsel ad="paylasim" etiket={t('Paylaşım görseli')} aciklama={t('Önerilen 1200 × 630. Yoksa logo kullanılır. Önizlemenin görünmesi için adresin internetten erişilebilir olması gerekir.')} adres={a.paylasimGorseli} yukle={yukle} />
            <div className="paylasim-onizleme">
              {a.paylasimGorseli || a.logo ? <img src={a.paylasimGorseli || a.logo} alt="" /> : <span />}
              <p><b>{v.paylasimBaslik || v.ad + ' · ' + t('Kim nöbette?')}</b><small>{v.paylasimAciklama || t('Her ekibin bugünkü nöbetçisi tek ekranda.')}</small><small>{v.siteAdresi.replace(/^https?:\/\//, '')}</small></p>
            </div>
            <Onay etiket={t('Arama motorları bu siteyi listeleyebilsin')} checked={!!v.aramaGorunur} onChange={(ev) => setV({ ...v, aramaGorunur: ev.target.checked })} />
          </div>
        </section>
        {kaydet.hata && <p className="form-hata" role="alert">{kaydet.hata}</p>}
        <button type="submit" className="hap koyu genis" disabled={kaydet.bekliyor}>{t('Kaydet')}</button>
      </div>
    </form>
  );
}

export function BildirimAyarlari() {
  const { yap, bildir } = useUyg();
  const { a, yukle } = useAyarlar();
  const [v, setV] = useState(null);
  const [sonuc, setSonuc] = useState('');
  useEffect(() => { if (a && !v) setV({ ...a, smtpParola: '', teamsAdresi: '' }); }, [a]);
  const kaydet = useGonder(async () => {
    await yap('bildirim_ayarla', { ...v, smtpPort: Number(v.smtpPort) });
    setV({ ...v, smtpParola: '', teamsAdresi: '' });
    await yukle();
    bildir(t('Bildirim ayarları kaydedildi'));
  });
  const dene = useGonder(async () => setSonuc((await yap('deneme_postasi', {})).mesaj));
  if (!v) return <p className="aciklama">{t('Yükleniyor…')}</p>;
  const al = (k) => (ev) => setV({ ...v, [k]: ev.target.value });
  const isaret = (k) => (ev) => setV({ ...v, [k]: ev.target.checked });
  return (
    <form className="yonetim" onSubmit={kaydet.gonder}>
      <div>
        <section className="bolum" data-r="eposta">
          <header><h2>{t('E-posta bildirimleri')}</h2></header>
          <div className="form">
            <Onay etiket={t('E-posta gönderimi açık')} checked={!!v.bildirimAcik} onChange={isaret('bildirimAcik')} />
            <div className="yan-yana">
              <Alan ad={t('SMTP sunucusu')} name="smtpSunucu" value={v.smtpSunucu} onChange={al('smtpSunucu')} placeholder="smtp.sirket.com" />
              <Alan ad={t('Port')} type="number" name="smtpPort" value={v.smtpPort} onChange={al('smtpPort')} />
            </div>
            <Secim ad={t('Güvenlik')} name="smtpGuvenlik" value={v.smtpGuvenlik} onChange={al('smtpGuvenlik')} secenekler={[['starttls', 'STARTTLS'], ['ssl', 'SSL/TLS'], ['yok', t('Şifresiz (yalnız iç ağ)')]]} />
            <Alan ad={t('Kullanıcı adı (gerekmiyorsa boş)')} name="smtpKullanici" value={v.smtpKullanici} onChange={al('smtpKullanici')} autoComplete="off" />
            <Alan ad={a.smtpParolaVar ? t('Parola (kayıtlı; değiştirmek için yazın)') : t('Parola')} type="password" name="smtpParola" value={v.smtpParola} onChange={al('smtpParola')} autoComplete="new-password" />
            <Alan ad={t('Gönderen adresi')} type="email" name="smtpGonderen" value={v.smtpGonderen} onChange={al('smtpGonderen')} />
            <Alan ad={t('“Yarın nöbet sizde” hatırlatma saati')} type="time" name="hatirlatmaSaati" value={v.hatirlatmaSaati} onChange={al('hatirlatmaSaati')} />
          </div>
          <button type="button" className="hap cizgili" disabled={dene.bekliyor || !a.bildirimAcik} onClick={dene.gonder}>{t('Bana deneme iletisi gönder')}</button>
          {dene.hata && <p className="form-hata" role="alert">{dene.hata}</p>}
          {sonuc && <p className="sonuc">{t(sonuc)}</p>}
          <p className="aciklama">{t('Nöbete yazılana, devredene ve çakışmada lidere ileti gider. Herkes kendi hesabından kapatabilir.')}</p>
        </section>
      </div>
      <div>
        <section className="bolum" data-r="teams">
          <header><h2>{t('Teams kanalına günlük liste')}</h2></header>
          <div className="form">
            <Onay etiket={t('Her gün bugünün nöbetçilerini yaz')} checked={!!v.teamsAcik} onChange={isaret('teamsAcik')} />
            <Alan ad={a.teamsAdresiVar ? t('Kanal adresi (kayıtlı; değiştirmek için yazın)') : t('Kanal adresi (Workflows ya da Incoming Webhook)')} name="teamsAdresi" value={v.teamsAdresi} onChange={al('teamsAdresi')} placeholder="https://…" autoComplete="off" />
            <Alan ad={t('Gönderim saati')} type="time" name="teamsSaati" value={v.teamsSaati} onChange={al('teamsSaati')} />
          </div>
        </section>
        <section className="bolum">
          <header><h2>{t('Zamanlanmış görev')}</h2></header>
          <p className={a.sonGorev ? 'sonuc' : 'form-hata'}>{a.sonGorev ? t('Son çalışma: {z}', { z: a.sonGorev }) : t('Hiç çalışmamış. Hatırlatmalar için sunucuda gorev.php 10 dakikada bir çalışmalı (kurulum rehberine bakın).')}</p>
          {a.bekleyenPosta > 0 && <p className="aciklama">{t('Gönderim bekleyen {n} ileti var.', { n: a.bekleyenPosta })}</p>}
          {a.hataliPosta && <p className="form-hata">{t('Son gönderim hatası: {h}', { h: a.hataliPosta })}</p>}
        </section>
        {kaydet.hata && <p className="form-hata" role="alert">{kaydet.hata}</p>}
        <button type="submit" className="hap koyu genis" disabled={kaydet.bekliyor}>{t('Kaydet')}</button>
      </div>
    </form>
  );
}

export function Tatiller() {
  const { yap, bildir } = useUyg();
  const [tarihi, setTarih] = useState(() => iso(BUGUN + 1));
  const [ad, setAd] = useState('');
  const ekle = useGonder(async () => {
    await yap('tatil_ekle', { tarih: tarihi, ad });
    setAd('');
  });
  const liste = model().tatiller.filter((x) => x.tarih >= iso(BUGUN - 7));
  return (
    <section className="bolum" data-r="tatiller">
      <header><h2>{t('Resmi tatiller')}</h2></header>
      <p className="aciklama">{t('Takvimde işaretlenir ve raporda ayrıca sayılır.')}</p>
      <ul className="satirlar">
        {liste.map((x) => (
          <li key={x.id}>
            <span className="yaprak"><small>{tarih(indeks(x.tarih)).ay.slice(0, 3)}</small><b>{tarih(indeks(x.tarih)).gun}</b></span>
            <span className="satir-yazi"><b>{x.ad}</b><small>{tarih(indeks(x.tarih)).uzunGun}</small></span>
            <button type="button" className="yuvarlak" aria-label={t('Kaldır')} onClick={() => yap('tatil_sil', { id: x.id }).catch((h) => bildir(t(h.message)))}><X size={15} /></button>
          </li>
        ))}
      </ul>
      {!liste.length && <p className="aciklama">{t('Henüz tatil girilmedi.')}</p>}
      <form className="form" onSubmit={ekle.gonder}>
        <div className="yan-yana">
          <Alan ad={t('Tarih')} type="date" name="tatilTarihi" value={tarihi} onChange={(ev) => setTarih(ev.target.value)} required />
          <Alan ad={t('Adı')} name="tatilAdi" value={ad} onChange={(ev) => setAd(ev.target.value)} required maxLength={60} />
        </div>
        {ekle.hata && <p className="form-hata" role="alert">{ekle.hata}</p>}
        <button type="submit" className="hap cizgili" disabled={ekle.bekliyor}>{t('Tatil ekle')}</button>
      </form>
    </section>
  );
}

function Anahtar({ tur, baslik, aciklama, var: varMi, yukle, adres }) {
  const { yap, bildir } = useUyg();
  const [anahtar, setAnahtar] = useState('');
  const uret = (kapat) => yap('anahtar_uret', { tur, kapat }).then((v) => { setAnahtar(v.anahtar || ''); return yukle(); }).catch((x) => bildir(t(x.message)));
  return (
    <section className="bolum" data-r={'anahtar-' + tur}>
      <header><h2>{baslik}</h2></header>
      <p className="aciklama">{aciklama}</p>
      {anahtar && (
        <>
          <p className="baglanti">{adres(anahtar)}</p>
          <KopyalaDugmesi metin={adres(anahtar)} />
          <p className="aciklama">{t('Bu adres bir daha gösterilmez; şimdi kaydedin.')}</p>
        </>
      )}
      {!anahtar && varMi && <p className="sonuc">{t('Açık. Adres kaybolduysa yenisini üretin; eskisi geçersiz olur.')}</p>}
      <button type="button" className="hap koyu genis" onClick={() => uret(false)}>{varMi ? t('Yenisini üret') : t('Adres üret')}</button>
      {varMi && <button type="button" className="hap yumusak" onClick={() => uret(true)}>{t('Kapat')}</button>}
    </section>
  );
}

export function Baglantilar() {
  const { a, yukle } = useAyarlar();
  if (!a) return <p className="aciklama">{t('Yükleniyor…')}</p>;
  const kok = location.origin + location.pathname;
  return (
    <div className="yonetim">
      <Anahtar tur="pano" baslik={t('Duvar ekranı')} aciklama={t('Operasyon odasındaki televizyonda giriş yapmadan açılan, salt okunur ve büyük yazılı ekran. Adresi bilen görür.')} var={a.panoAnahtariVar} yukle={yukle} adres={(k) => kok + '#pano=' + k} />
      <Anahtar tur="api" baslik={t('Salt okunur API')} aciklama={t('Çağrı ya da izleme sisteminiz “bu sistemin nöbetçisi kim” diye sorabilsin. Örnek: api.php?is=nobet&ekip=vpn')} var={a.apiAnahtariVar} yukle={yukle} adres={(k) => `curl -H "Authorization: Bearer ${k}" "${kok}api.php?is=nobet"`} />
    </div>
  );
}
