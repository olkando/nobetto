// Yönetim araçları: Excel'den aktarma, aylık rapor, değişiklik geçmişi.
import { useEffect, useState } from 'react';
import { Download, FileUp, RefreshCw } from 'lucide-react';
import { BUGUN, aralikYazisi, indeks, iso, model, tarih, yonetebilir } from './motor.js';
import { t } from './dil.js';
import { Alan, Dilimler, dosyaOku, Secim, useGonder, useUyg } from './ortak.jsx';
import { TaslakAktar } from './taslak.jsx';

const ekipAdi = (id) => model().ekipler.find((e) => e.id === id)?.ad || '';

/** Yönetici iki yoldan aktarır: ekip taslağı ya da tarihli liste. Lider yalnız listeyi görür. */
export function Aktar() {
  const [yol, setYol] = useState('taslak');
  if (!model().ben.yonetici) return <ListeAktar />;
  return (
    <>
      <div className="aktar-yolu">
        <Dilimler ad={t('Aktarım')} anahtar="aktar-yolu" deger={yol} sec={setYol} secenekler={[['taslak', t('Ekip taslağı')], ['liste', t('Tarihli liste')]]} />
      </div>
      {yol === 'taslak' ? <TaslakAktar /> : <ListeAktar />}
    </>
  );
}

