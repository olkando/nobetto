// Derleme.
//   node kur.mjs --demo <klasör>      -> demo sitesi (sunucu kodu yok, hiçbir şey kaydedilmez)
//   node kur.mjs --uygulama <klasör>  -> uygulamanın kendisi; api.php bu depodaki sunucu/ klasörüne bakar (geliştirme)
//   node kur.mjs --paket              -> kurulum paketi: paket/Nobetto-<sürüm>.zip
//   node kur.mjs                      -> yerel/site.json varsa demo sitesini oradaki hedefe yayımlar
import * as esbuild from 'esbuild';
import { execFileSync } from 'node:child_process';
import { createHash } from 'node:crypto';
import { copyFileSync, existsSync, mkdirSync, readFileSync, readdirSync, rmSync, writeFileSync } from 'node:fs';
import { dirname, join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';

const KOK = dirname(fileURLToPath(import.meta.url));
const SURUM = JSON.parse(readFileSync(join(KOK, 'package.json'), 'utf8')).version;
const [mod, hedefArg] = process.argv.slice(2);

// Demoyu yayınlayan siteye özel ayar (depoya girmez): hedef klasör ve istenirse ek betikler.
const AYAR_DOSYASI = join(KOK, 'yerel', 'site.json');
const SITE = existsSync(AYAR_DOSYASI) ? JSON.parse(readFileSync(AYAR_DOSYASI, 'utf8')) : {};

const damga = (s) => createHash('sha1').update(s).digest('hex').slice(0, 8);
const SIMGE = "data:image/svg+xml,%3Csvg xmlns='http://www.w3.org/2000/svg' viewBox='0 0 32 32'%3E%3Crect width='32' height='32' rx='11' fill='%230e0e10'/%3E%3Ccircle cx='16' cy='16' r='6' fill='none' stroke='%23fff' stroke-width='3'/%3E%3C/svg%3E";

async function derle(giris) {
  const y = await esbuild.build({
    entryPoints: [join(KOK, giris)], bundle: true, minify: true, format: 'iife', jsx: 'automatic', target: ['es2020', 'safari15'],
    define: { 'process.env.NODE_ENV': '"production"' }, legalComments: 'eof', write: false,
  });
  return y.outputFiles[0].text;
}

// Yöneticinin indireceği boş ekip taslakları (taslak/uret.cjs üretir).
function taslaklar(hedef) {
  for (const f of ['nobet-ekip-taslagi.xlsx', 'oncall-team-template.xlsx']) copyFileSync(join(KOK, 'taslak', f), join(hedef, f));
}

async function stilVeYazi(hedef) {
  mkdirSync(join(hedef, 'yazi'), { recursive: true });
  let css = readFileSync(join(KOK, 'src/stil.css'), 'utf8');
  for (const k of ['400', '500', '600']) {
    for (const [yer, dosya] of [['YAZI' + k + 'EK', `poppins-${k}-latin-ext.woff2`], ['YAZI' + k, `poppins-${k}-latin.woff2`]]) {
      css = css.replace(`url(${yer})`, `url(yazi/${dosya})`);
      copyFileSync(join(KOK, 'yazitipi', dosya), join(hedef, 'yazi', dosya));
    }
  }
  const stil = (await esbuild.transform(css, { loader: 'css', minify: true, target: ['safari15'] })).code;
  writeFileSync(join(hedef, 'uygulama.css'), stil);
  return stil;
}

function sayfa({ baslik, stil, kok = '', betikler, ek = '', dil = 'tr', robots = 'noindex,nofollow', simge = SIMGE }) {
  return `<!doctype html>
<html lang="${dil}">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width,initial-scale=1,viewport-fit=cover">
<meta name="robots" content="${robots}">
${ek}<title>${baslik}</title>
<link rel="icon" href="${simge}">
<link rel="preload" href="yazi/poppins-600-latin.woff2" as="font" type="font/woff2" crossorigin>
<link rel="stylesheet" href="uygulama.css?v=${damga(stil)}">
</head>
<body>
<div id="kok"${kok ? ' ' + kok : ''}></div>
<noscript>Bu sayfa için JavaScript açık olmalı. / This page needs JavaScript.</noscript>
${betikler.map((b) => `<script src="${b}" defer></script>`).join('\n')}
</body>
</html>
`;
}

// Demo sitesi varsayılan olarak kapalıdır (aramada görünmez; yerel/site.json "indeks" ile açılır); uygulamada bunu ayarlardan sunucu belirler.
const HTACCESS = 'Options -Indexes\nDirectoryIndex index.html\n<IfModule mod_headers.c>\nHeader set X-Robots-Tag "noindex, nofollow"\nHeader set Cache-Control "no-cache"\n</IfModule>\n';
const HTACCESS_UYGULAMA = 'Options -Indexes\nDirectoryIndex index.php\n<IfModule mod_headers.c>\n<FilesMatch "\\.(js|css|html)$">\nHeader set Cache-Control "no-cache"\n</FilesMatch>\n</IfModule>\n';

// sunucu: public klasöründen sunucu/ klasörüne giden yol (PHP ifadesi).
async function uygulama(hedef, sunucu) {
  const stil = await stilVeYazi(hedef);
  const betik = await derle('src/main.jsx');
  writeFileSync(join(hedef, 'uygulama.js'), betik);
  // Başlık, logo ve paylaşım bilgisi kurumun ayarlarından gelir: sayfayı index.php bu şablondan yazar.
  writeFileSync(join(hedef, 'sablon.html'), sayfa({
    baslik: '{{BASLIK}}', stil, dil: '{{DIL}}', robots: '{{ROBOTS}}', simge: '{{SIMGE}}',
    ek: '{{EK}}<link rel="manifest" href="api.php?is=manifest">\n<link rel="apple-touch-icon" href="{{DOKUNMA}}">\n<meta name="apple-mobile-web-app-title" content="{{AD}}">\n',
    betikler: [`uygulama.js?v=${damga(betik)}`],
  }));
  taslaklar(hedef);
  for (const n of [192, 512]) copyFileSync(join(KOK, 'simge', `simge-${n}.png`), join(hedef, `simge-${n}.png`));
  writeFileSync(join(hedef, '.htaccess'), HTACCESS_UYGULAMA);
  // Sunucu kodu site kökünün dışında durur; kökte yalnız ona giden satırlar var.
  writeFileSync(join(hedef, 'api.php'), `<?php require ${sunucu} . '/api.php';\n`);
  writeFileSync(join(hedef, 'index.php'), `<?php require ${sunucu} . '/sayfa.php';\nsayfa_goster(__DIR__ . '/sablon.html');\n`);
  return betik;
}

// Demo: sunucu kodu YOKTUR. İçerik güvenlik kuralı, sayfanın veri gönderebileceği adresi kapatır.
async function demo(hedef) {
  const stil = await stilVeYazi(hedef);
  const betik = await derle('src/demo.jsx');
  writeFileSync(join(hedef, 'demo.js'), betik);
  taslaklar(hedef);
  const kokenler = (SITE.kokenler || []).join(' ');
  const ekler = (SITE.betikler || []).map((b) => {
    if (/^https:/.test(b)) return b;
    const icerik = readFileSync(join(KOK, 'yerel', b), 'utf8');
    writeFileSync(join(hedef, b), icerik);
    return `${b}?v=${damga(icerik)}`;
  });
  const csp = `default-src 'none'; script-src 'self' ${kokenler}; style-src 'self' 'unsafe-inline'; img-src 'self' data: ${kokenler}; font-src 'self'; connect-src ${kokenler || "'none'"}; form-action 'none'; base-uri 'none'`;
  writeFileSync(join(hedef, 'index.html'), sayfa({
    baslik: 'Nobetto demo · Kim nöbette?', stil, kok: SITE.kokOznitelik,
    ek: `<meta http-equiv="Content-Security-Policy" content="${csp.replace(/ +;/g, ';')}">\n${SITE.bas ? SITE.bas.join('\n') + '\n' : ''}`,
    robots: SITE.indeks ? 'index,follow' : undefined,
    betikler: [...ekler, `demo.js?v=${damga(betik)}`],
  }));
  writeFileSync(join(hedef, '.htaccess'), SITE.indeks ? HTACCESS.replace(/Header set X-Robots-Tag[^\n]*\n/, '') : HTACCESS);
  console.log('demo:', hedef, Math.round(betik.length / 1024) + ' KB');
}

async function paket() {
  const ad = 'Nobetto-' + SURUM;
  const kok = join(KOK, 'paket', ad);
  rmSync(kok, { recursive: true, force: true }); // yalnız bu betiğin ürettiği klasör
  const acik = join(kok, 'public');
  mkdirSync(acik, { recursive: true });
  const betik = await uygulama(acik, "__DIR__ . '/../sunucu'");
  if (/olkando|ornek\.com/.test(betik)) throw new Error('Pakete demoya ya da bir siteye özel bir şey sızmış');
  mkdirSync(join(kok, 'sunucu'));
  mkdirSync(join(kok, 'veri'));
  for (const f of readdirSync(join(KOK, 'sunucu'))) copyFileSync(join(KOK, 'sunucu', f), join(kok, 'sunucu', f));
  for (const f of readdirSync(join(KOK, 'paket-dosyalari'))) copyFileSync(join(KOK, 'paket-dosyalari', f), join(f === 'web.config' ? acik : kok, f));
  writeFileSync(join(kok, 'veri/BENI-SILMEYIN.txt'), 'Veritabanı burada oluşur. Güncellemede bu klasöre dokunmayın.\n');
  writeFileSync(join(kok, 'SURUM.txt'), `Nobetto ${SURUM} (${new Date().toISOString().slice(0, 10)})\n`);
  copyFileSync(join(KOK, 'LICENSE'), join(kok, 'LICENSE'));
  copyFileSync(join(KOK, 'THIRD-PARTY-NOTICES.txt'), join(kok, 'THIRD-PARTY-NOTICES.txt'));

  execFileSync('python3', ['-I', '-c', `
import os, sys, zipfile
kok, ad = sys.argv[1], sys.argv[2]
with zipfile.ZipFile(os.path.join(kok, ad + '.zip'), 'w', zipfile.ZIP_DEFLATED) as z:
    for yol, klasorler, dosyalar in os.walk(os.path.join(kok, ad)):
        klasorler.sort()
        for d in sorted(dosyalar):
            tam = os.path.join(yol, d)
            z.write(tam, os.path.relpath(tam, kok))
`, join(KOK, 'paket'), ad], { env: { ...process.env, LANG: 'C.UTF-8' } });
  rmSync(kok, { recursive: true, force: true });
  console.log('paket:', join(KOK, 'paket', ad + '.zip'));
}

// Dağıtılan üçüncü taraf bileşenlerin lisans metinleri.
function bildirimler() {
  const liste = [
    ['React', 'node_modules/react/LICENSE'], ['Motion', 'node_modules/motion/LICENSE.md'], ['Framer Motion', 'node_modules/framer-motion/LICENSE.md'],
    ['Base UI', 'node_modules/@base-ui/react/LICENSE'], ['Lucide', 'node_modules/lucide-react/LICENSE'],
    ['DiceBear', 'node_modules/@dicebear/core/LICENSE'], ['DiceBear Notionists (drawings: Zoish, CC0 1.0)', 'node_modules/@dicebear/notionists/LICENSE'],
    ['Poppins font', 'yazitipi/OFL.txt'],
  ];
  writeFileSync(join(KOK, 'THIRD-PARTY-NOTICES.txt'), liste.map(([a, y]) => `===== ${a} =====\n\n${readFileSync(join(KOK, y), 'utf8').trim()}\n`).join('\n'));
}

bildirimler();
if (mod === '--paket') await paket();
else if (mod === '--uygulama' && hedefArg) {
  mkdirSync(resolve(hedefArg), { recursive: true });
  await uygulama(resolve(hedefArg), JSON.stringify(join(KOK, 'sunucu')));
  console.log('uygulama:', resolve(hedefArg));
} else if (mod === '--demo' && hedefArg) await demo(resolve(hedefArg));
else if (!mod && SITE.hedef) await demo(resolve(KOK, 'yerel', SITE.hedef));
else {
  console.error('Kullanım: node kur.mjs --demo <klasör> | --uygulama <klasör> | --paket');
  process.exit(1);
}
