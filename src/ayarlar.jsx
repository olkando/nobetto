// Giriş ayarları (yalnız yönetici): Microsoft 365 bağlantısı ve "hangi OU / grup hangi ekibin lideri".
import { useCallback, useEffect, useState } from 'react';
import { Check, Copy, RefreshCw, X } from 'lucide-react';
import { ekip, model } from './motor.js';
import { Alan, useGonder, useUyg } from './ortak.jsx';
import { t } from './dil.js';

const ozet = (s) => t('{e} kişi eklendi, {c} kişi çıkarıldı', { e: s.eklenen, c: s.cikarilan })
  + (s.atlanan?.length ? '. ' + t('Yerel hesapla çakıştığı için atlanan: {l}', { l: s.atlanan.join(', ') }) : '');

/** Ekip sayfasındaki "Dizinden yenile": yalnız Microsoft ile girmiş kişiler varken ya da örnekte görünür. */
export function DizinDugmesi({ ekip: id }) {
  const { yap, bildir } = useUyg();
  const [bekliyor, setBekliyor] = useState(false);
  const e = ekip(id);
  if (!e?.uyeler.some((u) => u.dizinden)) return null;
  return (
    <button
      type="button"
      className="yuvarlak"
      title={t('Dizinden yenile')}
      aria-label={t('Dizinden yenile')}
      disabled={bekliyor}
      onClick={async () => {
        setBekliyor(true);
        try { bildir(ozet(await yap('dizin_esitle', { ekip: id }))); } catch (x) { bildir(t(x.message)); }
        setBekliyor(false);
      }}
    >
      <RefreshCw size={15} />
    </button>
  );
}

/** Kişi ekle: AD'de lidere bağlı olanlar ve dizinde arama. */
export function DizindenSec({ e, bitti }) {
  const { yap, oku, bildir } = useUyg();
  const [bagli, setBagli] = useState(null);
  const [q, setQ] = useState('');
  const [bulunan, setBulunan] = useState([]);
  const [secili, setSecili] = useState([]);
  const [hata, setHata] = useState('');
  useEffect(() => { oku('ekip_adaylari', { ekip: e.id }).then((v) => setBagli(v.kisiler), (x) => { setHata(t(x.message)); setBagli([]); }); }, [e.id, oku]);
  useEffect(() => {
    if (q.trim().length < 2) { setBulunan([]); return undefined; }
    let iptal = false;
    const bekle = setTimeout(() => {
      oku('dizin_ara', { ekip: e.id, q: q.trim() }).then((v) => !iptal && setBulunan(v.kisiler), (x) => !iptal && setHata(t(x.message)));
    }, 350);
    return () => { iptal = true; clearTimeout(bekle); };
  }, [q, e.id, oku]);
  const ekle = useGonder(async () => {
    const s = await yap('uye_dizinden', { ekip: e.id, kimlikler: secili });
    bildir(t('{n} kişi eklendi', { n: s.eklenen }) + (s.atlanan.length ? ', ' + t('atlanan: {l}', { l: s.atlanan.join(', ') }) : ''));
    bitti();
  });
  const degistir = (k) => setSecili(secili.includes(k) ? secili.filter((x) => x !== k) : [...secili, k]);
  const aramada = q.trim().length >= 2;
  const liste = aramada ? bulunan : bagli || [];
  return (
    <form className="form" onSubmit={ekle.gonder}>
      <Alan ad={t('Dizinde ara')} name="dizin-ara" type="search" value={q} onChange={(ev) => setQ(ev.target.value)} onKeyDown={(ev) => ev.key === 'Enter' && ev.preventDefault()} placeholder={t('Ad ya da e-posta')} autoComplete="off" />
      <p className="aciklama">{aramada ? t('Arama sonucu') : t('Size bağlı kişiler')}</p>
      <ul className="dizin-liste">
        {liste.map((k) => (
          <li key={k.kimlik}>
            <label className={k.ekipte ? 'ekipte' : ''}>
              <input type="checkbox" disabled={k.ekipte} checked={k.ekipte || secili.includes(k.kimlik)} onChange={() => degistir(k.kimlik)} />
              <span className="satir-yazi">
                <b>{k.ad}</b>
                <small>{k.ekipte ? t('Zaten ekipte') : [k.unvan, k.eposta].filter(Boolean).join(' · ')}</small>
              </span>
            </label>
          </li>
        ))}
      </ul>
      {!aramada && bagli === null && <p className="aciklama">{t('Dizinden okunuyor…')}</p>}
      {!aramada && bagli?.length === 0 && <p className="aciklama">{t('Dizinde size bağlı kimse görünmüyor; adla arayın.')}</p>}
      {aramada && !bulunan.length && <p className="aciklama">{t('Sonuç yok.')}</p>}
      {!aramada && liste.some((k) => !k.ekipte) && (
        <button type="button" className="alt-baglanti" onClick={() => setSecili(liste.filter((k) => !k.ekipte).map((k) => k.kimlik))}>{t('Hepsini seç')}</button>
      )}
      {(hata || ekle.hata) && <p className="form-hata" role="alert">{hata || ekle.hata}</p>}
      <button type="submit" className="hap koyu genis" disabled={!secili.length || ekle.bekliyor}>{secili.length ? t('{n} kişiyi ekle', { n: secili.length }) : t('Kişi seçin')}</button>
    </form>
  );
}

