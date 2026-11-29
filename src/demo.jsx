// Demo: sistemi anlatır ve üç rolle gezdirir.
// Sunucuya HİÇBİR ŞEY yazılmaz: veri tarayıcının belleğinde durur, sayfa yenilenince sıfırlanır.
import { createRoot } from 'react-dom/client';
import { useCallback, useEffect, useRef, useState } from 'react';
import { MotionConfig, motion } from 'motion/react';
import { ArrowRight, ChevronLeft, ChevronRight, MonitorPlay, Moon, Sun } from 'lucide-react';
import { ornekDeposu } from './ornek.js';
import { modelKur } from './motor.js';
import { dil, dilKur, t } from './dil.js';
import { OTUR, YUZEY, yuzResmi } from './ortak.jsx';
import { Marka } from './pano.jsx';
import { Uygulama } from './uygulama.jsx';
import { Duvar } from './duvar.jsx';

// Siteyi yayınlayan, gezilen rol ve adımı bu olayla izleyebilir (yalnız sabit adlar; ekrandaki ya da yazılan hiçbir şey yok).
const olay = (ad, ozellik) => window.dispatchEvent(new CustomEvent('demo-adimi', { detail: { ad, ozellik } }));

const roller = () => [
  {
    id: 'calisan', ad: t('Çalışan'), yuz: '34,23,05,03', renk: 'turkuaz',
    ozet: [t('Bugün kim nöbette, tek bakışta'), t('Sistem adıyla arayıp hemen ara'), t('Nöbetleri kendi takviminde gör'), t('Yalnız bakar; değişikliği lider yapar')],
  },
  {
    id: 'lider', ad: t('Ekip lideri'), yuz: '10,18,17,', renk: 'mercan',
    ozet: [t('Kendisine bağlı kişileri seç'), t('Günlük ya da haftalık sıra kur'), t('Yerine birini yaz, sıra bozulmasın'), t('Excel’den aktar, aylık dökümü al')],
  },
  {
    id: 'yonetici', ad: t('Yönetici'), yuz: '23,13,22,', renk: 'mor',
    ozet: [t('Ekipleri Excel taslağıyla tek seferde kur'), t('Logo, ad ve paylaşım görselini ayarla'), t('Microsoft 365 ile girişi aç'), t('E-posta ve Teams bildirimlerini kur'), t('Duvar ekranı ve API adresi üret')],
  },
];

const EKIPLER = [{ ekran: 'yonetim' }, { tik: '[data-r="sekme-ekipler"]' }];
const sekme = (ad) => [{ ekran: 'yonetim' }, { tik: `[data-r="sekme-${ad}"]` }];

