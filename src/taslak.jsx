// Ekip taslağı: boş Excel'i indir, ekipler doldursun, yönetici hepsini birden yükleyip ekipleri kursun.
import { useState } from 'react';
import { Check, Download, FileUp, TriangleAlert, X } from 'lucide-react';
import { indeks, tarih } from './motor.js';
import { dil, t } from './dil.js';
import { dosyaOku, useUyg } from './ortak.jsx';

const rolAdi = (r) => (r === 'sorumlu' ? t('Sorumlu') : r === 'vekil' ? t('Vekil') : r === 'uye' ? t('Üye') : '');
const siklik = (n) => (n === 1 ? t('günlük') : n === 7 ? t('haftalık') : n === 14 ? t('iki haftada bir') : t('{n} günde bir', { n }));

function SiraYazisi({ k }) {
  if (k.siraDurumu === 'ayni') return <p className="aciklama">{t('Nöbet sırası değişmiyor.')}</p>;
  if (!k.sira) return null;
  const g = tarih(indeks(k.sira.baslangic));
  return (
    <p className="aciklama">
      {k.siraDurumu === 'yeni' ? t('Nöbet sırası kurulacak') : t('Nöbet sırası değişecek')}: {siklik(k.sira.periyot)}, {t('ilk devir {tarih} {saat}', { tarih: `${g.gun} ${g.ay}`, saat: k.sira.saat })}
    </p>
  );
}

function Dosya({ d, cikar }) {
  const k = d.k;
  const hatali = d.hata || k?.hatalar.length > 0;
  return (
    <li className={'taslak-kart' + (hatali ? ' hatali' : d.yazildi ? ' tamam' : '')}>
      <header>
        <span>
          <b>{k?.ekipAdi || d.ad}</b>
          <small>{d.ad}</small>
        </span>
        {k && !hatali && <em>{d.yazildi ? <><Check size={13} />{t('Yazıldı')}</> : k.yeniEkip ? t('Yeni ekip') : t('Güncellenecek')}</em>}
        {!d.yazildi && <button type="button" className="yuvarlak" aria-label={t('Listeden çıkar')} onClick={cikar}><X size={15} /></button>}
      </header>
      {d.hata && <p className="form-hata">{d.hata}</p>}
      {k?.hatalar.map((h) => <p key={h} className="form-hata">{t(h)}</p>)}
      {k && !hatali && (
        <>
          <ul className="taslak-kisiler">
            {[...k.kisiler].sort((a, b) => (a.sira ?? 99) - (b.sira ?? 99)).map((x, n) => (
              <li key={n}>
                <i>{x.sira ?? '–'}</i>
                <span>{x.ad}</span>
                <small>{[rolAdi(x.rol), x.yeni ? t('yeni') : ''].filter(Boolean).join(' · ')}</small>
              </li>
            ))}
          </ul>
          <SiraYazisi k={k} />
          {k.dosyadaYok.length > 0 && <p className="aciklama">{t('Ekipte olup dosyada olmayanlar (silinmez): {l}', { l: k.dosyadaYok.join(', ') })}</p>}
          {k.uyarilar.map((u) => <p key={u} className="taslak-uyari"><TriangleAlert size={14} />{t(u)}</p>)}
        </>
      )}
    </li>
  );
}

