// Ana ekran: gün seçici, nöbet kartları, dikkat isteyenler, arama.
import { useEffect, useRef, useState } from 'react';
import { Dialog } from '@base-ui/react/dialog';
import { AnimatePresence, LayoutGroup, motion } from 'motion/react';
import { ArrowRightLeft, Clock, CornerDownLeft, Phone, Search, UserRoundPlus, X } from 'lucide-react';
import { BUGUN, ara, aralikYazisi, devir, ekip, indeks, kisi, lider, model, nobetci, saatli, tarih, tatil, uyarilar, yokMu, yonetebilir } from './motor.js';
import { t } from './dil.js';
import { OTUR, YUZEY, Yuz, telBaglanti, useUyg } from './ortak.jsx';

const belir = (gecikme = 0) => ({
  initial: { opacity: 0, y: 8, filter: 'blur(4px)' },
  animate: { opacity: 1, y: 0, filter: 'blur(0px)' },
  transition: { ...OTUR, delay: gecikme },
});

export function Marka({ kurum }) {
  const k = kurum || model().kurum;
  return (
    <span className="marka">
      {k?.logo ? <img className="logo" src={k.logo} alt="" /> : <span className="isaret" aria-hidden="true"><i /></span>}
      <b>{k?.ad || 'Nobetto'}</b>
    </span>
  );
}

export function GunSecici({ gun, sec }) {
  const kap = useRef(null);
  useEffect(() => {
    const el = kap.current?.querySelector('[aria-pressed="true"]');
    if (el) kap.current.scrollTo({ left: el.offsetLeft - kap.current.clientWidth / 2 + el.clientWidth / 2, behavior: 'smooth' });
  }, [gun]);
  const ekipler = model().ekipler;
  return (
    <div className="gunler" ref={kap} role="group" aria-label={t('Gün seç')}>
      {Array.from({ length: 7 }, (_, n) => BUGUN + n).map((i) => {
        const bilgi = tarih(i);
        const sorun = ekipler.some((e) => { const k = nobetci(e, i); return !k || yokMu(k.id, i); });
        const bayram = tatil(i);
        return (
          <button key={i} type="button" aria-pressed={gun === i} onClick={() => sec(i)} className={'gun' + (bayram ? ' tatil' : '')} title={bayram || undefined}>
            {gun === i && <motion.span layoutId="gun-secim" className="gun-secim" transition={YUZEY} />}
            <span className="gun-ad">{i === BUGUN ? t('Bugün') : bilgi.kisaGun}</span>
            <span className="gun-no">{bilgi.gun}</span>
            {sorun && <span className="gun-eksik" title={t('Dikkat isteyen ekip var')} />}
          </button>
        );
      })}
    </div>
  );
}

function Kart({ e, gun, ac, sira }) {
  const k = nobetci(e, gun);
  const l = k ? null : lider(e);
  const aranan = k || (l?.tel ? l : null);
  const s = saatli(e, gun);
  const yok = k && yokMu(k.id, gun);
  return (
    <motion.article data-kart={e.id} className={`kart renk-${e.renk}${k ? '' : ' bos'}`} {...belir(sira * 0.035)}>
      <span className="yuzey" />
      <div className="sahne">
        <span className="ekip-adi">{e.ad}</span>
        {yok ? (
          <span className="degisim uyari">{t('Bu gün yok')}</span>
        ) : s ? (
          <span className="degisim"><Clock size={13} />{s.bas}–{s.son} {s.ad.split(' ')[0]}</span>
        ) : (
          k?.degisti && <span className="degisim"><ArrowRightLeft size={13} />{t('Değişim')}</span>
        )}
        <AnimatePresence initial={false} mode="popLayout">
          <motion.div
            key={k ? k.id : 'bos'}
            className="sahne-ic"
            initial={{ opacity: 0, y: 36, scale: 0.92, filter: 'blur(6px)' }}
            animate={{ opacity: 1, y: 0, scale: 1, filter: 'blur(0px)' }}
            exit={{ opacity: 0, y: -18, filter: 'blur(6px)' }}
            transition={{ ...YUZEY, delay: sira * 0.025 }}
          >
            {k ? <Yuz kisi={k} /> : <span className="bos-yer"><UserRoundPlus size={30} strokeWidth={1.6} /></span>}
          </motion.div>
        </AnimatePresence>
      </div>
      <div className="bilgi">
        <AnimatePresence initial={false} mode="popLayout">
          <motion.div key={k ? k.id : 'bos'} className="kim" {...belir(sira * 0.025)} exit={{ opacity: 0, filter: 'blur(4px)' }}>
            <h3>{k ? k.ad : t('Henüz girilmedi')}</h3>
            <p className="kim-ekip">{e.ad}</p>
            <p className="sistemler">{k ? e.sistemler.slice(0, 3).join(' · ') : l ? t('Ekip lideri: {ad}', { ad: l.ad }) : t('Ekip lideri atanmadı')}</p>
          </motion.div>
        </AnimatePresence>
        <div className="alt">
          <span className="no">{aranan?.tel}</span>
          {aranan?.tel && (
            <a className={'ara-dugme' + (k ? '' : ' cizgili')} href={telBaglanti(aranan)} aria-label={t('{ad} kişisini ara', { ad: aranan.ad })}>
              <Phone size={17} fill="currentColor" strokeWidth={0} />
            </a>
          )}
        </div>
      </div>
      <button type="button" className="kart-ac" onClick={(ev) => ac(e.id, ev.currentTarget.parentElement)} aria-label={t('{ad} ayrıntısı', { ad: e.ad })} />
    </motion.article>
  );
}

