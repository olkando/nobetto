import { useEffect, useRef, useState } from 'react';
import { Dialog } from '@base-ui/react/dialog';
import { AnimatePresence, motion } from 'motion/react';
import { ArrowLeft, ArrowRightLeft, Check, Clock, Copy, Info, Mail, MessageSquare, PartyPopper, Phone, Undo2, UserRoundPlus, X } from 'lucide-react';
import { BUGUN, adaylar, aralikYazisi, ekip, gunBasligi, iso, kisi, lider, model, nobetci, saatli, tarih, tatil, uyeler, yokMu, yonetebilir } from './motor.js';
import { t } from './dil.js';
import { Alan, Dilimler, OTUR, YUZEY, Yuz, telBaglanti, useGonder, useUyg } from './ortak.jsx';

function BuyukSahne({ kisi: k, etiket }) {
  return (
    <div className="buyuk-sahne">
      {etiket && <span className="ekip-adi">{etiket}</span>}
      <AnimatePresence initial={false} mode="popLayout">
        <motion.div key={k?.id || 'bos'} className="sahne-ic" initial={{ opacity: 0, y: 34, filter: 'blur(6px)' }} animate={{ opacity: 1, y: 0, filter: 'blur(0px)' }} exit={{ opacity: 0, filter: 'blur(5px)' }} transition={YUZEY}>
          {k ? <Yuz kisi={k} /> : <span className="bos-yer"><UserRoundPlus size={46} strokeWidth={1.4} /></span>}
        </motion.div>
      </AnimatePresence>
    </div>
  );
}

/** Ekibin notu, ortak adresi ve ulaşılamazsa aranacak kişi. */
function EkipBilgisi({ e }) {
  if (!e.notu && !e.eposta && !e.ustTelefon && !e.ustAd) return null;
  return (
    <div className="ekip-notu">
      {e.notu && <p><Info size={15} /><span>{e.notu}</span></p>}
      {e.eposta && <p><Mail size={15} /><a href={'mailto:' + e.eposta}>{e.eposta}</a></p>}
      {(e.ustAd || e.ustTelefon) && (
        <p><Phone size={15} /><span>{t('Kimseye ulaşılamazsa:')} <b>{e.ustAd}</b> {e.ustTelefon && <a href={telBaglanti({ tel: e.ustTelefon })}>{e.ustTelefon}</a>}</span></p>
      )}
    </div>
  );
}