// Her adım: açıklama + ekranı oraya götüren hareketler.
const adimlar = () => ({
  calisan: [
    { baslik: t('Bugün kim nöbette'), metin: t('Her ekibin kartında o günün nöbetçisi, numarası ve ara düğmesi var.'), yap: [{ ekran: 'pano' }, { vurgu: '[data-kart="1"]' }] },
    { baslik: t('Başka bir güne bakın'), metin: t('Üstteki günlerden birine basınca bütün kartlar o güne döner.'), yap: [{ ekran: 'pano' }, { tik: '.gun:nth-of-type(4)' }, { vurgu: '.gunler' }] },
    { baslik: t('Sistem adıyla arayın'), metin: t('Ekibi bilmenize gerek yok: “vpn” yazınca bakan kişi çıkar. Klavyede / tuşu aramayı açar.'), yap: [{ ekran: 'pano' }, { tik: '.ara-hap' }, { yaz: ['.palet input', 'vpn'] }] },
    { baslik: t('Kişi ayrıntısı'), metin: t('Yedek kişi, ekip notu, ulaşılamazsa aranacak kişi ve önümüzdeki günler tek pencerede.'), yap: [{ ekran: 'pano' }, { tik: '[data-kart="2"] .kart-ac' }] },
    { baslik: t('Nöbetleriniz takviminizde'), metin: t('Outlook ya da telefon takvimine abone olun. Panodaki bilgiyi değiştiremezsiniz; izin ya da numara değişikliğini liderinize söylersiniz.'), yap: [{ ekran: 'pano' }, { hesap: true }] },
  ],
  lider: [
    { baslik: t('Çakışmayı görün'), metin: t('“Dikkat isteyenler”, yok olarak işaretlenen günde nöbette görünen kişiyi kendiliğinden bulur.'), yap: [{ ekran: 'pano' }, { vurgu: '.eksikler' }] },
    { baslik: t('Yerine birini yazın'), metin: t('Sistem en uygun kişiyi önerir. Gün boyu ya da birkaç saat; sıra bozulmaz.'), yap: [{ ekran: 'pano' }, { tik: '[data-kart="2"] .kart-ac' }, { tik: '[data-r="yerine"]' }] },
    { baslik: t('Ekibiniz'), metin: t('Yalnız kendi ekibinizi yönetirsiniz: kişiler, vekil ve yokluklar burada.'), yap: [...EKIPLER, { vurgu: '[data-r="kisiler"]' }] },
    { baslik: t('Size bağlı kişileri ekleyin'), metin: t('Şirket dizininde yöneticisi siz olanlar listelenir; işaretleyip ekleyin.'), yap: [...EKIPLER, { tik: '[data-r="kisi-ekle"]' }] },
    { baslik: t('Nöbet sırasını kurun'), metin: t('Günlük, haftalık ya da iki haftalık; hafta sonuna ve yedeğe ayrı sıra. Alttaki ön izleme sonucu gösterir.'), yap: [...EKIPLER, { vurgu: '[data-r="sira"]' }] },
    { baslik: t('Excel’den aktarın'), metin: t('Eldeki listeyi bir kez yükleyin; onaylamadan hiçbir şey yazılmaz.'), yap: [...sekme('aktar'), { vurgu: '[data-r="aktar"]' }] },
    { baslik: t('Aylık döküm'), metin: t('Kim kaç gün, kaç hafta sonu ve tatil nöbet tuttu; Excel’e indirilir.'), yap: [...sekme('rapor'), { vurgu: '[data-r="rapor"]' }] },
  ],
  yonetici: [
    { baslik: t('Bütün ekipler'), metin: t('Yönetici her ekibi görür ve düzenler. Üstteki düğmelerden ekip değiştirin.'), yap: [...EKIPLER, { vurgu: '.ekip-sekmeleri' }] },
    { baslik: t('Kurumunuza göre'), metin: t('Ad, logo, dil, saat dilimi ve bağlantı paylaşılınca çıkan görsel buradan; dosya düzenlemek gerekmez.'), yap: [...sekme('kurum'), { vurgu: '[data-r="paylasim"]' }] },
    { baslik: t('Ekipleri taslakla kurun'), metin: t('Ekipler hazır Excel’i doldurur, siz hepsini birden yüklersiniz; liderlerin tek tek girmesi gerekmez.'), yap: [...sekme('aktar'), { tik: '[data-r="ornek-taslak"]' }, { vurgu: '[data-r="taslak"]' }] },
    { baslik: t('Liderler kim?'), metin: t('AD’deki OU’yu ya da grubu yazarsınız; oradakiler girince ekibi kendiliğinden açılır.'), yap: [...sekme('giris'), { vurgu: '[data-r="liderler"]' }] },
    { baslik: t('Microsoft 365 ile giriş'), metin: t('Herkes şirket hesabıyla girer; ayrı parola dağıtılmaz. Demoda Microsoft’a bağlanılmaz.'), yap: [...sekme('giris'), { vurgu: '[data-r="microsoft"]' }] },
    { baslik: t('E-posta ve Teams'), metin: t('Nöbet öncesi hatırlatma, değişiklik haberi ve Teams kanalına günlük liste.'), yap: [...sekme('bildirim'), { vurgu: '[data-r="eposta"]' }] },
    { baslik: t('Duvar ekranı ve API'), metin: t('Operasyon odasındaki ekran ve izleme sisteminiz için salt okunur adresler.'), yap: [...sekme('baglanti'), { vurgu: '[data-r="anahtar-pano"]' }] },
    { baslik: t('Kendi sunucunuzda'), metin: t('Sistem şirketinizin sunucusuna kurulur; veriler sizde kalır.'), yap: [{ ekran: 'pano' }] },
  ],
});

const bekle = (ms) => new Promise((r) => setTimeout(r, ms));

async function bul(secici) {
  for (let i = 0; i < 25; i++) {
    const el = document.querySelector(secici);
    if (el) return el;
    await bekle(80);
  }
  return null;
}

