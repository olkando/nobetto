// Yönetim ekranı: sekmeler. Lider kendi ekiplerini ve araçları, yönetici ayrıca ayarları görür.
import { useState } from 'react';
import { ArrowLeft, Plus } from 'lucide-react';
import { model, yonetebilir } from './motor.js';
import { t } from './dil.js';
import { Kutu } from './ortak.jsx';
import { Bilgi, EkipSayfasi } from './ekip.jsx';
import { Aktar, Gecmis, Rapor } from './araclar.jsx';
import { Baglantilar, BildirimAyarlari, KurumAyarlari, Tatiller } from './kurum.jsx';
import { GirisAyarlari } from './ayarlar.jsx';

export function Yonetim({ kapat, yeniAc, ilkSekme }) {
  const ben = model().ben;
  const ekipler = model().ekipler.filter(yonetebilir);
  // Yöneticiyse ilk ekip, lider ise kendi ekibi açılır.
  const [secili, setSecili] = useState(ekipler[0]?.id);
  const [yeni, setYeni] = useState(!!yeniAc);
  const [sekme, setSekme] = useState(ilkSekme || 'ekipler');
  const e = ekipler.find((x) => x.id === secili) || ekipler[0];
  const sekmeler = [
    ['ekipler', t('Ekipler'), Boolean], ['aktar', t('Aktarım')], ['rapor', t('Rapor')], ['gecmis', t('Geçmiş')],
    ...(ben.yonetici ? [['kurum', t('Kurum')], ['bildirim', t('Bildirimler')], ['tatil', t('Tatiller')], ['baglanti', t('Bağlantılar')], ['giris', t('Giriş')]] : []),
  ];
  return (
    <main>
      <div className="baslik">
        <div>
          <button type="button" className="geri" onClick={kapat}><ArrowLeft size={16} />{t('Pano')}</button>
          <h1>{t('Yönetim')}</h1>
        </div>
        {ben.yonetici && (
          <button type="button" data-r="yeni-ekip" className="hap koyu" onClick={() => { setSekme('ekipler'); setYeni(true); }}><Plus size={17} />{t('Yeni ekip')}</button>
        )}
      </div>
      <nav className="sekmeler" aria-label={t('Yönetim')}>
        {sekmeler.map(([k, ad]) => (
          <button key={k} type="button" data-r={'sekme-' + k} aria-current={sekme === k ? 'page' : undefined} onClick={() => setSekme(k)}>{ad}</button>
        ))}
      </nav>

      {sekme === 'ekipler' && (
        <>
          {ekipler.length > 1 && (
            <div className="ekip-sekmeleri" role="group" aria-label={t('Ekip')}>
              {ekipler.map((x) => (
                <button key={x.id} type="button" data-ekip={x.id} className={'renk-' + x.renk} aria-pressed={e?.id === x.id} onClick={() => setSecili(x.id)}><i />{x.ad}</button>
              ))}
            </div>
          )}
          {e ? <EkipSayfasi e={e} /> : <p className="aciklama">{t('Henüz ekip yok')}</p>}
        </>
      )}
      {sekme === 'aktar' && <Aktar />}
      {sekme === 'rapor' && <Rapor />}
      {sekme === 'gecmis' && <Gecmis />}
      {sekme === 'kurum' && <KurumAyarlari />}
      {sekme === 'bildirim' && <BildirimAyarlari />}
      {sekme === 'tatil' && <Tatiller />}
      {sekme === 'baglanti' && <Baglantilar />}
      {sekme === 'giris' && <GirisAyarlari />}

      <Kutu acik={yeni} kapat={() => setYeni(false)} baslik={t('Yeni ekip')}>
        {yeni && <Bilgi bitti={(id) => { setSecili(id); setYeni(false); }} />}
      </Kutu>
    </main>
  );
}