/** Genel kural: bu OU / gruptakiler girince kendi ekibi açılır. */
function LiderOU({ kurallar, yukle }) {
  const { yap, bildir } = useUyg();
  const [v, setV] = useState({ tur: 'ou', deger: '' });
  const ekle = useGonder(async () => {
    await yap('lider_kurali_ekle', { tur: v.tur, deger: v.deger.trim() });
    setV({ ...v, deger: '' });
    await yukle();
  });
  return (
    <section className="bolum" data-r="liderler">
      <header><h2>{t('Liderler kim?')}</h2></header>
      <p className="aciklama">{t('Buradaki kişiler girince ekibi açılır; kendisine bağlı kişileri seçip nöbet sırasını kurar.')}</p>
      <ul className="kurallar">
        {kurallar.map((x) => (
          <li key={x.id} className="kural">
            <span><b>{x.tur === 'ou' ? t('AD’deki OU') : t('Microsoft grubu')}</b><small>{x.deger}</small></span>
            <button type="button" className="yuvarlak" aria-label={t('Lider kuralını kaldır')} title={t('Kaldır')} onClick={() => yap('lider_kurali_sil', { id: x.id }).then(yukle).catch((h) => bildir(t(h.message)))}><X size={15} /></button>
          </li>
        ))}
      </ul>
      <form className="form" onSubmit={ekle.gonder}>
        <label className="alan"><small>{t('Neye göre')}</small><select name="lider-tur" value={v.tur} onChange={(ev) => setV({ ...v, tur: ev.target.value })}><option value="ou">{t('AD’deki OU')}</option><option value="grup">{t('Microsoft grubu')}</option></select></label>
        <Alan
          ad={v.tur === 'ou' ? t('Liderlerin OU yolu (distinguishedName)') : t('Grubun nesne kimliği (Object ID)')}
          name="lider-deger"
          value={v.deger}
          onChange={(ev) => setV({ ...v, deger: ev.target.value })}
          placeholder={v.tur === 'ou' ? 'OU=Liderler,OU=BT,DC=sirket,DC=local' : '00000000-0000-0000-0000-000000000000'}
          required
        />
        {ekle.hata && <p className="form-hata" role="alert">{ekle.hata}</p>}
        <button type="submit" className="hap koyu genis" disabled={ekle.bekliyor}>{t('Ekle')}</button>
      </form>
    </section>
  );
}

