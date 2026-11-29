// Giriş yapılmış ekranın tamamı. Gerçek sistem ve demo aynı bileşeni kullanır; fark yalnız depodadır.
import { useCallback, useEffect, useImperativeHandle, useRef, useState } from 'react';
import { Menu } from '@base-ui/react/menu';
import { AnimatePresence, LayoutGroup, motion } from 'motion/react';
import { FileUp, LogOut, Moon, Plus, Settings2, Sun, UserRound } from 'lucide-react';
import { BUGUN, ekip, gunBasligi, kisi, model, modelKur, sonSira, tarih, tatil } from './motor.js';
import { OTUR, Uyg, YUZEY, Yuz } from './ortak.jsx';
import { Arama, Devir, GunSecici, Izgara, Marka } from './pano.jsx';
import { Pencere } from './pencere.jsx';
import { Hesabim } from './hesap.jsx';
import { Yonetim } from './yonetim.jsx';
import { dil, dilKur, t } from './dil.js';

export function Uygulama({ depo, koyu, setKoyu, cik, kumanda }) {
  const [, setSurum] = useState(0);
  modelKur(depo.ham());
  dilKur(depo.ham().ben.dil || depo.ham().kurum?.dil || dil());
  const [gun, setGun] = useState(BUGUN);
  const [acik, setAcik] = useState(null);
  const [aramaAcik, setAramaAcik] = useState(false);
  const [ekran, setEkran] = useState('pano');
  const [yeniEkip, setYeniEkip] = useState(false);
  const [ilkSekme, setIlkSekme] = useState('ekipler');
  const [hesap, setHesap] = useState(false);
  const [mesaj, setMesaj] = useState('');
  const sure = useRef(0);
  const bildir = useCallback((m) => {
    setMesaj(m);
    clearTimeout(sure.current);
    sure.current = setTimeout(() => setMesaj(''), 3200);
  }, []);
  const ciz = useCallback(() => setSurum((n) => n + 1), []);
  const yap = useCallback(async (is, govde) => {
    try {
      const v = await depo.yap(is, govde);
      ciz();
      return v;
    } catch (x) {
      if (x.kod === 401 && is !== 'parola_degistir') location.reload();
      throw x;
    }
  }, [depo, ciz]);

  // Demo rehberi ekranı buradan yönlendirir.
  useImperativeHandle(kumanda, () => ({
    kapat() { setAcik(null); setAramaAcik(false); setHesap(false); },
    pano() { setEkran('pano'); setGun(BUGUN); scrollTo(0, 0); },
    yonetim() { setYeniEkip(false); setEkran('yonetim'); scrollTo(0, 0); },
    hesap() { setHesap(true); },
  }), []);

  // Pano açık kalırsa güncel kalsın.
  useEffect(() => {
    if (depo.ornek) return undefined;
    const tazele = () => { if (!document.hidden) depo.tazele().then(ciz, (x) => x.kod === 401 && location.reload()); };
    const sayac = setInterval(tazele, 120000);
    document.addEventListener('visibilitychange', tazele);
    return () => { clearInterval(sayac); document.removeEventListener('visibilitychange', tazele); };
  }, [depo, ciz]);

  useEffect(() => {
    const tus = (ev) => {
      const yaziyor = /^(INPUT|TEXTAREA|SELECT)$/.test(document.activeElement?.tagName);
      if ((ev.key === '/' && !yaziyor) || ((ev.ctrlKey || ev.metaKey) && ev.key.toLowerCase() === 'k')) {
        ev.preventDefault();
        setAcik(null);
        setAramaAcik(true);
      }
    };
    addEventListener('keydown', tus);
    return () => removeEventListener('keydown', tus);
  }, []);

  // Pencere, tıklanan kartın olduğu yerden büyür ve oraya döner.
  const ac = useCallback((id, kart, acilacakGun) => {
    const el = kart || document.querySelector(`[data-kart="${id}"]`);
    let stil;
    if (el) {
      const r = el.getBoundingClientRect();
      const en = Math.min(760, innerWidth - 32);
      stil = {
        '--dx': Math.round(r.left + r.width / 2 - innerWidth / 2) + 'px',
        '--dy': Math.round(Math.max(-innerHeight / 2, Math.min(innerHeight / 2, r.top + r.height / 2 - innerHeight / 2))) + 'px',
        '--olcek': Math.min(0.9, r.width / en).toFixed(3),
      };
    }
    setAcik({ id, gun: acilacakGun ?? gun, stil });
  }, [gun]);

  const ben = model().ben;
  const benKisi = kisi(ben.id);
  const yonetir = ben.yonetici || ben.yonettigi.length > 0;
  const g = tarih(gun);
  const kurum = model().kurum;
  // Yeni lider: ekibi var ama henüz kimse ve sıra yok.
  const kurulacak = !ben.yonetici ? ben.yonettigi.map(ekip).find((e) => e && !sonSira(e) && e.uyeler.length < 2) : null;

  return (
    <Uyg.Provider value={{ yap, oku: depo.oku, bildir, ornek: depo.ornek }}>
      <LayoutGroup>
        <header className="bas">
          <button type="button" className="marka-dugme" onClick={() => setEkran('pano')} aria-label={t('Pano')}><Marka /></button>
          <Arama acik={aramaAcik} kur={setAramaAcik} gun={gun} ac={ac} />
          <div className="bas-sag">
            <button type="button" className="tema" onClick={() => setKoyu(!koyu)} aria-label={koyu ? t('Açık görünüm') : t('Koyu görünüm')}>
              {koyu ? <Sun size={18} /> : <Moon size={18} />}
            </button>
            <Menu.Root>
              <Menu.Trigger className="tema ben-dugme" aria-label={t('Menü')}>
                {benKisi ? <span className="kucuk-yuz"><Yuz kisi={benKisi} /></span> : <UserRound size={18} />}
              </Menu.Trigger>
              <Menu.Portal>
                <Menu.Positioner className="menu-yeri" sideOffset={8} align="end">
                  <Menu.Popup className="menu">
                    <p><b>{benKisi?.ad}</b><small>{depo.ornek ? t(depo.ham().rolAdi) : benKisi?.eposta}</small></p>
                    {yonetir && <Menu.Item className="menu-oge" onClick={() => { setYeniEkip(false); setEkran('yonetim'); }}><Settings2 size={16} />{t('Yönetim')}</Menu.Item>}
                    <Menu.Item className="menu-oge" onClick={() => setHesap(true)}><UserRound size={16} />{yonetir ? t('Hesabım ve yokluklarım') : t('Hesabım')}</Menu.Item>
                    <Menu.Item className="menu-oge" onClick={cik}><LogOut size={16} />{depo.ornek ? t('Tanıtıma dön') : t('Çıkış')}</Menu.Item>
                  </Menu.Popup>
                </Menu.Positioner>
              </Menu.Portal>
            </Menu.Root>
          </div>
        </header>

        {ekran === 'yonetim' && yonetir ? (
          <Yonetim kapat={() => { setIlkSekme('ekipler'); setEkran('pano'); }} yeniAc={yeniEkip} ilkSekme={ilkSekme} />
        ) : (
          <main>
            <div className="baslik">
              <div>
                <h1>
                  <AnimatePresence initial={false} mode="popLayout">
                    <motion.span key={gun} initial={{ opacity: 0, y: 14, filter: 'blur(6px)' }} animate={{ opacity: 1, y: 0, filter: 'blur(0px)' }} exit={{ opacity: 0, y: -14, filter: 'blur(6px)' }} transition={OTUR}>
                      {t('{gun} nöbette', { gun: gunBasligi(gun) })}
                    </motion.span>
                  </AnimatePresence>
                </h1>
                <p>
                  <span>{g.gun} {g.ay}, {g.uzunGun}{tatil(gun) && <em className="tatil-adi">{tatil(gun)}</em>}</span>
                  {gun === BUGUN && <Devir />}
                </p>
              </div>
              <GunSecici gun={gun} sec={setGun} />
            </div>
            {kurulacak && (
              <div className="karsilama">
                <span><b>{t('{ad} ekibiniz hazır.', { ad: kurulacak.ad })}</b> {t('Size bağlı kişileri seçip nöbet sırasını kurun.')}</span>
                <button type="button" className="hap koyu" onClick={() => { setYeniEkip(false); setEkran('yonetim'); }}><Plus size={17} />{t('Ekibi kur')}</button>
              </div>
            )}
            {model().ekipler.length ? (
              <Izgara gun={gun} gunSec={setGun} ac={ac} />
            ) : (
              <div className="bos-pano">
                <h2>{t('Henüz ekip yok')}</h2>
                {ben.yonetici ? (
                  <>
                    <button type="button" className="hap koyu" onClick={() => { setYeniEkip(true); setEkran('yonetim'); }}><Plus size={17} />{t('İlk ekibi aç')}</button>
                    <button type="button" className="hap yumusak" onClick={() => { setIlkSekme('aktar'); setYeniEkip(false); setEkran('yonetim'); }}><FileUp size={16} />{t('Excel taslağıyla kur')}</button>
                  </>
                ) : (
                  <p className="aciklama">{t('Yönetici ekipleri açtığında burada görünecek.')}</p>
                )}
              </div>
            )}
            {(kurum.destekMetni || kurum.destekTelefon) && (
              <p className="destek">{kurum.destekMetni}{kurum.destekTelefon && <a href={'tel:' + kurum.destekTelefon.replace(/[^\d+]/g, '')}>{kurum.destekTelefon}</a>}</p>
            )}
            {depo.ornek && <p className="dipnot">{t('Demo: kişiler ve numaralar uydurmadır, hiçbir şey kaydedilmez.')} <button type="button" onClick={cik}>{t('Tanıtıma dön')}</button></p>}
          </main>
        )}
        <Pencere acik={acik} kapat={() => setAcik(null)} />
        <Hesabim acik={hesap} kapat={() => setHesap(false)} />
      </LayoutGroup>
      <div className="bildirim-yeri" role="status" aria-live="polite">
        <AnimatePresence>
          {mesaj && (
            <motion.div key={mesaj} className="bildirim" initial={{ opacity: 0, y: 20, scale: 0.95 }} animate={{ opacity: 1, y: 0, scale: 1 }} exit={{ opacity: 0, y: 10 }} transition={YUZEY}>
              {mesaj}
            </motion.div>
          )}
        </AnimatePresence>
      </div>
    </Uyg.Provider>
  );
}
