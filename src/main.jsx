// Uygulamanın kökü: giriş durumuna göre ekran seçer (giriş, davet, pano). Demo ayrı giriş noktasıdır (demo.jsx).
import { createRoot } from 'react-dom/client';
import { useCallback, useEffect, useState } from 'react';
import { MotionConfig } from 'motion/react';
import { api, sunucuDeposu } from './depo.js';
import { Uygulama } from './uygulama.jsx';
import { DavetEkrani, Giris } from './giris.jsx';
import { Duvar } from './duvar.jsx';
import { dilKur, t } from './dil.js';

const temaOku = () => { try { return localStorage.getItem('tema'); } catch { return null; } };

async function cik() {
  await api('cikis', {}).catch(() => {});
  history.replaceState(null, '', location.pathname);
  location.reload();
}

function Kok() {
  const [durum, setDurum] = useState({ ekran: 'bekle' });
  const [koyu, setKoyu] = useState(() => (temaOku() ? temaOku() === 'koyu' : matchMedia('(prefers-color-scheme: dark)').matches));
  useEffect(() => {
    document.documentElement.dataset.tema = koyu ? 'koyu' : 'acik';
    try { localStorage.setItem('tema', koyu ? 'koyu' : 'acik'); } catch { /* özel pencere */ }
  }, [koyu]);

  const baslat = useCallback(() => {
    const duvar = location.hash.match(/^#pano=([0-9a-f]{20,80})$/);
    if (duvar) return setDurum({ ekran: 'duvar', anahtar: duvar[1] });
    const davet = location.hash.match(/^#davet=([\w-]+)$/);
    if (davet) return setDurum({ ekran: 'davet', kod: davet[1] });
    const don = location.hash.match(/^#hata=(.+)$/); // Microsoft girişinden dönen açıklama
    let ilkHata = '';
    if (don) {
      try { ilkHata = decodeURIComponent(don[1]).slice(0, 200); } catch { ilkHata = 'Giriş tamamlanamadı'; }
      history.replaceState(null, '', location.pathname);
    }
    return api('durum').then(
      (v) => {
        dilKur(v.ben.dil || v.kurum.dil);
        document.title = v.kurum.ad + ' · ' + t('Kim nöbette?');
        setDurum({ ekran: 'pano', depo: sunucuDeposu(v) });
      },
      (x) => {
        if (x.kod === 401) setDurum({ ekran: 'giris', ilkHata });
        else setDurum({ ekran: 'hata', mesaj: x.message });
      },
    );
  }, []);

  useEffect(() => {
    baslat();
    // Adres çubuğuna davet bağlantısı yapıştırılırsa sayfa yeniden başlar.
    const degisti = () => location.reload();
    addEventListener('hashchange', degisti);
    return () => removeEventListener('hashchange', degisti);
  }, [baslat]);

  return (
    <MotionConfig reducedMotion="user">
      {durum.ekran === 'pano' && <Uygulama depo={durum.depo} koyu={koyu} setKoyu={setKoyu} cik={cik} />}
      {durum.ekran === 'giris' && <Giris ilkHata={durum.ilkHata} />}
      {durum.ekran === 'davet' && <DavetEkrani kod={durum.kod} />}
      {durum.ekran === 'duvar' && <Duvar anahtar={durum.anahtar} />}
      {durum.ekran === 'hata' && (
        <div className="bos-pano">
          <h2>{t(durum.mesaj)}</h2>
          <button type="button" className="hap koyu" onClick={() => location.reload()}>{t('Yeniden dene')}</button>
        </div>
      )}
    </MotionConfig>
  );
}

createRoot(document.getElementById('kok')).render(<Kok />);