function DikkatKart({ liste, gunSec, ac, sira }) {
  return (
    <motion.article className="kart eksikler" {...belir(sira * 0.035)}>
      <h3>{t('Dikkat isteyenler')}</h3>
      <ul>
        {liste.slice(0, 4).map((x) => {
          const bilgi = tarih(x.gun);
          return (
            <li key={x.ekip.id}>
              <button type="button" onClick={() => { if (x.gun <= BUGUN + 6) gunSec(x.gun); ac(x.ekip.id, null, Math.min(x.gun, BUGUN + 20)); }}>
                <span className="yaprak"><small>{bilgi.ay.slice(0, 3)}</small><b>{bilgi.gun}</b></span>
                <span className="yaprak-yazi"><b>{x.ekip.ad}</b><small>{x.yazi}</small></span>
              </button>
            </li>
          );
        })}
      </ul>
      {liste.length > 4 && <p className="aciklama">{t('ve {n} ekip daha', { n: liste.length - 4 })}</p>}
    </motion.article>
  );
}

export function Izgara({ gun, gunSec, ac }) {
  const ekipler = model().ekipler;
  const liste = uyarilar();
  return (
    <div className="izgara">
      {ekipler.map((e, n) => <Kart key={e.id} e={e} gun={gun} ac={ac} sira={n} />)}
      {liste.length > 0 && <DikkatKart liste={liste} gunSec={gunSec} ac={ac} sira={ekipler.length} />}
    </div>
  );
}

export function Arama({ acik, kur, gun, ac }) {
  const [q, setQ] = useState('');
  const [secili, setSecili] = useState(0);
  const sonuc = acik ? ara(q, gun) : [];
  const giris = useRef(null);
  useEffect(() => { if (acik) { setQ(''); setSecili(0); } }, [acik]);
  useEffect(() => setSecili(0), [q]);
  useEffect(() => { document.getElementById('sonuc-' + secili)?.scrollIntoView({ block: 'nearest' }); }, [secili]);
  const git = (s) => { kur(false); ac(s.e.id); };
  const tus = (ev) => {
    if (ev.key === 'ArrowDown') { ev.preventDefault(); setSecili((s) => Math.min(s + 1, sonuc.length - 1)); }
    if (ev.key === 'ArrowUp') { ev.preventDefault(); setSecili((s) => Math.max(s - 1, 0)); }
    if (ev.key === 'Enter' && sonuc[secili]) { ev.preventDefault(); git(sonuc[secili]); }
  };
  const sik = model().ekipler.map((e) => e.sistemler[0]).filter(Boolean).slice(0, 5);
  return (
    <Dialog.Root open={acik} onOpenChange={kur}>
      <Dialog.Trigger className="ara-hap">
        <span className="yuzey" />
        <Search size={18} />
        <span>{t('Sistem, ekip ya da kişi ara')}</span>
        <kbd>/</kbd>
      </Dialog.Trigger>
      <Dialog.Portal>
        <Dialog.Backdrop className="perde" />
        <Dialog.Popup className="palet" initialFocus={giris}>
          <Dialog.Title className="gizli">{t('Nöbetçi ara')}</Dialog.Title>
          <div className="palet-ic">
            <div className="palet-giris">
              <Search size={20} />
              <input ref={giris} value={q} onChange={(ev) => setQ(ev.target.value)} onKeyDown={tus} placeholder={t('Sistem, ekip ya da kişi')} aria-label={t('Sistem, ekip ya da kişi')} autoComplete="off" spellCheck="false" />
              <Dialog.Close className="esc" aria-label={t('Kapat')}><span>Esc</span><X size={17} /></Dialog.Close>
            </div>
            {!q && sik.length > 0 && (
              <div className="sik">{sik.map((s, n) => <button key={n} type="button" onClick={() => { setQ(s); giris.current.focus(); }}>{s}</button>)}</div>
            )}
            <LayoutGroup id="sonuclar">
              <ul className="sonuclar">
                {sonuc.map((s, n) => (
                  <motion.li key={s.e.id} layout="position" transition={OTUR} id={'sonuc-' + n}>
                    <button type="button" onClick={() => git(s)} onPointerMove={() => setSecili(n)} className={n === secili ? 'secili' : ''}>
                      {n === secili && <motion.span layoutId="sonuc-secim" className="sonuc-secim" transition={OTUR} />}
                      <span className={`kucuk-yuz renk-${s.e.renk}${s.k ? '' : ' yok'}`}>{s.k ? <Yuz kisi={s.k} /> : '?'}</span>
                      <span className="sonuc-yazi"><b>{s.k ? s.k.ad : t('Henüz girilmedi')}</b><small>{s.e.ad}{s.esleme && ' · ' + s.esleme}</small></span>
                      <span className="no">{s.k?.tel}</span>
                      <CornerDownLeft className="enter" size={16} />
                    </button>
                  </motion.li>
                ))}
              </ul>
            </LayoutGroup>
            {!sonuc.length && <p className="yok-sonuc">{q ? t('“{q}” için bir şey bulunamadı.', { q }) : t('Henüz ekip yok')}</p>}
          </div>
        </Dialog.Popup>
      </Dialog.Portal>
    </Dialog.Root>
  );
}

export function Devir() {
  const d = devir();
  if (!d) return null;
  const r = 9, c = 2 * Math.PI * r;
  return (
    <span className="devir">
      <svg width="24" height="24" viewBox="0 0 24 24" aria-hidden="true">
        <circle cx="12" cy="12" r={r} className="iz" />
        <motion.circle cx="12" cy="12" r={r} className="dolu" strokeDasharray={c} initial={{ strokeDashoffset: c }} animate={{ strokeDashoffset: c * (1 - d.oran) }} transition={{ duration: 1.1, ease: [0.2, 0.8, 0.2, 1] }} transform="rotate(-90 12 12)" />
      </svg>
      {d.yazi}
    </span>
  );
}