export function TaslakAktar() {
  const { yap, oku, bildir, ornek } = useUyg();
  const [dosyalar, setDosyalar] = useState([]);
  const [bekliyor, setBekliyor] = useState(false);

  // Aynı ekip iki dosyada geliyorsa ikincisi yazılmaz.
  const incele = async (liste) => {
    setBekliyor(true);
    const sonuc = [];
    const gorulen = new Set();
    for (const f of liste) {
      const d = { ad: f.ad, veri: f.veri };
      try {
        if (f.hata) throw new Error(f.hata);
        d.k = await oku('taslak_onizle', { veri: f.veri });
        const anahtar = d.k.ekipAdi.toLocaleLowerCase('tr').trim();
        if (anahtar && gorulen.has(anahtar)) d.hata = t('Bu ekip seçtiğiniz dosyaların birinde daha var');
        gorulen.add(anahtar);
      } catch (x) { d.hata = t(x.message); }
      sonuc.push(d);
    }
    setDosyalar(sonuc);
    setBekliyor(false);
  };
  const sec = async (ev) => {
    const secilen = [...ev.target.files].slice(0, 40);
    ev.target.value = '';
    if (!secilen.length) return;
    incele(await Promise.all(secilen.map(async (f) => (f.size > 2 * 1048576
      ? { ad: f.name, hata: 'Dosya 2 MB’tan küçük olmalı' }
      : { ad: f.name, veri: await dosyaOku(f) }))));
  };
  const hazir = dosyalar.filter((d) => !d.yazildi && !d.hata && d.k && !d.k.hatalar.length);
  const kur = async () => {
    setBekliyor(true);
    let n = 0;
    for (const d of hazir) {
      let sonuc;
      try {
        await yap('taslak_uygula', { veri: d.veri });
        sonuc = { yazildi: true };
        n++;
      } catch (x) { sonuc = { hata: t(x.message) }; }
      setDosyalar((o) => o.map((x) => (x === d ? { ...d, ...sonuc } : x)));
    }
    setBekliyor(false);
    if (n) bildir(t('{n} ekip yazıldı', { n }));
  };
  const taslakAdi = dil() === 'en' ? 'oncall-team-template.xlsx' : 'nobet-ekip-taslagi.xlsx';

  return (
    <div className="yonetim">
      <section className="bolum" data-r="taslak">
        <header><h2>{t('Ekipleri taslakla kurun')}</h2></header>
        <ol className="adimlar">
          <li>{t('Boş taslağı indirip ekiplere gönderin.')}</li>
          <li>{t('Her ekip kendi dosyasını doldurup size yollasın.')}</li>
          <li>{t('Dosyaların hepsini birden seçin, ön izlemeye bakıp onaylayın.')}</li>
        </ol>
        <a className="hap cizgili" href={taslakAdi} download={taslakAdi}><Download size={16} />{t('Boş taslağı indir')}</a>
        <label className="dosya">
          <FileUp size={20} />
          <span>{t('Doldurulmuş dosyaları seçin (birden çok olabilir)')}</span>
          <input type="file" accept=".xlsx,.csv" multiple onChange={sec} />
        </label>
        {ornek && (
          <>
            <p className="aciklama">{t('Demo: dosyanız okunmaz, örnek bir ön izleme gösterilir.')}</p>
            <button type="button" data-r="ornek-taslak" className="hap yumusak" onClick={() => incele([{ ad: dil() === 'en' ? 'storage.xlsx' : 'depolama.xlsx', veri: 'demo-1' }, { ad: dil() === 'en' ? 'telephony.xlsx' : 'santral.xlsx', veri: 'demo-2' }])}>{t('Örnek ön izleme göster')}</button>
          </>
        )}
        <p className="aciklama">{t('Kimse kendiliğinden silinmez. Aynı ekibin dosyasını yeniden yüklerseniz ekip güncellenir.')}</p>
      </section>
      <section className="bolum">
        <header><h2>{t('Ön izleme')}</h2></header>
        {!dosyalar.length ? <p className="aciklama">{bekliyor ? t('Yükleniyor…') : t('Henüz bir dosya incelenmedi. Onaylamadan hiçbir şey yazılmaz.')}</p> : (
          <>
            <ul className="taslak-liste">
              {dosyalar.map((d, n) => <Dosya key={d.ad + n} d={d} cikar={() => setDosyalar((o) => o.filter((x) => x !== d))} />)}
            </ul>
            {hazir.length > 0 && <button type="button" className="hap koyu genis" disabled={bekliyor} onClick={kur}>{t('{n} ekibi yaz', { n: hazir.length })}</button>}
          </>
        )}
      </section>
    </div>
  );
}
