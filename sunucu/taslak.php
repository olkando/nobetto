<?php
// Ekip taslağı: her ekip hazır Excel dosyasını doldurur, yönetici yükler; ekip, kişiler, lider ve nöbet sırası kurulur.
// Aynı ekibin dosyası yeniden yüklenirse güncellenir. Hiçbir kişi ya da kayıt kendiliğinden silinmez.
declare(strict_types=1);

/** Etiketler iki dilde (sade_metin biçiminde). Dosyadaki yazımla birlikte taslak/uret.mjs'de de aynıdır. */
const TASLAK_ALAN = [
    'ad' => ['ekipadi', 'teamname'],
    'sistemler' => ['baktigisistemler', 'systems'],
    'notu' => ['aramadanoncenot', 'notebeforecalling'],
    'eposta' => ['ekipepostasi', 'teamemail'],
    'ustAd' => ['ulasilamazsaaranacakkisi', 'escalationcontact'],
    'ustTelefon' => ['onuntelefonu', 'theirphone'],
    'periyot' => ['devirsikligi', 'handoverevery'],
    'baslangic' => ['ilkdevirgunu', 'firsthandoverday'],
    'saat' => ['devirsaati', 'handovertime'],
];
const TASLAK_SUTUN = [
    'sira' => ['sira', 'order'],
    'ad' => ['adsoyad', 'fullname'],
    'eposta' => ['eposta', 'email'],
    'telefon' => ['telefon', 'phone'],
    'rol' => ['rol', 'role'],
];
const TASLAK_ROL = ['lider' => 'sorumlu', 'sorumlu' => 'sorumlu', 'lead' => 'sorumlu', 'vekil' => 'vekil', 'deputy' => 'vekil', 'uye' => 'uye', 'member' => 'uye'];

function taslak_telefon(string $v): ?string
{
    $v = trim(str_replace(['.', '/'], ' ', $v));
    return $v === '' || preg_match('/^[0-9+() \-]{3,30}$/', $v) ? $v : null;
}