function Bakis({ e, gun, setGun, degistir }) {
  const { yap, bildir, ornek } = useUyg();
  const k = nobetci(e, gun);
  const y = nobetci(e, gun, 1);
  const s = saatli(e, gun);
  const l = lider(e);
  const yetkili = yonetebilir(e);
  const yok = k && yokMu(k.id, gun);
  const bayram = tatil(gun);
  const [kopyalandi, setKopyalandi] = useState(false);
  useEffect(() => setKopyalandi(false), [gun, k?.id]);
  const kopyala = async () => {
    try { await navigator.clipboard.writeText(k.tel); setKopyalandi(true); } catch { bildir(t('Kopyalanamadı')); }
  };
  const geri = async (id) => {
    try { await yap('degisiklik_iptal', { id }); bildir(t('Değişiklik geri alındı')); } catch (x) { bildir(t(x.message)); }
  };
  const demo = (ad) => (ev) => { if (ornek) { ev.preventDefault(); bildir(t('Demo: {ad} açılmadı', { ad })); } };
  return (
    <>
      <div className="ust">
        <BuyukSahne kisi={k} />
        <div className="ozet">
          <p className="ne-zaman">{e.ad} · {gunBasligi(gun)}, {tarih(gun).gun} {tarih(gun).ay}</p>
          <Dialog.Title className="buyuk-ad">{k ? k.ad : t('Henüz girilmedi')}</Dialog.Title>
          {e.sistemler.length > 0 && <ul className="etiketler">{e.sistemler.map((x, n) => <li key={n}>{x}</li>)}</ul>}
          {bayram && <p className="serit"><PartyPopper size={15} /><span>{t('Resmi tatil: {ad}', { ad: bayram })}</span></p>}
          {yok && <p className="serit uyari"><Clock size={15} /><span>{t('{ad} bu gün için “yok” olarak işaretli', { ad: k.ad })}</span></p>}
          {k?.degisti && (
            <p className="serit">
              <ArrowRightLeft size={15} />
              <span>{k.yerine ? t('{ad} yerine', { ad: k.yerine }) : t('Elle yazıldı')}</span>
              {yetkili && <button type="button" onClick={() => geri(k.degisiklikId)}><Undo2 size={14} />{t('Geri al')}</button>}
            </p>
          )}
          {s && (
            <p className="serit">
              <Clock size={15} />
              <span>{s.bas}–{s.son} <b>{s.ad}</b></span>
              {yetkili && <button type="button" onClick={() => geri(s.degisiklikId)}><Undo2 size={14} />{t('Geri al')}</button>}
            </p>
          )}
          {k ? (
            <>
              {k.tel ? (
                <a className="hap koyu buyuk" href={telBaglanti(k)}>
                  <Phone size={18} fill="currentColor" strokeWidth={0} />
                  <span className="no">{k.tel}</span>
                </a>
              ) : (
                <p className="aciklama">{t('Telefon numarası girilmemiş.')}</p>
              )}
              <div className="uclu">
                {k.eposta ? <a href={'https://teams.microsoft.com/l/chat/0/0?users=' + encodeURIComponent(k.eposta)} target="_blank" rel="noreferrer" onClick={demo('Teams')}><MessageSquare size={16} />Teams</a> : <span />}
                {k.eposta ? <a href={'mailto:' + k.eposta} onClick={demo(t('e-posta'))}><Mail size={16} />{t('E-posta')}</a> : <span />}
                <button type="button" onClick={kopyala} disabled={!k.tel}>{kopyalandi ? <Check size={16} /> : <Copy size={16} />}{kopyalandi ? t('Tamam') : t('Kopyala')}</button>
              </div>
              {y && (
                <div className="yedek">
                  <span className="kucuk-yuz"><Yuz kisi={y} /></span>
                  <span><small>{t('Ulaşamazsanız yedek')}</small><b>{y.ad}</b></span>
                  {y.tel && <a href={telBaglanti(y)} aria-label={t('{ad} kişisini ara', { ad: y.ad })}><Phone size={16} /></a>}
                </div>
              )}
              <EkipBilgisi e={e} />
              {yetkili && <button type="button" data-r="yerine" className="hap cizgili" onClick={degistir}><ArrowRightLeft size={16} />{t('Yerine birini yaz')}</button>}
            </>
          ) : (
            <>
              <p className="aciklama">{t('Bu gün için kimse yazılmamış.')}{l && <> {t('Ekip lideri')} <b>{l.ad}</b>{l.tel && <>, <a href={telBaglanti(l)}>{l.tel}</a></>}.</>}</p>
              <EkipBilgisi e={e} />
              {yetkili && e.uyeler.length > 0 && <button type="button" className="hap koyu buyuk" onClick={degistir}><UserRoundPlus size={18} />{t('Nöbetçi yaz')}</button>}
            </>
          )}
        </div>
      </div>
      <div className="hafta">
        {Array.from({ length: 7 }, (_, n) => Math.max(BUGUN, Math.min(gun - 6, BUGUN + 14)) + n).map((i) => {
          const g = nobetci(e, i);
          return (
            <button key={i} type="button" aria-pressed={gun === i} onClick={() => setGun(i)} className={tatil(i) ? 'tatil' : ''}>
              {gun === i && <motion.span layoutId="hafta-secim" className="hafta-secim" transition={OTUR} />}
              <small>{i === BUGUN ? t('Bugün') : tarih(i).kisaGun + ' ' + tarih(i).gun}</small>
              <span className={'kucuk-yuz' + (g ? '' : ' yok')}>{g ? <Yuz kisi={g} /> : '?'}</span>
              <b>{g ? g.ad.split(' ')[0] : t('Boş')}</b>
            </button>
          );
        })}
      </div>
    </>
  );
}

function SonGun({ ilk, son, setSon }) {
  return (
    <div className="son-gun">
      <small>{t('Son gün')}</small>
      <div role="group" aria-label={t('Son gün')}>
        {Array.from({ length: 7 }, (_, n) => ilk + n).map((i) => (
          <button key={i} type="button" aria-pressed={son === i} onClick={() => setSon(i)}>
            <small>{tarih(i).kisaGun}</small>
            <b>{tarih(i).gun}</b>
          </button>
        ))}
      </div>
    </div>
  );
}