function Rehber({ rol, rolSec, adim, setAdim, kumanda, tanitim }) {
  const liste = adimlar()[rol];
  const a = liste[adim];
  const sira = useRef(0);

  const goster = useCallback(async (n) => {
    const benim = ++sira.current;
    const surerMi = () => benim === sira.current;
    document.querySelectorAll('.pencere .kapat').forEach((d) => d.click());
    kumanda.current?.kapat();
    await bekle(350);
    for (const h of adimlar()[rol][n].yap) {
      if (!surerMi()) return;
      if (h.ekran === 'pano') kumanda.current?.pano();
      if (h.ekran === 'yonetim') kumanda.current?.yonetim();
      if (h.hesap) kumanda.current?.hesap();
      if (h.tik) (await bul(h.tik))?.click();
      if (h.yaz) {
        const el = await bul(h.yaz[0]);
        if (el) {
          // React'in değişikliği görmesi için yerel ayarlayıcı + input olayı.
          Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, 'value').set.call(el, h.yaz[1]);
          el.dispatchEvent(new Event('input', { bubbles: true }));
        }
      }
      if (h.vurgu) {
        const el = await bul(h.vurgu);
        if (el) {
          el.classList.add('vurgu');
          el.scrollIntoView({ block: 'nearest', behavior: 'smooth' });
          setTimeout(() => el.classList.remove('vurgu'), 3600);
        }
      }
      await bekle(420);
    }
  }, [rol, kumanda]);

  useEffect(() => { goster(adim); olay('demo_adim', { rol, adim: String(adim + 1) }); }, [rol, adim, goster]);

  return (
    <motion.aside className="rehber" initial={{ opacity: 0, y: 30 }} animate={{ opacity: 1, y: 0 }} transition={YUZEY} aria-label={t('Demo rehberi')}>
      <div className="rehber-ust">
        <div className="rehber-roller" role="group" aria-label={t('Rol')}>
          {roller().map((r) => (
            <button key={r.id} type="button" aria-pressed={rol === r.id} onClick={() => rolSec(r.id)}>
              {rol === r.id && <motion.span layoutId="rehber-rol" className="rehber-secim" transition={OTUR} />}
              <span>{r.ad}</span>
            </button>
          ))}
        </div>
        <button type="button" className="rehber-tanitim" onClick={tanitim}>{t('Tanıtım')}</button>
      </div>
      <div className="rehber-adim">
        <button type="button" className="rehber-ok" aria-label={t('Önceki adım')} disabled={adim === 0} onClick={() => setAdim(adim - 1)}><ChevronLeft size={18} /></button>
        <button type="button" className="rehber-metin" onClick={() => goster(adim)} aria-live="polite">
          <b><i>{adim + 1}/{liste.length}</i>{a.baslik}</b>
          <span>{a.metin}</span>
        </button>
        <button type="button" className="rehber-ok koyu" aria-label={t('Sonraki adım')} disabled={adim === liste.length - 1} onClick={() => setAdim(adim + 1)}><ChevronRight size={18} /></button>
      </div>
    </motion.aside>
  );
}

function Tanitim({ gez, koyu, setKoyu, dilSec, duvar }) {
  return (
    <div className="tanitim">
      <header>
        <Marka kurum={{ ad: 'Nobetto' }} />
        <span className="satir-eylem">
          <span className="dil-sec" role="group" aria-label="Language / Dil">
            {[['tr', 'TR'], ['en', 'EN']].map(([k, ad]) => <button key={k} type="button" aria-pressed={dil() === k} onClick={() => dilSec(k)}>{ad}</button>)}
          </span>
          <button type="button" className="tema" onClick={() => setKoyu(!koyu)} aria-label={koyu ? t('Açık görünüm') : t('Koyu görünüm')}>{koyu ? <Sun size={18} /> : <Moon size={18} />}</button>
        </span>
      </header>
      <motion.section className="giris-bolumu" initial={{ opacity: 0, y: 14 }} animate={{ opacity: 1, y: 0 }} transition={YUZEY}>
        <h1>{t('Kim nöbette? Tek bakışta.')}</h1>
        <p>{t('Dosyadan dosyaya dolaşan nöbet listesi yerine tek ekran: her ekibin o günkü nöbetçisi, numarası ve yedeği.')}</p>
        <p className="demo-notu">{t('Bu bir demo. Bütün veriler uydurmadır; yaptığınız hiçbir şey kaydedilmez, sayfayı yenileyince başa döner.')}</p>
      </motion.section>
      <h2>{t('Hangi gözle gezmek istersiniz?')}</h2>
      <div className="rol-kartlari">
        {roller().map((r, n) => (
          <motion.article key={r.id} className={'rol-karti renk-' + r.renk} initial={{ opacity: 0, y: 18 }} animate={{ opacity: 1, y: 0 }} transition={{ ...YUZEY, delay: 0.08 + n * 0.07 }}>
            <div className="rol-sahne"><img src={yuzResmi(r.yuz)} alt="" /></div>
            <h3>{r.ad}</h3>
            <ul>{r.ozet.map((x) => <li key={x}>{x}</li>)}</ul>
            <button type="button" className="hap koyu genis" data-rol={r.id} onClick={() => gez(r.id)}>{t('{rol} olarak gez', { rol: r.ad })}<ArrowRight size={17} /></button>
          </motion.article>
        ))}
      </div>
      <p className="duvar-davet"><button type="button" className="hap cizgili" data-r="duvar" onClick={duvar}><MonitorPlay size={17} />{t('Duvar ekranını gör')}</button></p>
      <h2>{t('Nasıl işler?')}</h2>
      <ol className="isleyis">
        <li><b>{t('Şirket hesabıyla giriş')}</b><span>{t('Microsoft 365 ya da yerel hesapla girilir. Yönetici, hangi OU ya da gruptakilerin lider olduğunu yazar.')}</span></li>
        <li><b>{t('Lider ekibini seçer')}</b><span>{t('Dizinde kendisine bağlı görünen kişiler listelenir; nöbete girecekleri işaretler.')}</span></li>
        <li><b>{t('Sıra bir kez kurulur')}</b><span>{t('Kişiler sıraya dizilir, devir sıklığı ve saati seçilir. Günler kendiliğinden dolar.')}</span></li>
        <li><b>{t('Değişiklik sırayı bozmaz')}</b><span>{t('İzin ya da ani durumda yerine biri yazılır; bitince sıra kaldığı yerden sürer.')}</span></li>
      </ol>
      <p className="tanitim-alt">{t('Sistem şirketinizin kendi sunucusuna kurulur; veriler sizde kalır. Açık kaynak, MIT lisansı.')}</p>
      <SiteBaglantilari />
    </div>
  );
}

