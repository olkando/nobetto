// Tarayıcı hesabı (src/motor.js) ile sunucu hesabını (sunucu/motor.php) rastgele verilerle karşılaştırır.
//   node test/karsilastir.mjs   (PHP=/yol/php ile PHP seçilir)
import * as esbuild from 'esbuild';
import { execFileSync } from 'node:child_process';
import { mkdtempSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { dirname, join } from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';

const KOK = dirname(dirname(fileURLToPath(import.meta.url)));
const gecici = mkdtempSync(join(tmpdir(), 'motor-'));
await esbuild.build({ entryPoints: [join(KOK, 'src/motor.js')], bundle: true, format: 'esm', outfile: join(gecici, 'motor.mjs') });
const M = await import(pathToFileURL(join(gecici, 'motor.mjs')).href);

let tohum = Number(process.env.TOHUM || 7);
const r = (n) => { tohum = (tohum * 48271) % 2147483647; return tohum % n; };
const gun = (n) => new Date(Date.UTC(2026, 0, 1) + n * 864e5).toISOString().slice(0, 10);
const karistir = (a) => a.map((v) => [r(1000), v]).sort((x, y) => x[0] - y[0]).map((x) => x[1]);
const iki = (n) => String(n).padStart(2, '0');

const durumlar = [];
const jsSonuc = [];
for (let d = 0; d < 300; d++) {
  const kisiler = Array.from({ length: 8 }, (_, i) => i + 1);
  const ekipler = [1, 2];
  const bugun = 100 + r(200);
  const simdi = { tarih: gun(bugun), saat: iki(r(24)) + ':' + iki(r(60)) };
  const secim = () => karistir(kisiler).slice(0, 1 + r(4));
  const siralar = Array.from({ length: 1 + r(4) }, (_, i) => ({
    id: i + 1, ekip: ekipler[r(2)], baslangic: gun(bugun - 40 + r(50)), saat: ['00:00', '09:00', '17:30'][r(3)],
    periyot: [1, 2, 7, 7, 14, 3][r(6)], kisiler: secim(), haftaSonu: r(3) === 0 ? secim() : null, yedek: r(3) === 0 ? secim() : null,
  }));
  const degisiklikler = Array.from({ length: r(5) }, (_, i) => {
    const b = bugun - 10 + r(30);
    return { id: i + 1, ekip: ekipler[r(2)], kisi: 1 + r(9), yerine: r(2) ? 1 + r(8) : null, baslangic: gun(b), bitis: gun(b + r(4)), basSaat: r(4) === 0 ? '14:00' : null, sonSaat: null };
  });
  const yokluklar = Array.from({ length: r(5) }, () => { const b = bugun - 10 + r(30); return { kisi: 1 + r(8), baslangic: gun(b), bitis: gun(b + r(5)) }; });
  const var_ = kisiler.filter(() => r(10) !== 0); // bazı kişiler kapalı
  const ekipUyeleri = { 1: var_.slice(0, 5), 2: var_.slice(3) };
  const tarihler = Array.from({ length: 40 }, (_, i) => gun(bugun - 8 + i));

  M.modelKur({
    kisiler: var_.map((id) => ({ id, ad: 'k' + id, telefon: '' })), ekipler: ekipler.map((id) => ({ id, ad: 'e' + id, sistemler: '', uyeler: ekipUyeleri[id].map((k) => ({ kisi: k })) })),
    siralar, degisiklikler, yokluklar, simdi,
  });
  const satir = [];
  for (const t of tarihler) {
    for (const e of ekipler) {
      const i = M.indeks(t), a = M.nobetci(M.ekip(e), i), y = a ? M.nobetci(M.ekip(e), i, 1) : null;
      satir.push([e, t, a?.id ?? null, y?.id ?? null, !!a?.degisti]);
    }
  }
  jsSonuc.push(satir);
  durumlar.push({ model: { siralar, degisiklikler, yokluklar, kisiler: var_, ekipUyeleri, simdi }, tarihler, ekipler });
}

const php = JSON.parse(execFileSync(process.env.PHP || 'php', [join(KOK, 'test/motor-calistir.php')], { input: JSON.stringify(durumlar), maxBuffer: 1 << 28 }));
rmSync(gecici, { recursive: true, force: true });
let fark = 0, adet = 0, dolu = 0, yedekli = 0;
jsSonuc.forEach((satir, d) => satir.forEach((js, n) => {
  adet++;
  if (js[2]) dolu++;
  if (js[3]) yedekli++;
  if (JSON.stringify(js) !== JSON.stringify(php[d][n])) {
    if (fark++ < 5) console.log('FARK durum', d, 'js', JSON.stringify(js), 'php', JSON.stringify(php[d][n]));
  }
}));
console.log(`karsilastirildi=${adet} dolu=${dolu} yedekli=${yedekli} fark=${fark}`);
process.exit(fark ? 1 : 0);