function Degistir({ e, gun, vazgec, bitti }) {
  const { yap } = useUyg();
  const mevcut = nobetci(e, gun);
  const [tur, setTur] = useState('gun');
  const [son, setSon] = useState(gun);
  const [bas, setBas] = useState('14:00');
  const [bitis, setBitis] = useState('18:00');
  const liste = adaylar(e, gun, tur === 'gun' ? son : gun);
  const [secim, setSecim] = useState(null);
  const secili = liste.find((a) => a.id === secim && a.uygun) || liste.find((a) => a.uygun);

  const { bekliyor, hata, gonder } = useGonder(async () => {
    if (tur === 'saat' && (!bas || !bitis || bitis <= bas)) throw new Error('Bitiş saati başlangıçtan sonra olmalı');
    await yap('degisiklik_ekle', {
      ekip: e.id, kisi: secili.id, yerine: mevcut?.id, baslangic: iso(gun), bitis: iso(tur === 'gun' ? son : gun),
      ...(tur === 'saat' ? { basSaat: bas, sonSaat: bitis } : {}),
    });
    bitti(secili.ad);
  });

  return (
    <form className="ust sec" onSubmit={gonder}>
      <BuyukSahne kisi={secili} etiket={secili?.ad} />
      <div className="ozet">
        <button type="button" className="geri" onClick={vazgec}><ArrowLeft size={16} />{t('Geri')}</button>
        <Dialog.Title className="soru">{mevcut ? t('{ad} yerine kim?', { ad: mevcut.ad }) : t('Kim nöbet tutacak?')}</Dialog.Title>
        <p className="ne-zaman">{e.ad} · {gunBasligi(gun)}, {tarih(gun).gun} {tarih(gun).ay}</p>
        <Dilimler ad={t('Süre')} anahtar="sure-secim" deger={tur} sec={setTur} secenekler={[['gun', t('Gün boyu')], ['saat', t('Birkaç saat')]]} />
        {tur === 'gun' ? <SonGun ilk={gun} son={son} setSon={setSon} /> : (
          <div className="saatler">
            <label><small>{t('Başlangıç')}</small><input type="time" name="baslangic" value={bas} onChange={(ev) => setBas(ev.target.value)} /></label>
            <label><small>{t('Bitiş')}</small><input type="time" name="bitis" value={bitis} onChange={(ev) => setBitis(ev.target.value)} /></label>
          </div>
        )}
        <ul className="adaylar">
          {liste.map((a) => (
            <li key={a.id}>
              <button type="button" disabled={!a.uygun} aria-pressed={secili?.id === a.id} onClick={() => setSecim(a.id)}>
                <span className="kucuk-yuz"><Yuz kisi={a} /></span>
                <span className="aday-yazi">
                  <b>{a.ad}</b>
                  <small>{!a.uygun ? t('Bu tarihlerde yok') : a.dinlenmis ? t('Son 3 ayda {n} gün nöbet', { n: a.yuk }) : t('Geçen hafta nöbetteydi · 3 ayda {n} gün', { n: a.yuk })}</small>
                </span>
                {a.onerilen && <em>{t('Önerilen')}</em>}
                <span className="isaretci">{secili?.id === a.id && <Check size={14} strokeWidth={3} />}</span>
              </button>
            </li>
          ))}
        </ul>
        {hata && <p className="form-hata" role="alert">{hata}</p>}
        <button type="submit" className="hap koyu buyuk" disabled={!secili || bekliyor}>
          {secili ? t('Onayla: {ad}', { ad: secili.ad }) : t('Uygun kimse yok')}
        </button>
      </div>
    </form>
  );
}

export function Pencere({ acik, kapat }) {
  const { bildir, ornek } = useUyg();
  // Kapanış hareketi sürerken içerik boşalmasın diye son açılan tutulur.
  const son = useRef(null);
  if (acik) son.current = acik;
  const a = son.current;
  const [gun, setGun] = useState(BUGUN);
  const [gorunum, setGorunum] = useState('bak');
  const kutu = useRef(null);
  useEffect(() => { if (acik) { setGun(acik.gun); setGorunum('bak'); } }, [acik]);
  const e = a && ekip(a.id);

  return (
    <Dialog.Root open={!!acik && !!e} onOpenChange={(durum) => !durum && kapat()}>
      <Dialog.Portal>
        <Dialog.Backdrop className="perde" />
        {e && (
          <Dialog.Popup ref={kutu} initialFocus={kutu} className={`pencere renk-${e.renk}`} style={a.stil}>
            <Dialog.Close className="kapat" aria-label={t('Kapat')}><X size={18} /></Dialog.Close>
            <div className="pencere-ic">
              <motion.div key={gorunum} initial={{ opacity: 0, y: 8 }} animate={{ opacity: 1, y: 0 }} transition={OTUR}>
                {gorunum === 'sec' && (
                  <Degistir
                    e={e}
                    gun={gun}
                    vazgec={() => setGorunum('bak')}
                    bitti={(ad) => { setGorunum('bak'); bildir(ornek ? t('{ad} yazıldı. Demo: sayfa yenilenince sıfırlanır', { ad }) : t('{ad} nöbete yazıldı', { ad })); }}
                  />
                )}
                {gorunum === 'bak' && <Bakis e={e} gun={gun} setGun={setGun} degistir={() => setGorunum('sec')} />}
              </motion.div>
            </div>
          </Dialog.Popup>
        )}
      </Dialog.Portal>
    </Dialog.Root>
  );
}