// Demoyu yayınlayan site, #kok üzerinde rehber ve gizlilik adresi verebilir; vermezse bağlantı çıkmaz.
function SiteBaglantilari() {
  const d = document.getElementById('kok').dataset;
  const en = dil() === 'en';
  const liste = [[en ? d.rehberEn : d.rehber, t('Rehber')], [en ? d.gizlilikEn : d.gizlilik, t('Gizlilik')]].filter(([adres]) => adres);
  if (!liste.length) return null;
  return <p className="tanitim-alt site-bag">{liste.map(([adres, ad]) => <a key={ad} href={adres}>{ad}</a>)}</p>;
}

const ilkDil = () => (location.hash === '#en' ? 'en' : location.hash === '#tr' ? 'tr' : (navigator.language || 'en').toLowerCase().startsWith('tr') ? 'tr' : 'en');
dilKur(ilkDil());

function Demo() {
  const depo = useRef(null);
  depo.current = depo.current || ornekDeposu();
  const [secilenDil, setSecilenDil] = useState(dil());
  const [rol, setRol] = useState(null);
  const [duvarda, setDuvarda] = useState(false);
  const [adim, setAdim] = useState(0);
  const [koyu, setKoyu] = useState(() => matchMedia('(prefers-color-scheme: dark)').matches);
  const kumanda = useRef(null);

  useEffect(() => { document.documentElement.dataset.tema = koyu ? 'koyu' : 'acik'; }, [koyu]);
  useEffect(() => { document.body.classList.toggle('demoda', !!rol); }, [rol]);
  useEffect(() => { document.title = t('Nobetto demo · Kim nöbette?'); }, [secilenDil]);

  // Demoda gerçekten arama, e-posta ya da Teams açılmaz.
  useEffect(() => {
    const durdur = (ev) => {
      const a = ev.target.closest?.('a[href^="tel:"], a[href^="mailto:"], a[href*="teams.microsoft.com"]');
      if (!a) return;
      ev.preventDefault();
      const n = document.createElement('div');
      n.className = 'bildirim demo-bildirim';
      n.textContent = t('Demo: arama ve ileti açılmaz');
      document.body.appendChild(n);
      setTimeout(() => n.remove(), 2400);
    };
    document.addEventListener('click', durdur, true);
    return () => document.removeEventListener('click', durdur, true);
  }, []);

  // Dil değişince örnek veri o dilde yeniden kurulur.
  const dilSec = useCallback((k) => { dilKur(k); depo.current = ornekDeposu(); setSecilenDil(k); }, []);
  const rolSec = useCallback((id) => {
    depo.current.rolSec(id);
    modelKur(depo.current.ham());
    setAdim(0);
    setRol(id);
    scrollTo(0, 0);
    olay('demo_rol', { rol: id });
  }, []);
  const tanitim = useCallback(() => { setRol(null); setDuvarda(false); scrollTo(0, 0); }, []);
  const duvarKaynagi = useCallback(() => depo.current.duvar(), []);

  return (
    <MotionConfig reducedMotion="user">
      {duvarda ? (
        <Duvar kaynak={duvarKaynagi} kapat={tanitim} />
      ) : !rol ? (
        <Tanitim key={secilenDil} gez={rolSec} koyu={koyu} setKoyu={setKoyu} dilSec={dilSec} duvar={() => { modelKur(depo.current.ham()); setDuvarda(true); scrollTo(0, 0); }} />
      ) : (
        <>
          <Uygulama key={rol} depo={depo.current} koyu={koyu} setKoyu={setKoyu} cik={tanitim} kumanda={kumanda} />
          <Rehber key={'rehber-' + rol} rol={rol} rolSec={rolSec} adim={adim} setAdim={setAdim} kumanda={kumanda} tanitim={tanitim} />
        </>
      )}
    </MotionConfig>
  );
}

createRoot(document.getElementById('kok')).render(<Demo />);
