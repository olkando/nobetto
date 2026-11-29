// Kayıtların kaynağı: sunucu (api.php). Örnek verili karşılığı ornek.js'dedir; ikisi aynı işlemleri sunar.
import { dil } from './dil.js';

export async function api(is, govde) {
  const dilBasligi = { 'X-Nobetto-Dil': dil() };
  const y = await fetch('api.php?is=' + is, govde === undefined
    ? { headers: { Accept: 'application/json', ...dilBasligi } }
    : { method: 'POST', headers: { 'Content-Type': 'application/json', 'X-Nobetto': '1', ...dilBasligi }, body: JSON.stringify(govde) });
  let v = null;
  try { v = await y.json(); } catch { /* aşağıda ele alınır */ }
  if (!y.ok || !v?.tamam) {
    const h = new Error(v?.hata || 'Sunucuya ulaşılamadı');
    h.kod = y.status;
    throw h;
  }
  return v;
}

export function sunucuDeposu(ilk) {
  let ham = ilk;
  return {
    ornek: false,
    ham: () => ham,
    oku: (is, govde) => api(is, govde), // yalnız okuma: ekranı yeniden çekmez
    async yap(is, govde) {
      const v = await api(is, govde);
      ham = await api('durum');
      return v;
    },
    async tazele() { ham = await api('durum'); },
  };
}
