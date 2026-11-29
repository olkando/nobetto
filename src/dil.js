// Arayüz dili. Anahtar Türkçe metnin kendisidir; İngilizcesi dil-en.js'de. Sözlükte yoksa Türkçesi görünür.
import { EN } from './dil-en.js';

let secili = 'tr';

export const dil = () => secili;

export function dilKur(kod) {
  secili = kod === 'en' ? 'en' : 'tr';
  if (typeof document !== 'undefined') document.documentElement.lang = secili;
}

/** t('{n} kişi eklendi', { n: 3 }) */
export function t(metin, degerler) {
  let s = secili === 'en' ? (EN[metin] ?? metin) : metin;
  if (degerler) for (const [a, d] of Object.entries(degerler)) s = s.split('{' + a + '}').join(d);
  return s;
}
