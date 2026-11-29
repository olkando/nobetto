// Kurulum kitabının ekran görüntülerini alır. Puppeteer yardımcısı dışarıdan verilir:
//   node ekranlar.cjs [tarayıcı başlatan yardımcı.js | -] [boş deneme sunucusunun adresi] [kurulum kodu]   (yardımcı yoksa puppeteer)
// Dolu ekranlar demodan (DEMO_ADRESI), ilk açılış ekranları deneme sunucusundan alınır. Başka adrese istek engellenir.
const path = require('path');
const o = process.argv[2] && process.argv[2] !== '-' ? require(path.resolve(process.argv[2])) : { baslat: () => require('puppeteer').launch() };
const C = path.join(__dirname, 'resim');
const DEMO = process.env.DEMO_ADRESI || 'https://oncall.olkando.com/';
const bekle = (ms) => new Promise((r) => setTimeout(r, ms));

(async () => {
  require('fs').mkdirSync(C, { recursive: true });
  const b = await o.baslat();
  const yeni = async (w, h) => {
    const s = await (await b.createBrowserContext()).newPage();
    await s.setViewport({ width: w, height: h, deviceScaleFactor: 2 });
    await s.setRequestInterception(true);
    s.on('request', (r) => (r.url().startsWith(DEMO) || (process.argv[3] && r.url().startsWith(process.argv[3])) || r.url().startsWith('data:') ? r.continue() : r.abort()));
    return s;
  };
  const cek = (hedef, ad) => hedef.screenshot({ path: path.join(C, ad + '.jpg'), type: 'jpeg', quality: 86 });
  const tikla = (s, kapsam, yazi) => s.evaluate((k, y) => { const d = [...document.querySelectorAll(k + ' button, ' + k + ' a')].find((e) => e.innerText.trim().startsWith(y)); if (d) d.click(); return !!d; }, kapsam, yazi);

  // İlk açılış: boş deneme sunucusu
  const sunucu = process.argv[3];
  if (sunucu) {
    const s = await yeni(1000, 900);
    await s.goto(sunucu, { waitUntil: 'networkidle0' }); await bekle(1200);
    for (const [ad, v] of [['kurulumKodu', process.argv[4]], ['kurumAdi', 'Şirket Nöbet'], ['ad', 'Deniz Yılmaz'], ['eposta', 'deniz.yilmaz@sirket.com']]) await s.type('[name="' + ad + '"]', v);
    for (const ad of ['parola', 'tekrar']) await s.type('[name="' + ad + '"]', 'deneme-parolasi-1');
    await s.evaluate(() => { document.activeElement.blur(); const k = document.querySelector('[name=kurulumKodu]'); k.type = 'password'; });
    await cek(await s.$('.giris-kutu'), 'ilk-yonetici');
  }

  // Dolu ekranlar: demo
  const demo = async (rol, adim, w = 1100, h = 760) => {
    const s = await yeni(w, h);
    await s.goto(DEMO + '#tr', { waitUntil: 'networkidle0' }); await bekle(900);
    await s.evaluate((i) => document.querySelectorAll('.rol-karti button')[i].click(), rol);
    for (let a = 0; a < adim; a++) { await bekle(1900); await s.evaluate(() => document.querySelector('.rehber-ok.koyu').click()); }
    await bekle(2600);
    // Kitapta demo rehberi görünmesin.
    await s.addStyleTag({ content: '.rehber{display:none!important}.vurgu{animation:none!important;box-shadow:var(--golge)!important}body.demoda{padding-bottom:0!important;--rehber:0px!important}.dipnot,.demo-bildirim{display:none!important}' });
    await s.evaluate(() => scrollTo(0, 0)); await bekle(700);
    return s;
  };
  let s = await demo(0, 0); await cek(s, 'pano'); await s.close();
  s = await demo(2, 1); await cek(await s.$('[data-r="paylasim"]'), 'kurum'); await s.close();
  s = await demo(2, 3); // 2. adım ekip taslağı, 3. adım liderler
  await cek(await s.$('[data-r="liderler"]'), 'liderler-kim');
  await cek(await s.$('[data-r="microsoft"]'), 'microsoft');
  await s.close();
  s = await demo(1, 3); await cek(await s.$('.pencere'), 'kisi-ekle'); await s.close();
  s = await demo(1, 4); await cek(await s.$('[data-r="sira"]'), 'nobet-sirasi'); await s.close();
  s = await demo(1, 1); await cek(await s.$('.pencere'), 'yerine-yaz'); await s.close();
  await b.close();
  console.log(require('fs').readdirSync(C).join(' '));
})().catch((e) => { console.error(e); process.exit(1); });