/** Sayfadaki hücreleri okur; yanlışları toplar. */
function taslak_oku(array $tablo): array
{
    $alan = [];
    $baslik = null;
    $sutun = [];
    foreach ($tablo as $n => $r) {
        $sade = array_map('sade_metin', $r);
        if (array_intersect($sade, TASLAK_SUTUN['ad']) && array_intersect($sade, TASLAK_SUTUN['rol'])) {
            $baslik = $n;
            foreach ($sade as $i => $h) {
                foreach (TASLAK_SUTUN as $ad => $adlar) {
                    if (!isset($sutun[$ad]) && in_array($h, $adlar, true)) {
                        $sutun[$ad] = $i;
                    }
                }
            }
            break;
        }
        foreach (TASLAK_ALAN as $ad => $adlar) {
            if (in_array($sade[0] ?? '', $adlar, true)) {
                $alan[$ad] = trim((string) ($r[1] ?? ''));
            }
        }
    }
    if (!isset($alan['ad']) || $baslik === null) {
        hata('Bu dosya ekip taslağı değil. Taslağı indirip onu doldurun');
    }
    $h = [];
    $ekip = [
        'ad' => mb_substr($alan['ad'], 0, 60), 'sistemler' => mb_substr($alan['sistemler'] ?? '', 0, 400), 'notu' => mb_substr($alan['notu'] ?? '', 0, 600),
        'eposta' => mb_strtolower(mb_substr($alan['eposta'] ?? '', 0, 160)), 'ustAd' => mb_substr($alan['ustAd'] ?? '', 0, 80), 'ustTelefon' => '',
    ];
    if ($ekip['ad'] === '') {
        $h[] = c('Ekip adı boş');
    }
    if ($ekip['eposta'] !== '' && !filter_var($ekip['eposta'], FILTER_VALIDATE_EMAIL)) {
        $h[] = c('Ekip e-postası geçersiz');
    }
    $ust = taslak_telefon($alan['ustTelefon'] ?? '');
    if ($ust === null) {
        $h[] = c('Ulaşılamazsa aranacak kişinin telefonu geçersiz');
    }
    $ekip['ustTelefon'] = $ust ?? '';

    // Sıra bilgileri; boş bırakılan alanlar varsayılanı alır.
    $periyot = 7;
    $p = sade_metin($alan['periyot'] ?? '');
    if (in_array($p, ['gunluk', 'daily'], true)) {
        $periyot = 1;
    } elseif (in_array($p, ['ikihaftalik', 'everytwoweeks', 'biweekly'], true)) {
        $periyot = 14;
    } elseif ($p !== '' && !in_array($p, ['haftalik', 'weekly'], true)) {
        $periyot = preg_match('/^(\d{1,2})/', $p, $m) ? (int) $m[1] : 0;
        if ($periyot < 1 || $periyot > 60) {
            $h[] = c('Devir sıklığı anlaşılamadı: {v}', ['v' => $alan['periyot']]);
            $periyot = 7;
        }
    }
    $baslangic = null;
    if (($alan['baslangic'] ?? '') !== '') {
        $baslangic = tarih_coz($alan['baslangic']);
        if ($baslangic === null) {
            $h[] = c('İlk devir günü anlaşılamadı: {v}', ['v' => $alan['baslangic']]);
        }
    }
    $saat = '09:00';
    $s = $alan['saat'] ?? '';
    if ($s !== '') {
        if (is_numeric($s) && (float) $s >= 0 && (float) $s < 1) {
            $dk = (int) round((float) $s * 1440); // Excel saati günün kesri olarak saklar
            $saat = sprintf('%02d:%02d', intdiv($dk, 60) % 24, $dk % 60);
        } elseif (preg_match('/^(\d{1,2})[:.](\d{2})(:\d{2})?$/', $s, $m) && (int) $m[1] < 24 && (int) $m[2] < 60) {
            $saat = sprintf('%02d:%02d', $m[1], $m[2]);
        } else {
            $h[] = c('Devir saati anlaşılamadı: {v}', ['v' => $s]);
        }
    }

    $kisiler = [];
    $gorulen = [];
    $siralar = [];
    $no = 0;
    foreach (array_slice($tablo, $baslik + 1) as $r) {
        $hucre = fn (string $a) => isset($sutun[$a]) ? trim((string) ($r[$sutun[$a]] ?? '')) : '';
        $k = ['ad' => mb_substr($hucre('ad'), 0, 80), 'eposta' => mb_strtolower($hucre('eposta')), 'telefon' => $hucre('telefon'), 'rol' => $hucre('rol'), 'sira' => $hucre('sira')];
        if (implode('', $k) === '') {
            continue;
        }
        $no++;
        $kim = $k['ad'] !== '' ? $k['ad'] : c('{n}. kişi satırı', ['n' => $no]);
        if ($k['ad'] === '') {
            if ($k['eposta'] === '' && $k['telefon'] === '') {
                continue; // yalnız sıra numarası ya da rol seçilip bırakılmış boş satır
            }
            $h[] = c('{kim}: ad soyad boş', ['kim' => $kim]);
        }
        if ($k['eposta'] !== '' && !filter_var($k['eposta'], FILTER_VALIDATE_EMAIL)) {
            $h[] = c('{kim}: e-posta geçersiz', ['kim' => $kim]);
        }
        $tel = taslak_telefon($k['telefon']);
        if ($tel === null) {
            $h[] = c('{kim}: telefon geçersiz', ['kim' => $kim]);
        }
        $k['telefon'] = $tel ?? '';
        $rol = sade_metin($k['rol']);
        if ($rol !== '' && !isset(TASLAK_ROL[$rol])) {
            $h[] = c('{kim}: rol anlaşılamadı', ['kim' => $kim]);
        }
        $k['rol'] = TASLAK_ROL[$rol] ?? ''; // boş: mevcut rol korunur
        $sira = null;
        if ($k['sira'] !== '') {
            if (!preg_match('/^\d{1,2}(\.0+)?$/', $k['sira']) || (int) $k['sira'] < 1) {
                $h[] = c('{kim}: sıra numarası 1, 2, 3 gibi olmalı', ['kim' => $kim]);
            } else {
                $sira = (int) $k['sira'];
                if (isset($siralar[$sira])) {
                    $h[] = c('{n} sıra numarası iki kişide yazılı', ['n' => $sira]);
                }
                $siralar[$sira] = true;
            }
        }
        $k['sira'] = $sira;
        $anahtar = $k['eposta'] !== '' ? $k['eposta'] : sade_metin($k['ad']);
        if ($anahtar !== '' && isset($gorulen[$anahtar])) {
            $h[] = c('{kim} dosyada iki kez yazılı', ['kim' => $kim]);
        }
        $gorulen[$anahtar] = true;
        $kisiler[] = $k;
    }
    if (!$kisiler) {
        $h[] = c('Dosyada hiç kişi yok');
    }
    if (count($kisiler) > 60) {
        $h[] = c('Bir ekipte en çok 60 kişi olabilir');
    }
    return ['ekip' => $ekip, 'periyot' => $periyot, 'baslangic' => $baslangic, 'saat' => $saat, 'kisiler' => $kisiler, 'hatalar' => $h];
}

