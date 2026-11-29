// Duvar ekranı: giriş yapmadan, adresindeki anahtarla açılan salt okunur büyük ekran. Dakikada bir yenilenir.
import { useEffect, useState } from 'react';
import { BUGUN, model, modelKur, nobetci, saatli, tarih, tatil } from './motor.js';
import { dilKur, t } from './dil.js';
import { Yuz } from './ortak.jsx';
import { Marka } from './pano.jsx';

async function oku(anahtar) {
  // Anahtar adreste değil başlıkta gider: sunucu kayıtlarına düşmez.
  const y = await fetch('api.php?is=pano', { headers: { Accept: 'application/json', 'X-Nobetto-Anahtar': anahtar }, cache: 'no-store' });
  let v = null;
  try { v = await y.json(); } catch { /* aşağıda */ }
  if (!y.ok || !v?.tamam) {
    const h = new Error(v?.hata || 'Sunucuya ulaşılamadı');
    h.kod = y.status;
    throw h;
  }
  return v;
}

function Kutucuk({ e }) {
  const k = nobetci(e, BUGUN);
  const y = k && nobetci(e, BUGUN, 1);
  const s = saatli(e, BUGUN);
  return (
    <article className={`duvar-kart renk-${e.renk}${k ? '' : ' bos'}`}>
      <span className="duvar-yuz">{k ? <Yuz kisi={k} /> : '?'}</span>
      <div>
        <p className="duvar-ekip">{e.ad}</p>
        <h2>{k ? k.ad : t('Henüz girilmedi')}</h2>
        <p className="duvar-no">{k?.tel}</p>
        {s && <p className="duvar-saatli">{s.bas}–{s.son} {s.ad} · {s.tel}</p>}
        {y && <p className="duvar-yedek">{t('Yedek')}: {y.ad} · {y.tel}</p>}
      </div>
    </article>
  );
}

export function Duvar({ anahtar, kaynak, kapat }) {
  const [durum, setDurum] = useState(null);
  const [hata, setHata] = useState('');
  const [simdi, setSimdi] = useState(() => new Date());
  useEffect(() => {
    let iptal = false;
    const yukle = () => (kaynak ? Promise.resolve(kaynak()) : oku(anahtar)).then(
      (v) => { if (!iptal) { if (!kaynak) dilKur(v.kurum.dil); setDurum({ ...v, okundu: Date.now() }); setHata(''); } },
      (x) => { if (!iptal) { setHata(x.message); if (x.kod === 401) setDurum(null); } },
    );
    yukle();
    const a = setInterval(yukle, 60000);
    const b = setInterval(() => setSimdi(new Date()), 1000);
    return () => { iptal = true; clearInterval(a); clearInterval(b); };
  }, [anahtar]);

  if (!durum) return <div className="duvar"><p className="duvar-uyari">{hata ? t(hata) : t('Yükleniyor…')}</p></div>;
  modelKur(durum);
  const { kurum } = model();
  const bugun = tarih(BUGUN);
  let saat = '';
  try { saat = new Intl.DateTimeFormat('tr-TR', { hour: '2-digit', minute: '2-digit', timeZone: kurum.saatDilimi }).format(simdi); } catch { saat = simdi.toTimeString().slice(0, 5); }
  return (
    <div className="duvar">
      <header>
        <Marka />
        <p><b>{saat}</b><span>{bugun.gun} {bugun.ay}, {bugun.uzunGun}{tatil(BUGUN) ? ' · ' + tatil(BUGUN) : ''}</span></p>
        {kapat && <button type="button" className="hap yumusak" onClick={kapat}>{t('Tanıtıma dön')}</button>}
      </header>
      {hata && <p className="duvar-uyari" role="alert">{t('Bağlantı yok; son bilinen liste gösteriliyor.')}</p>}
      <div className="duvar-izgara">
        {model().ekipler.map((e) => <Kutucuk key={e.id} e={e} />)}
      </div>
      {kurum.destekTelefon && <footer>{kurum.destekMetni} {kurum.destekTelefon}</footer>}
    </div>
  );
}
