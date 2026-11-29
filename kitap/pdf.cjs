// kitap.html -> paket-dosyalari/KURULUM-KITABI.pdf
//   node pdf.cjs [tarayıcı başlatan yardımcı.js]   (yardımcı yoksa puppeteer)
const fs = require('fs');
const path = require('path');
const o = process.argv[2] ? require(path.resolve(process.argv[2])) : { baslat: () => require('puppeteer').launch() };
const surum = require('../package.json').version;
const tarih = new Date().toLocaleDateString('tr-TR', { day: 'numeric', month: 'long', year: 'numeric' });

(async () => {
  const gecici = path.join(__dirname, '.kitap.gecici.html');
  fs.writeFileSync(gecici, fs.readFileSync(path.join(__dirname, 'kitap.html'), 'utf8').replace(/\{\{SURUM\}\}/g, surum).replace(/\{\{TARIH\}\}/g, tarih));
  const b = await o.baslat();
  const s = await b.newPage();
  await s.setViewport({ width: 794, height: 1123 });
  await s.goto('file://' + gecici, { waitUntil: 'networkidle0' });
  await s.evaluate(() => document.fonts.ready);
  const sorun = await s.evaluate(() => ({
    kirikResim: [...document.images].filter((i) => !i.naturalWidth).map((i) => i.getAttribute('src')),
    tasan: [...document.querySelectorAll('pre, table, figure')].filter((e) => e.scrollWidth > e.clientWidth + 1).length,
    font: document.fonts.check('600 16px Poppins'),
  }));
  const hedef = path.join(__dirname, '..', 'paket-dosyalari', 'KURULUM-KITABI.pdf');
  await s.pdf({
    path: hedef, format: 'A4', printBackground: true, margin: { top: '17mm', bottom: '18mm', left: '17mm', right: '17mm' },
    displayHeaderFooter: true, headerTemplate: '<span></span>',
    footerTemplate: '<div style="width:100%;font:8px sans-serif;color:#888;text-align:center">Nobetto Linux Kurulum Kitabı · <span class="pageNumber"></span> / <span class="totalPages"></span></div>',
  });
  await b.close();
  fs.unlinkSync(gecici);
  console.log(JSON.stringify(sorun), 'boyut', Math.round(fs.statSync(hedef).size / 1024) + ' KB');
})().catch((e) => { console.error(e); process.exit(1); });