/** Dosyadaki kişilerin sistemdeki karşılığı. E-posta yoksa ad yalnız bu ekibin üyeleri içinde aranır (başka ekipteki adaşla birleşmesin). */
function taslak_eslestir(array &$d, ?int $ekipId): array
{
    $uyeler = $ekipId ? sor('SELECT k.*, u.rol, u.kaynak AS uyelik_kaynagi FROM uyelikler u JOIN kisiler k ON k.id = u.kisi_id
        WHERE u.ekip_id = ? AND u.aktif = 1 AND k.aktif = 1 ORDER BY u.id', [$ekipId])->fetchAll() : [];
    $uyarilar = [];
    $bulunan = [];
    foreach ($d['kisiler'] as &$k) {
        $k['id'] = null;
        $var = $k['eposta'] !== '' ? sor('SELECT * FROM kisiler WHERE eposta = ?', [$k['eposta']])->fetch() : false;
        if ($var && !$var['aktif']) {
            $d['hatalar'][] = c('{kim}: bu e-posta kapatılmış bir hesaba ait', ['kim' => $k['ad']]);
            continue;
        }
        if (!$var) {
            $ayni = array_values(array_filter($uyeler, fn ($u) => sade_metin($u['ad']) === sade_metin($k['ad'])
                && ($k['eposta'] === '' || str_ends_with($u['eposta'], '.invalid'))));
            if (count($ayni) > 1) {
                $d['hatalar'][] = c('{kim}: ekipte bu adda birden çok kişi var; e-posta yazın', ['kim' => $k['ad']]);
                continue;
            }
            $var = $ayni[0] ?? false;
        }
        if ($var) {
            $k['id'] = (int) $var['id'];
            if (isset($bulunan[$k['id']])) {
                $d['hatalar'][] = c('{kim} dosyada iki kez yazılı', ['kim' => $k['ad']]);
            }
            $bulunan[$k['id']] = true;
        }
    }
    unset($k);
    $eksik = fn (string $a) => array_values(array_map(fn ($k) => $k['ad'], array_filter($d['kisiler'], fn ($k) => $k[$a] === '')));
    if ($l = $eksik('eposta')) {
        $uyarilar[] = c('E-postası yok (Microsoft ile girip tanınamaz, e-posta alamaz): {l}', ['l' => implode(', ', $l)]);
    }
    if ($l = $eksik('telefon')) {
        $uyarilar[] = c('Telefonu yok: {l}', ['l' => implode(', ', $l)]);
    }
    if (!array_filter($d['kisiler'], fn ($k) => $k['rol'] === 'sorumlu') && !array_filter($uyeler, fn ($u) => $u['rol'] === 'sorumlu')) {
        $uyarilar[] = c('Lider yazılmamış; ekibi yalnız yönetici düzenleyebilir');
    }
    return [$uyarilar, array_values(array_map(fn ($u) => $u['ad'], array_filter($uyeler, fn ($u) => !isset($bulunan[(int) $u['id']])))), $uyeler];
}

/**
 * Dosyadaki sıra mevcut olandan farklı mı? Farklıysa ve tarihi geçmişteyse bugünden sonraki devre kaydırılır:
 * geçmiş nöbetler değişmez. Hafta sonu ve yedek listeleri korunur.
 * Dönen: [durum 'yeni'|'degisecek'|'ayni'|'yok', yazılacak sıra|null]
 */
function taslak_sirasi(array $d, ?int $ekipId): array
{
    $sirali = array_values(array_filter($d['kisiler'], fn ($k) => $k['sira'] !== null));
    usort($sirali, fn ($a, $b) => $a['sira'] <=> $b['sira']);
    if (!$sirali) {
        return ['yok', null];
    }
    $bugun = gun_no(date('Y-m-d'));
    $pazartesi = $bugun - hafta_gunu($bugun);
    // Henüz açılmamış kişilerin yerine geçici (eksi) numara.
    $liste = array_map(fn ($k, $n) => $k['id'] ?? -($n + 1), $sirali, array_keys($sirali));
    $yeni = ['id' => PHP_INT_MAX, 'ekip' => $ekipId ?? 0, 'baslangic' => $d['baslangic'] ?? gun_tarih($pazartesi), 'saat' => $d['saat'],
        'periyot' => $d['periyot'], 'kisiler' => $liste, 'haftaSonu' => null, 'yedek' => null];

    $son = $ekipId ? sor('SELECT * FROM siralar WHERE ekip_id = ? ORDER BY id DESC LIMIT 1', [$ekipId])->fetch() : false;
    if (!$son) {
        return ['yeni', $yeni];
    }
    $son = sira_satiri($son);
    $m = motor_modeli(date('Y-m-d'));
    if ($son['periyot'] === $yeni['periyot'] && $son['saat'] === $yeni['saat']) {
        // Tarih boş bırakılmışsa aynı kişilerin aynı döngüsü "değişmedi" sayılır.
        $dongu = false;
        for ($i = 0; $i < count($son['kisiler']); $i++) {
            $dongu = $dongu || array_merge(array_slice($son['kisiler'], $i), array_slice($son['kisiler'], 0, $i)) === $liste;
        }
        $ayni = $d['baslangic'] === null && $dongu;
        if (!$ayni && $d['baslangic'] !== null) {
            // Yalnız dosyadaki sıra olsaydı bugünden itibaren aynı kişiler mi çıkardı?
            $dene = $m;
            $dene['siralar'] = [['haftaSonu' => $son['haftaSonu'], 'yedek' => $son['yedek']] + $yeni];
            $ayni = true;
            $ilk = max($bugun, gun_no($yeni['baslangic']));
            for ($g = $ilk; $ayni && $g < $ilk + 120; $g++) {
                $ayni = (rota($m, $ekipId, $g)['asil'] ?? null) === (rota($dene, $ekipId, $g)['asil'] ?? null);
            }
        }
        if ($ayni) {
            return ['ayni', null];
        }
    }
    $bas = gun_no($yeni['baslangic']);
    if ($bas < $bugun) {
        $atla = intdiv($bugun - $bas + $yeni['periyot'] - 1, $yeni['periyot']);
        $bas += $atla * $yeni['periyot'];
        $n = $atla % count($liste);
        $yeni['kisiler'] = array_merge(array_slice($liste, $n), array_slice($liste, 0, $n));
        $yeni['baslangic'] = gun_tarih($bas);
    }
    // Mevcut hafta sonu ve yedek listeleri, kaldıkları yerden sürecek biçimde döndürülür.
    $uyeVeyaDosyada = array_flip(array_merge($m['ekipUyeleri'][$ekipId] ?? [], $liste));
    foreach (['haftaSonu' => [5, 'asil'], 'yedek' => [null, 'yedek']] as $ad => [$gunu, $rol]) {
        $eski = array_values(array_filter($son[$ad] ?? [], fn ($id) => isset($uyeVeyaDosyada[$id])));
        if (!$eski) {
            continue;
        }
        $g = $bas;
        while ($gunu === null ? hafta_gunu($g) > 4 : hafta_gunu($g) !== $gunu) {
            $g++;
        }
        $i = array_search(rota($m, $ekipId, $g)[$rol] ?? null, $eski, true);
        $yeni[$ad] = $i ? array_merge(array_slice($eski, $i), array_slice($eski, 0, $i)) : $eski;
    }
    return ['degisecek', $yeni];
}

function taslak(array $g, array $ben, bool $uygula): array
{
    $veri = base64_decode((string) ($g['veri'] ?? ''), true);
    if ($veri === false || $veri === '' || strlen($veri) > 2 * 1048576) {
        hata('Dosya 2 MB’tan küçük olmalı');
    }
    $d = taslak_oku(str_starts_with($veri, 'PK') ? tablo_xlsx($veri) : tablo_csv($veri));
    if ($uygula) {
        vt()->exec('BEGIN IMMEDIATE');
    }
    $ayniAdli = array_values(array_filter(sor('SELECT id, ad FROM ekipler WHERE aktif = 1')->fetchAll(),
        fn ($e) => sade_metin($e['ad']) === sade_metin($d['ekip']['ad'])));
    if (count($ayniAdli) > 1) {
        $d['hatalar'][] = c('Sistemde bu adda birden çok ekip var');
    }
    $ekipId = count($ayniAdli) === 1 ? (int) $ayniAdli[0]['id'] : null;
    [$uyarilar, $dosyadaYok, $uyeler] = taslak_eslestir($d, $ekipId);
    [$siraDurumu, $sira] = $d['hatalar'] ? ['yok', null] : taslak_sirasi($d, $ekipId);
    if ($siraDurumu === 'yok' && !$d['hatalar']) {
        $uyarilar[] = $ekipId ? c('Sıra numarası yazılmamış; mevcut nöbet sırası değişmez') : c('Sıra numarası yazılmamış; nöbet sırası kurulmaz');
    }

    $sonuc = [
        'ekipAdi' => $d['ekip']['ad'], 'yeniEkip' => $ekipId === null, 'hatalar' => array_slice($d['hatalar'], 0, 20), 'uyarilar' => $uyarilar,
        'kisiler' => array_map(fn ($k) => ['ad' => $k['ad'], 'rol' => $k['rol'], 'sira' => $k['sira'], 'yeni' => $k['id'] === null], array_slice($d['kisiler'], 0, 60)),
        'sira' => $sira ? ['periyot' => $sira['periyot'], 'baslangic' => $sira['baslangic'], 'saat' => $sira['saat']] : null,
        'siraDurumu' => $siraDurumu, 'dosyadaYok' => $dosyadaYok,
    ];
    if (!$uygula) {
        return $sonuc;
    }
    if ($d['hatalar']) {
        hata($d['hatalar'][0]);
    }

    // Boş bırakılan ekip alanları var olanı silmez.
    $alanlar = array_filter(['ad' => $d['ekip']['ad'], 'sistemler' => $d['ekip']['sistemler'], 'notu' => $d['ekip']['notu'], 'eposta' => $d['ekip']['eposta'],
        'ust_ad' => $d['ekip']['ustAd'], 'ust_telefon' => $d['ekip']['ustTelefon']], fn ($v) => $v !== '');
    if ($ekipId) {
        sor('UPDATE ekipler SET ' . implode(' = ?, ', array_keys($alanlar)) . ' = ? WHERE id = ?', [...array_values($alanlar), $ekipId]);
    } else {
        $renk = RENKLER[(int) sor('SELECT COUNT(*) FROM ekipler')->fetchColumn() % count(RENKLER)];
        $ekipId = ekle('ekipler', $alanlar + ['renk' => $renk, 'olusturma_zamani' => simdi()]);
    }

    $gecici = [];
    $n = 0;
    $siradakiler = array_values(array_filter($d['kisiler'], fn ($k) => $k['sira'] !== null));
    usort($siradakiler, fn ($a, $b) => $a['sira'] <=> $b['sira']);
    foreach ($d['kisiler'] as $k) {
        $id = $k['id'];
        if ($id === null) {
            $id = ekle('kisiler', ['ad' => $k['ad'], 'eposta' => $k['eposta'] !== '' ? $k['eposta'] : 'kisi-' . bin2hex(random_bytes(8)) . '@yok.invalid',
                'telefon' => $k['telefon'], 'olusturma_zamani' => simdi()]);
        } else {
            $var = sor('SELECT * FROM kisiler WHERE id = ?', [$id])->fetch();
            // Dizinden gelen kişinin adı dizinde yönetilir. E-posta yalnız yer tutucuysa doldurulur.
            sor('UPDATE kisiler SET ad = ?, telefon = ?, eposta = ? WHERE id = ?', [
                $var['dizin_kimligi'] !== null ? $var['ad'] : $k['ad'],
                $k['telefon'] !== '' ? $k['telefon'] : $var['telefon'],
                $k['eposta'] !== '' && str_ends_with($var['eposta'], '.invalid') ? $k['eposta'] : $var['eposta'],
                $id,
            ]);
        }
        $eski = sor('SELECT * FROM uyelikler WHERE ekip_id = ? AND kisi_id = ?', [$ekipId, $id])->fetch();
        if (!$eski) {
            ekle('uyelikler', ['ekip_id' => $ekipId, 'kisi_id' => $id, 'rol' => $k['rol'] ?: 'uye', 'olusturma_zamani' => simdi()]);
        } elseif (!$eski['aktif']) {
            sor("UPDATE uyelikler SET aktif = 1, rol = ?, kaynak = 'elle' WHERE id = ?", [$k['rol'] ?: 'uye', $eski['id']]);
        } elseif ($k['rol'] !== '' && $eski['kaynak'] !== 'dizin') {
            sor('UPDATE uyelikler SET rol = ? WHERE id = ?', [$k['rol'], $eski['id']]);
        }
        foreach ($siradakiler as $i => $s) {
            if ($s['sira'] === $k['sira'] && $k['sira'] !== null) {
                $gecici[-($i + 1)] = $id;
            }
        }
        $n++;
    }
    if ($sira) {
        $coz = fn (?array $l) => $l === null ? null : array_map(fn ($id) => $id < 0 ? $gecici[$id] : $id, $l);
        $json = fn (?array $l) => $l === null ? null : json_encode($l);
        ekle('siralar', ['ekip_id' => $ekipId, 'baslangic_tarihi' => $sira['baslangic'], 'devir_saati' => $sira['saat'], 'kisi_sirasi' => $json($coz($sira['kisiler'])),
            'periyot_gun' => $sira['periyot'], 'haftasonu_sirasi' => $json($coz($sira['haftaSonu'])), 'yedek_sirasi' => $json($coz($sira['yedek'])),
            'yapan_id' => $ben['id'], 'olusturma_zamani' => simdi()]);
    }
    defter((int) $ben['id'], 'taslak_yukle', ['ekip' => $ekipId, 'ad' => $d['ekip']['ad'], 'adet' => $n]);
    vt()->exec('COMMIT');
    return $sonuc + ['yazildi' => true, 'ekip' => $ekipId];
}