export function GirisAyarlari() {
  const { yap, bildir } = useUyg();
  const [a, setA] = useState(null);
  const [v, setV] = useState(null);
  const [kopyalandi, setKopyalandi] = useState(false);
  const [sonuc, setSonuc] = useState('');
  const ekipler = model().ekipler;
  const [kural, setKural] = useState({ ekip: ekipler[0]?.id || '', rol: 'lider', tur: 'ou', deger: '' });

  const yukle = useCallback(async () => {
    const x = await yap('ayar_getir', {});
    setA(x);
    setV((o) => o || { acik: x.acik, herkes: x.herkes, kiraci: x.kiraci, istemci: x.istemci, sir: '' });
  }, [yap]);
  useEffect(() => { yukle().catch((x) => bildir(t(x.message))); }, [yukle, bildir]);

  const kaydet = useGonder(async () => {
    await yap('ayar_kaydet', v);
    setV({ ...v, sir: '' });
    await yukle();
    bildir(t('Giriş ayarları kaydedildi'));
  });
  const kuralEkle = useGonder(async () => {
    await yap('kural_ekle', { ...kural, ekip: Number(kural.ekip), deger: kural.deger.trim() });
    setKural({ ...kural, deger: '' });
    await yukle();
  });
  const sina = useGonder(async () => setSonuc(t((await yap('ayar_sina', {})).mesaj)));
  const esitle = useGonder(async () => setSonuc(ozet(await yap('dizin_esitle', {}))));

  if (!a || !v) return <p className="aciklama">{t('Yükleniyor…')}</p>;
  const al = (alan) => (ev) => setV({ ...v, [alan]: ev.target.value });
  const k = (alan) => (ev) => setKural({ ...kural, [alan]: ev.target.value });

  return (
    <div className="yonetim">
      <div>
        <LiderOU kurallar={a.liderKurallari} yukle={yukle} />
        <section className="bolum">
          <button type="button" className="hap yumusak" disabled={esitle.bekliyor || !(a.kurallar.length || a.liderKurallari.length)} onClick={esitle.gonder}><RefreshCw size={16} />{t('Dizinden eşitle')}</button>
          {esitle.hata && <p className="form-hata" role="alert">{esitle.hata}</p>}
          {sonuc && <p className="sonuc" role="status">{sonuc}</p>}
          <details>
            <summary>{t('Ekip bazlı kurallar (isteğe bağlı)')}</summary>
          {ekipler.length === 0 ? <p className="aciklama">{t('Önce ekip açın.')}</p> : (
            <>
              <ul className="kurallar">
                {a.kurallar.map((x) => (
                  <li key={x.id} className="kural">
                    <span>
                      <b>{ekip(x.ekip)?.ad} · {x.rol === 'lider' ? t('liderleri') : t('üyeleri')}</b>
                      <small>{x.tur === 'ou' ? 'OU' : t('Grup')}: {x.deger}</small>
                    </span>
                    <button type="button" className="yuvarlak" aria-label={t('Kuralı kaldır')} title={t('Kaldır')} onClick={() => yap('kural_sil', { id: x.id }).then(yukle).catch((h) => bildir(t(h.message)))}><X size={15} /></button>
                  </li>
                ))}
              </ul>
              {!a.kurallar.length && <p className="aciklama">{t('Henüz kural yok.')}</p>}
              <form className="form" onSubmit={kuralEkle.gonder}>
                <div className="yan-yana">
                  <label className="alan"><small>{t('Ekip')}</small><select value={kural.ekip} onChange={k('ekip')}>{ekipler.map((e) => <option key={e.id} value={e.id}>{e.ad}</option>)}</select></label>
                  <label className="alan"><small>{t('Kimler')}</small><select value={kural.rol} onChange={k('rol')}><option value="lider">{t('Liderleri')}</option><option value="uye">{t('Üyeleri')}</option></select></label>
                </div>
                <label className="alan"><small>{t('Neye göre')}</small><select value={kural.tur} onChange={k('tur')}><option value="ou">{t('AD’deki OU')}</option><option value="grup">{t('Microsoft grubu')}</option></select></label>
                <Alan
                  ad={kural.tur === 'ou' ? t('OU yolu (distinguishedName)') : t('Grubun nesne kimliği (Object ID)')}
                  name="deger"
                  value={kural.deger}
                  onChange={k('deger')}
                  placeholder={kural.tur === 'ou' ? 'OU=Liderler,OU=Network,DC=sirket,DC=local' : '00000000-0000-0000-0000-000000000000'}
                  required
                />
                {kuralEkle.hata && <p className="form-hata" role="alert">{kuralEkle.hata}</p>}
                <button type="submit" className="hap cizgili" disabled={kuralEkle.bekliyor}>{t('Kural ekle')}</button>
              </form>
            </>
          )}
          </details>
        </section>
      </div>
      <div>
        <section className="bolum" data-r="microsoft">
          <header><h2>{t('Microsoft 365 ile giriş')}</h2></header>
          <form className="form" onSubmit={kaydet.gonder}>
            <Alan ad={t('Dizin (kiracı) kimliği · Directory (tenant) ID')} name="kiraci" value={v.kiraci} onChange={al('kiraci')} autoComplete="off" />
            <Alan ad={t('Uygulama kimliği · Application (client) ID')} name="istemci" value={v.istemci} onChange={al('istemci')} autoComplete="off" />
            <Alan ad={a.sirVar ? t('Gizli anahtar (kayıtlı; değiştirmek için yazın)') : t('Gizli anahtar · Client secret (Value)')} name="sir" type="password" value={v.sir} onChange={al('sir')} autoComplete="new-password" />
            <div className="alan">
              <small>{t('Yönlendirme adresi (Redirect URI, Web)')}</small>
              <p className="baglanti">{a.donusAdresi}</p>
              <button type="button" className="hap yumusak" onClick={async () => { await navigator.clipboard.writeText(a.donusAdresi); setKopyalandi(true); }}>
                {kopyalandi ? <><Check size={16} />{t('Kopyalandı')}</> : <><Copy size={16} />{t('Adresi kopyala')}</>}
              </button>
            </div>
            <p className="aciklama">{t('Uygulama izinleri (yönetici onayıyla):')} <b>User.Read.All</b>, <b>GroupMember.Read.All</b></p>
            <label className="onay"><input type="checkbox" checked={v.acik} onChange={(ev) => setV({ ...v, acik: ev.target.checked })} />{t('Microsoft ile giriş açık')}</label>
            <label className="onay"><input type="checkbox" checked={v.herkes} onChange={(ev) => setV({ ...v, herkes: ev.target.checked })} />{t('Şirketteki herkes girip bakabilsin')}</label>
            {kaydet.hata && <p className="form-hata" role="alert">{kaydet.hata}</p>}
            <button type="submit" className="hap koyu genis" disabled={kaydet.bekliyor}>{t('Kaydet')}</button>
            <button type="button" className="hap cizgili" disabled={sina.bekliyor || !a.sirVar} onClick={sina.gonder}>{t('Bağlantıyı sına')}</button>
            {sina.hata && <p className="form-hata" role="alert">{sina.hata}</p>}
          </form>
        </section>
      </div>
    </div>
  );
}
