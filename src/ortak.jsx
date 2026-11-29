import { createContext, useContext, useState } from 'react';
import { Dialog } from '@base-ui/react/dialog';
import { createAvatar } from '@dicebear/core';
import * as notionists from '@dicebear/notionists';
import { motion } from 'motion/react';
import { Check, Copy, X } from 'lucide-react';
import { t } from './dil.js';

// Hareket sabitleri.
export const YUZEY = { type: 'spring', duration: 0.5, bounce: 0.12 };
export const OTUR = { type: 'spring', duration: 0.35, bounce: 0 };

/** Uygulama geneli: yap(islem, govde) -> sunucuya yazar ve ekranı tazeler; oku() yalnız okur; bildir(metin). */
export const Uyg = createContext(null);
export const useUyg = () => useContext(Uyg);

// Yüzler tarayıcıda üretilir (Notionists, CC0). Dışarıya istek gitmez. Biçim: "saç,giysi,ağız,gözlük".
const uretilen = new Map();
export function yuzResmi(yuz) {
  if (!uretilen.has(yuz)) {
    const [sac, giysi, agiz, gozluk] = yuz.split(',');
    const v = (n) => ['variant' + n];
    uretilen.set(yuz, createAvatar(notionists, {
      seed: yuz, hair: v(sac), body: v(giysi), lips: v(agiz), eyes: v('01'),
      glasses: v(gozluk || '11'), glassesProbability: gozluk ? 100 : 0,
      beardProbability: 0, bodyIconProbability: 0, gestureProbability: 0,
    }).toDataUri());
  }
  return uretilen.get(yuz);
}

export const YUZ_SECENEKLERI = [
  '23,13,22,', '06,03,17,11', '46,21,23,', '13,16,22,', '10,18,17,', '34,23,05,03', '28,03,23,11', '25,05,03,',
  '47,12,22,', '27,20,17,', '39,16,05,', '55,14,22,', '41,16,22,', '21,18,23,', '02,13,03,', '05,05,22,',
  '36,12,17,', '38,23,23,', '08,01,23,', '16,21,22,03', '63,21,22,', '01,17,17,11', '62,13,17,', '60,16,22,',
];

const basHarfler = (ad) => ad.split(/\s+/).filter(Boolean).slice(0, 2).map((p) => p[0].toLocaleUpperCase('tr')).join('');

/** Yüz seçilmemişse baş harfler. */
export function Yuz({ kisi }) {
  return kisi.yuz
    ? <img className="yuz" src={yuzResmi(kisi.yuz)} alt="" draggable="false" />
    : <span className="harfler" aria-hidden="true">{basHarfler(kisi.ad)}</span>;
}

export function YuzSecici({ deger, sec }) {
  return (
    <div className="yuz-secici" role="group" aria-label={t('Yüz seç')}>
      {YUZ_SECENEKLERI.map((y, n) => (
        <button key={y} type="button" aria-pressed={deger === y} aria-label={t('Yüz') + ' ' + (n + 1)} onClick={() => sec(deger === y ? '' : y)}>
          <img src={yuzResmi(y)} alt="" />
          {deger === y && <span><Check size={12} strokeWidth={3} /></span>}
        </button>
      ))}
    </div>
  );
}

export const telBaglanti = (k) => 'tel:' + k.tel.replace(/[^\d+]/g, '');

/** Form pencereleri için ortak kutu. */
export function Kutu({ acik, kapat, baslik, children }) {
  return (
    <Dialog.Root open={acik} onOpenChange={(a) => !a && kapat()}>
      <Dialog.Portal>
        <Dialog.Backdrop className="perde" />
        <Dialog.Popup className="pencere dar">
          <Dialog.Close className="kapat" aria-label={t('Kapat')}><X size={18} /></Dialog.Close>
          <div className="pencere-ic form-ic">
            <Dialog.Title className="soru">{baslik}</Dialog.Title>
            {children}
          </div>
        </Dialog.Popup>
      </Dialog.Portal>
    </Dialog.Root>
  );
}

export function Alan({ ad, ...ozellik }) {
  return (
    <label className="alan">
      <small>{ad}</small>
      <input {...ozellik} />
    </label>
  );
}

export function Metin({ ad, ...ozellik }) {
  return (
    <label className="alan">
      <small>{ad}</small>
      <textarea rows={3} {...ozellik} />
    </label>
  );
}

export function Secim({ ad, secenekler, ...ozellik }) {
  return (
    <label className="alan">
      <small>{ad}</small>
      <select {...ozellik}>{secenekler.map(([d, y]) => <option key={d} value={d}>{y}</option>)}</select>
    </label>
  );
}

export function Onay({ etiket, ...ozellik }) {
  return <label className="onay"><input type="checkbox" {...ozellik} />{etiket}</label>;
}

/** Birbirini dışlayan seçenekler (kayan arka plan). */
export function Dilimler({ ad, deger, sec, secenekler, anahtar }) {
  return (
    <div className="dilimler" role="group" aria-label={ad}>
      {secenekler.map(([d, y]) => (
        <button key={d} type="button" aria-pressed={deger === d} onClick={() => sec(d)}>
          {deger === d && <motion.span layoutId={anahtar} className="hafta-secim" transition={OTUR} />}
          <span>{y}</span>
        </button>
      ))}
    </div>
  );
}

export function KopyalaDugmesi({ metin, etiket }) {
  const [tamam, setTamam] = useState(false);
  return (
    <button
      type="button"
      className="hap yumusak"
      onClick={async () => { try { await navigator.clipboard.writeText(metin); setTamam(true); setTimeout(() => setTamam(false), 2000); } catch { /* pano kapalı */ } }}
    >
      {tamam ? <><Check size={16} />{t('Kopyalandı')}</> : <><Copy size={16} />{etiket || t('Kopyala')}</>}
    </button>
  );
}

export const dosyaOku = (dosya) => new Promise((coz, red) => {
  const o = new FileReader();
  o.onload = () => coz(String(o.result).split(',')[1] || '');
  o.onerror = () => red(new Error(t('Dosya okunamadı')));
  o.readAsDataURL(dosya);
});

/** Form gönderimi: çalışırken düğme kilitlenir, hata formda görünür. */
export function useGonder(is) {
  const [bekliyor, setBekliyor] = useState(false);
  const [hata, setHata] = useState('');
  const gonder = async (ev) => {
    ev?.preventDefault();
    setBekliyor(true);
    setHata('');
    try { await is(); } catch (x) { setHata(t(x.message)); }
    setBekliyor(false);
  };
  return { bekliyor, hata, gonder };
}
