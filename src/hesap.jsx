// Hesabım: (lider ve yöneticide) yok olacağım günler ve bilgilerim; herkeste, takvim aboneliği, bildirim ve dil, bilgilerim, parola.
import { useState } from 'react';
import { CalendarPlus } from 'lucide-react';
import { kisi, model } from './motor.js';
import { t } from './dil.js';
import { Alan, KopyalaDugmesi, Kutu, Onay, Secim, useGonder, useUyg } from './ortak.jsx';
import { Kisi, Yokluklar } from './ekip.jsx';

function Takvim() {
  const { yap, bildir } = useUyg();
  const [adres, setAdres] = useState('');
  const acik = model().ben.takvimVar;
  const uret = (kapat) => yap('takvim_anahtari', { kapat })
    .then((v) => setAdres(v.anahtar ? `${location.origin}${location.pathname}api.php?is=takvim&a=${v.anahtar}` : ''))
    .catch((x) => bildir(t(x.message)));
  return (
    <div data-r="takvim">
      <h3 className="alt-baslik">{t('Nöbetlerim takvimimde görünsün')}</h3>
      <p className="aciklama">{t('Outlook ya da telefon takvimine abonelik olarak ekleyin: “İnternetten abone ol”.')}</p>
      {adres ? (
        <>
          <p className="baglanti">{adres}</p>
          <KopyalaDugmesi metin={adres} etiket={t('Adresi kopyala')} />
        </>
      ) : (
        <button type="button" className="hap cizgili" onClick={() => uret(false)}><CalendarPlus size={16} />{acik ? t('Yeni takvim adresi üret') : t('Takvim adresi al')}</button>
      )}
      {(acik || adres) && <button type="button" className="alt-baglanti" onClick={() => uret(true)}>{t('Aboneliği kapat')}</button>}
    </div>
  );
}

export function Hesabim({ acik, kapat }) {
  const { yap, bildir, ornek } = useUyg();
  const ben = kisi(model().ben.id);
  const tercih = model().ben;
  const [eski, setEski] = useState('');
  const [yeni, setYeni] = useState('');
  const parola = useGonder(async () => {
    await yap('parola_degistir', { eski, yeni });
    setEski('');
    setYeni('');
    bildir(t('Parola değiştirildi'));
  });
  if (!ben) return null;
  // Lider ve yönetici olmayanlar yalnız bakar: yalnız panoyu etkilemeyen kişisel ayarlar görünür.
  const degistirir = tercih.yonetici || tercih.yonettigi.length > 0;
  const tercihKaydet = (d) => yap('tercih', { bildirim: tercih.bildirim !== false, dil: tercih.dil || '', ...d }).then(() => bildir(t('Kaydedildi')), (x) => bildir(t(x.message)));
  return (
    <Kutu acik={acik} kapat={kapat} baslik={t('Hesabım')}>
      {acik && (
        <>
          {degistirir ? (
            <>
              <h3 className="alt-baslik">{t('Yok olacağım günler')}</h3>
              <Yokluklar kisiler={[ben]} />
            </>
          ) : (
            <p className="aciklama">{t('Yok olacağınız günleri ve telefon değişikliğini ekip liderinize bildirin; panoyu yalnız lider ve yönetici değiştirir.')}</p>
          )}
          <Takvim />
          <h3 className="alt-baslik">{t('Tercihler')}</h3>
          <div className="form">
            <Onay etiket={t('Nöbetimle ilgili e-posta gönderilsin')} checked={tercih.bildirim !== false} onChange={(ev) => tercihKaydet({ bildirim: ev.target.checked })} />
            <Secim ad={t('Dil')} value={tercih.dil || ''} onChange={(ev) => tercihKaydet({ dil: ev.target.value })} secenekler={[['', t('Kurum dili')], ['tr', 'Türkçe'], ['en', 'English']]} />
          </div>
          {degistirir && (
            <>
              <h3 className="alt-baslik">{t('Bilgilerim')}</h3>
              <Kisi
                deger={{ ad: ben.ad, eposta: ben.eposta, telefon: ben.telefon, yuz: ben.yuz }}
                dizin={ben.dizin}
                dugme={t('Kaydet')}
                onSubmit={async (v) => { await yap('kisi_kaydet', { id: ben.id, ad: v.ad, eposta: v.eposta, telefon: v.telefon, yuz: v.yuz }); bildir(t('Kaydedildi')); }}
              />
            </>
          )}
          {!ornek && !ben.dizin && (
            <>
              <h3 className="alt-baslik">{t('Parola')}</h3>
              <form className="form" onSubmit={parola.gonder}>
                <Alan ad={t('Şimdiki parola')} type="password" name="eski" value={eski} onChange={(ev) => setEski(ev.target.value)} required autoComplete="current-password" />
                <Alan ad={t('Yeni parola (en az 10 karakter)')} type="password" name="yeni" value={yeni} onChange={(ev) => setYeni(ev.target.value)} required minLength={10} autoComplete="new-password" />
                {parola.hata && <p className="form-hata" role="alert">{parola.hata}</p>}
                <button type="submit" className="hap cizgili" disabled={parola.bekliyor}>{t('Parolayı değiştir')}</button>
              </form>
            </>
          )}
        </>
      )}
    </Kutu>
  );
}