function ListeAktar() {
  const { yap, oku, bildir, ornek } = useUyg();
  const ekipler = model().ekipler.filter(yonetebilir);
  const [veri, setVeri] = useState(null);
  const [dosyaAdi, setDosyaAdi] = useState('');
  const [ekip, setEkip] = useState(ekipler[0]?.id || '');
  const [sonuc, setSonuc] = useState(null);
  const onizle = useGonder(async () => {
    if (!veri && !ornek) throw new Error('Önce dosya seçin');
    setSonuc(await oku('aktar_onizle', { veri: veri || '', ekip: Number(ekip) || undefined }));
  });
  const uygula = useGonder(async () => {
    const s = await yap('aktar_uygula', { veri: veri || '', ekip: Number(ekip) || undefined });
    bildir(t('{n} nöbet aralığı yazıldı', { n: s.yazilan }));
    setSonuc(null);
    setVeri(null);
    setDosyaAdi('');
  });
  const sec = async (ev) => {
    const d = ev.target.files[0];
    setSonuc(null);
    if (!d) return;
    if (d.size > 2 * 1048576) { bildir(t('Dosya 2 MB’tan küçük olmalı')); return; }
    setDosyaAdi(d.name);
    setVeri(ornek ? 'demo' : await dosyaOku(d)); // demoda dosya okunmaz
  };
  const ornekTablo = `${t('Tarih;Ekip;Nöbetçi;Telefon;E-posta')}\r\n${iso(7)};${ekipler[0]?.ad || 'Network'};${t('Ad soyad')};0500 000 00 00;${t('ad.soyad@sirket.com')}\r\n`;
  return (
    <div className="yonetim">
      <section className="bolum" data-r="aktar">
        <header><h2>{t('Excel’den aktar')}</h2></header>
        <p className="aciklama">{t('Eldeki listeyi bir kez taşımak için. İki düzen okunur: her satırda bir nöbet (Tarih, Ekip, Nöbetçi) ya da ilk sütunda tarih, diğer sütunlarda ekip adları.')}</p>
        <form className="form" onSubmit={onizle.gonder}>
          <label className="dosya">
            <FileUp size={20} />
            <span>{dosyaAdi || t('Excel (.xlsx) ya da CSV dosyası seçin')}</span>
            <input type="file" accept=".csv,.xlsx,.txt" onChange={sec} />
          </label>
          {ekipler.length > 1 && <Secim ad={t('Dosyada ekip sütunu yoksa')} value={ekip} onChange={(ev) => setEkip(ev.target.value)} secenekler={ekipler.map((e) => [e.id, e.ad])} />}
          {ornek && <p className="aciklama">{t('Demo: dosyanız okunmaz, örnek bir ön izleme gösterilir.')}</p>}
          {onizle.hata && <p className="form-hata" role="alert">{onizle.hata}</p>}
          <button type="submit" className="hap cizgili" disabled={onizle.bekliyor}>{t('Ön izle')}</button>
          <a className="alt-baglanti" download={t('ornek-nobet.csv')} href={'data:text/csv;charset=utf-8,' + encodeURIComponent('﻿' + ornekTablo)}>{t('Örnek dosyayı indir')}</a>
        </form>
      </section>
      <section className="bolum">
        <header><h2>{t('Ön izleme')}</h2></header>
        {!sonuc ? <p className="aciklama">{t('Henüz bir dosya incelenmedi. Onaylamadan hiçbir şey yazılmaz.')}</p> : (
          <>
            <p className="sonuc">{t('{toplam} satırın {uygun} tanesi uygun, {yeni} yeni kişi açılacak.', { toplam: sonuc.toplam, uygun: sonuc.uygun, yeni: sonuc.yeniKisi })}</p>
            {sonuc.okunamayan.map((o) => <p key={o.satir} className="form-hata">{t('Satır {n}', { n: o.satir })}: {o.neden}</p>)}
            <div className="tablo-kap">
              <table className="tablo">
                <thead><tr><th>{t('Tarih')}</th><th>{t('Ekip')}</th><th>{t('Kişi')}</th><th>{t('Durum')}</th></tr></thead>
                <tbody>
                  {sonuc.satirlar.slice(0, 80).map((s, n) => (
                    <tr key={n} className={s.neden ? 'sorunlu' : ''}>
                      <td>{aralikYazisi(indeks(s.bas), indeks(s.son))}</td>
                      <td>{s.ekipAdi}</td>
                      <td>{s.ad}</td>
                      <td>{s.neden ? t(s.neden) : s.kisi ? t('Eşleşti') : t('Yeni kişi')}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
            {uygula.hata && <p className="form-hata" role="alert">{uygula.hata}</p>}
            <button type="button" className="hap koyu genis" disabled={!sonuc.uygun || uygula.bekliyor} onClick={uygula.gonder}>{t('{n} satırı aktar', { n: sonuc.uygun })}</button>
          </>
        )}
      </section>
    </div>
  );
}

export function Rapor() {
  const { oku, bildir, ornek } = useUyg();
  const bugun = iso(BUGUN);
  const [ay, setAy] = useState(bugun.slice(0, 7));
  const [r, setR] = useState(null);
  const [ilk, setIlk] = useState(bugun);
  const [son, setSon] = useState(() => iso(BUGUN + 30));
  useEffect(() => { if (/^\d{4}-\d{2}$/.test(ay)) oku('rapor', { ay }).then(setR, (x) => bildir(t(x.message))); }, [ay, oku]);
  const indir = (adres) => (ev) => { if (ornek) { ev.preventDefault(); bildir(t('Demo: dosya indirilmez')); } };
  const ekipler = [...new Set((r?.satirlar || []).map((s) => s.ekip))];
  return (
    <div className="yonetim">
      <section className="bolum genis-bolum" data-r="rapor">
        <header>
          <h2>{t('Aylık nöbet dökümü')}</h2>
          <span className="satir-eylem">
            <input className="ay-sec" type="month" value={ay} aria-label={t('Ay')} onChange={(ev) => setAy(ev.target.value)} />
            <a className="hap yumusak" href={'api.php?is=disa_aktar&tur=rapor&ay=' + ay} onClick={indir()}><Download size={16} />CSV</a>
          </span>
        </header>
        {!r ? <p className="aciklama">{t('Yükleniyor…')}</p> : !ekipler.length ? <p className="aciklama">{t('Bu ayda kayıt yok.')}</p> : ekipler.map((e) => (
          <div key={e} className="tablo-kap">
            <h3 className="alt-baslik">{ekipAdi(e)}</h3>
            <table className="tablo sayisal">
              <thead><tr><th>{t('Kişi')}</th><th>{t('Gün')}</th><th>{t('Hafta sonu')}</th><th>{t('Resmi tatil')}</th><th>{t('Saatlik')}</th></tr></thead>
              <tbody>
                {r.satirlar.filter((s) => s.ekip === e).sort((a, b) => b.gun - a.gun).map((s) => (
                  <tr key={s.kisi ?? 'bos'} className={s.kisi ? '' : 'sorunlu'}>
                    <td>{s.ad || t('Nöbetçisiz gün')}</td><td>{s.gun}</td><td>{s.haftaSonu}</td><td>{s.tatil}</td><td>{s.saatlik}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        ))}
      </section>
      <section className="bolum">
        <header><h2>{t('Çizelgeyi indir')}</h2></header>
        <p className="aciklama">{t('Seçtiğiniz aralıkta her gün kimin nöbette olduğu, Excel’de açılan dosya olarak.')}</p>
        <div className="yan-yana">
          <Alan ad={t('İlk gün')} type="date" value={ilk} onChange={(ev) => setIlk(ev.target.value)} />
          <Alan ad={t('Son gün')} type="date" value={son} min={ilk} onChange={(ev) => setSon(ev.target.value)} />
        </div>
        <a className="hap cizgili" href={`api.php?is=disa_aktar&tur=cizelge&ilk=${ilk}&son=${son}`} onClick={indir()}><Download size={16} />{t('Çizelgeyi indir')}</a>
      </section>
    </div>
  );
}

/** Kayıt defterindeki işlemin okunur hâli. */
function anlat(x) {
  const a = x.ayrinti;
  const aralik = a.bas ? `${a.bas}${a.son && a.son !== a.bas ? ' – ' + a.son : ''}` : '';
  const adlar = {
    degisiklik_ekle: t('yerine yazdı: {kisi}', { kisi: a.kisiAdi || '' }) + (a.yerineAdi ? ' ← ' + a.yerineAdi : '') + ' · ' + aralik + (a.bs ? ` ${a.bs}–${a.bt}` : ''),
    degisiklik_iptal: t('bir değişikliği geri aldı'),
    sira_kaydet: t('nöbet sırasını değiştirdi'),
    uye_ekle: t('ekibe ekledi: {kisi}', { kisi: a.kisiAdi || '' }),
    uye_cikar: t('ekipten çıkardı: {kisi}', { kisi: a.kisiAdi || '' }),
    uye_rol: t('rol verdi: {kisi}', { kisi: a.kisiAdi || '' }) + (a.rol ? ' → ' + t({ uye: 'Üye', vekil: 'Vekil', sorumlu: 'Sorumlu' }[a.rol] || a.rol) : ''),
    ekip_kaydet: t('ekip bilgisini kaydetti'),
    ekip_kapat: t('ekibi kapattı'),
    yokluk_ekle: t('yokluk işaretledi') + ' · ' + aralik,
    yokluk_iptal: t('yokluk işaretini kaldırdı'),
    aktarim: t('Excel’den {n} kayıt aktardı', { n: a.kayit ?? '' }),
    kurum_kaydet: t('kurum ayarlarını değiştirdi'),
    bildirim_ayarla: t('bildirim ayarlarını değiştirdi'),
    ayar_kaydet: t('giriş ayarlarını değiştirdi'),
    kisi_kaydet: t('kişi bilgisi güncelledi'),
    davet_uret: t('davet bağlantısı üretti'),
    kurulum: t('kurulumu yaptı'),
    o365_giris: t('Microsoft hesabıyla girdi'),
    tatil_ekle: t('tatil ekledi') + (a.ad ? ': ' + a.ad : ''),
    tatil_sil: t('tatil kaldırdı'),
    parola_degistir: t('parolasını değiştirdi'),
    parola_belirlendi: t('parolasını belirledi'),
    anahtar_uret: a.tur === 'api' ? t('API adresi üretti') : t('duvar ekranı adresi üretti'),
    anahtar_kapat: a.tur === 'api' ? t('API adresini kapattı') : t('duvar ekranını kapattı'),
    gorsel_yukle: t('görsel yükledi'),
    gorsel_kaldir: t('görseli kaldırdı'),
    takvim_anahtari: t('takvim adresi aldı'),
    dizin_esitle: t('dizinden eşitledi'),
    dizin_esitle_zamanli: t('dizin kendiliğinden eşitlendi'),
    ekip_kendiliginden_acildi: t('ekip kendiliğinden açıldı') + (a.ad ? ': ' + a.ad : ''),
    uye_dizinden: t('dizinden {n} kişi ekledi', { n: a.eklenen ?? '' }),
    kural_ekle: t('ekip kuralı ekledi'),
    kural_sil: t('ekip kuralı kaldırdı'),
    lider_kurali_ekle: t('lider kuralı ekledi'),
    lider_kurali_sil: t('lider kuralını kaldırdı'),
    taslak_yukle: t('ekip taslağını yükledi') + (a.ad ? ': ' + a.ad : ''),
  };
  return adlar[x.islem] || x.islem.replaceAll('_', ' ');
}

export function Gecmis() {
  const { oku, bildir } = useUyg();
  const [liste, setListe] = useState(null);
  const [bitti, setBitti] = useState(false);
  const yukle = (once) => oku('gecmis', once ? { once } : {}).then((v) => {
    setListe((o) => (once ? [...o, ...v.liste] : v.liste));
    setBitti(v.liste.length < 60);
  }, (x) => bildir(t(x.message)));
  useEffect(() => { yukle(0); }, []);
  const zaman = (z) => {
    const i = indeks(z.slice(0, 10));
    return `${tarih(i).gun} ${tarih(i).ay} ${z.slice(11, 16)}`;
  };
  return (
    <section className="bolum" data-r="gecmis">
      <header><h2>{t('Kim, ne zaman, neyi değiştirdi')}</h2><button type="button" className="yuvarlak" aria-label={t('Yenile')} onClick={() => yukle(0)}><RefreshCw size={15} /></button></header>
      {!liste ? <p className="aciklama">{t('Yükleniyor…')}</p> : !liste.length ? <p className="aciklama">{t('Henüz kayıt yok.')}</p> : (
        <ul className="satirlar defter">
          {liste.map((x) => (
            <li key={x.id}>
              <span className="defter-zaman">{zaman(x.zaman)}</span>
              <span className="satir-yazi"><b>{x.kim || t('Sistem')}</b><small>{x.ayrinti.ekipAdi ? x.ayrinti.ekipAdi + ' · ' : ''}{anlat(x)}</small></span>
            </li>
          ))}
        </ul>
      )}
      {liste?.length > 0 && !bitti && <button type="button" className="hap yumusak" onClick={() => yukle(liste[liste.length - 1].id)}>{t('Daha eskiler')}</button>}
    </section>
  );
}
