<?php
// Takvim aboneliği (ICS), salt okunur API, CSV dışa aktarma ve Excel/CSV içe aktarma.
declare(strict_types=1);

// ---- takvim aboneliği ----

function ics_metin(string $s): string
{
    return str_replace(["\\", ';', ',', "\r\n", "\n"], ["\\\\", '\;', '\,', '\n', '\n'], $s);
}

function ics_satir(string $s): string
{
    // 75 bayttan uzun satır, UTF-8 harfi bölünmeden katlanır.
    $parcalar = [];
    while (strlen($s) > 73) {
        $p = mb_strcut($s, 0, 73, 'UTF-8');
        $parcalar[] = $p;
        $s = substr($s, strlen($p));
    }
    $parcalar[] = $s;
    return implode("\r\n ", $parcalar) . "\r\n";
}

/** Kişinin nöbetli günleri: ardışık günler tek etkinlik. */
function takvim_metni(array $kisi): string
{
    $m = motor_modeli(date('Y-m-d', strtotime('-15 days')));
    $kisiId = (int) $kisi['id'];
    $dil = ($kisi['dil'] ?? '') ?: ayar('dil', 'tr');
    $bugun = gun_no(date('Y-m-d'));
    $cikti = ics_satir('BEGIN:VCALENDAR') . ics_satir('VERSION:2.0') . ics_satir('PRODID:-//Nobetto//TR') . ics_satir('CALSCALE:GREGORIAN')
        . ics_satir('X-WR-CALNAME:' . ics_metin(c('{kurum} nöbet', ['kurum' => ayar('kurum_adi', 'Nobetto')], $dil))) . ics_satir('REFRESH-INTERVAL;VALUE=DURATION:PT6H') . ics_satir('X-PUBLISHED-TTL:PT6H');
    foreach (sor('SELECT e.id, e.ad FROM uyelikler u JOIN ekipler e ON e.id = u.ekip_id WHERE u.kisi_id = ? AND u.aktif = 1 AND e.aktif = 1', [$kisiId])->fetchAll() as $e) {
        $bas = null;
        for ($g = $bugun - 14; $g <= $bugun + 121; $g++) {
            $benim = $g <= $bugun + 120 && nobet($m, (int) $e['id'], gun_tarih($g))['asil'] === $kisiId;
            if ($benim && $bas === null) {
                $bas = $g;
            } elseif (!$benim && $bas !== null) {
                $cikti .= ics_satir('BEGIN:VEVENT') . ics_satir('UID:nobet-' . $e['id'] . '-' . $kisiId . '-' . $bas . '@nobetto')
                    . ics_satir('DTSTAMP:' . gmdate('Ymd\THis\Z')) . ics_satir('DTSTART;VALUE=DATE:' . gmdate('Ymd', $bas * 86400))
                    . ics_satir('DTEND;VALUE=DATE:' . gmdate('Ymd', $g * 86400)) . ics_satir('SUMMARY:' . ics_metin(c('Nöbet: {ekip}', ['ekip' => $e['ad']], $dil)))
                    . ics_satir('TRANSP:TRANSPARENT') . ics_satir('END:VEVENT');
                $bas = null;
            }
        }
    }
    foreach ($m['degisiklikler'] as $d) {
        if ($d['kisi'] === $kisiId && $d['basSaat']) {
            $gun = str_replace('-', '', $d['baslangic']);
            $cikti .= ics_satir('BEGIN:VEVENT') . ics_satir('UID:saat-' . $d['id'] . '@nobetto') . ics_satir('DTSTAMP:' . gmdate('Ymd\THis\Z'))
                . ics_satir('DTSTART:' . gmdate('Ymd\THis\Z', strtotime($d['baslangic'] . ' ' . $d['basSaat'])))
                . ics_satir('DTEND:' . gmdate('Ymd\THis\Z', strtotime($d['baslangic'] . ' ' . $d['sonSaat'])))
                . ics_satir('SUMMARY:' . ics_metin(c('Nöbet (birkaç saat)', [], $dil))) . ics_satir('END:VEVENT');
        }
    }
    return $cikti . ics_satir('END:VCALENDAR');
}

// ---- salt okunur API ----

function nobet_listesi(?string $ekipSuzgeci, string $tarih): array
{
    $m = motor_modeli($tarih);
    $kisi = [];
    foreach (sor('SELECT id, ad, eposta, telefon FROM kisiler WHERE aktif = 1') as $k) {
        $kisi[(int) $k['id']] = ['ad' => $k['ad'], 'telefon' => $k['telefon'], 'eposta' => str_ends_with($k['eposta'], '.invalid') ? '' : $k['eposta']];
    }
    $liste = [];
    foreach (sor('SELECT * FROM ekipler WHERE aktif = 1 ORDER BY id') as $e) {
        if ($ekipSuzgeci !== null && $ekipSuzgeci !== (string) $e['id'] && mb_strtolower($ekipSuzgeci) !== mb_strtolower($e['ad'])
            && !in_array(mb_strtolower($ekipSuzgeci), array_map(fn ($x) => mb_strtolower(trim($x)), explode(',', $e['sistemler'])), true)) {
            continue;
        }
        $n = nobet($m, (int) $e['id'], $tarih);
        $liste[] = ['ekip' => $e['ad'], 'sistemler' => array_values(array_filter(array_map('trim', explode(',', $e['sistemler'])))),
            'tarih' => $tarih, 'nobetci' => $kisi[$n['asil']] ?? null, 'yedek' => $kisi[$n['yedek']] ?? null];
    }
    return $liste;
}

// ---- CSV ----

/** Tablo programında formül sayılacak hücreler etkisizleştirilir. */
function csv_hucre(string $v): string
{
    if ($v !== '' && strpbrk($v[0], "=+-@\t\r") !== false && !preg_match('/^\+?[\d ()-]+$/', $v)) {
        $v = "'" . $v;
    }
    return '"' . str_replace('"', '""', $v) . '"';
}

function csv_yaz(array $satirlar): string
{
    // UTF-8 BOM + noktalı virgül: Türkçe Excel doğrudan açar.
    return "\xEF\xBB\xBF" . implode("\r\n", array_map(fn ($s) => implode(';', array_map(fn ($h) => csv_hucre((string) $h), $s)), $satirlar)) . "\r\n";
}

function cizelge_csv(array $ekipler, string $ilk, string $son): string
{
    $m = motor_modeli($ilk);
    $m['simdi'] = ['tarih' => '2000-01-01', 'saat' => '00:00'];
    $kisi = [];
    foreach (sor('SELECT id, ad, eposta, telefon FROM kisiler') as $k) {
        $kisi[(int) $k['id']] = $k;
    }
    $ad = sor('SELECT id, ad FROM ekipler')->fetchAll(PDO::FETCH_KEY_PAIR);
    $tatil = sor('SELECT tarih, ad FROM tatiller WHERE aktif = 1')->fetchAll(PDO::FETCH_KEY_PAIR);
    $s = [array_map(fn ($b) => c($b), ['Tarih', 'Ekip', 'Nöbetçi', 'Telefon', 'E-posta', 'Yedek', 'Tatil'])];
    for ($g = gun_no($ilk); $g <= gun_no($son); $g++) {
        $t = gun_tarih($g);
        foreach ($ekipler as $e) {
            $n = nobet($m, $e, $t);
            $k = $kisi[$n['asil']] ?? null;
            $s[] = [$t, $ad[$e] ?? '', $k['ad'] ?? '', $k['telefon'] ?? '', $k && !str_ends_with($k['eposta'], '.invalid') ? $k['eposta'] : '', $kisi[$n['yedek']]['ad'] ?? '', $tatil[$t] ?? ''];
        }
    }
    return csv_yaz($s);
}

// ---- içe aktarma ----

function sade_metin(string $s): string
{
    $s = strtr(mb_strtolower(str_replace(['İ', 'I'], ['i', 'ı'], trim($s))), ['ç' => 'c', 'ğ' => 'g', 'ı' => 'i', 'ö' => 'o', 'ş' => 's', 'ü' => 'u']);
    return preg_replace('/[^a-z0-9]+/', '', $s) ?? '';
}

function tablo_csv(string $veri): array
{
    if (str_starts_with($veri, "\xEF\xBB\xBF")) {
        $veri = substr($veri, 3);
    }
    if (!mb_check_encoding($veri, 'UTF-8')) {
        $veri = mb_convert_encoding($veri, 'UTF-8', 'ISO-8859-9'); // Excel'in Türkçe CSV'si
    }
    $ilk = strtok($veri, "\n") ?: '';
    $ayrac = substr_count($ilk, ';') >= substr_count($ilk, ',') ? ';' : ',';
    if (substr_count($ilk, "\t") > substr_count($ilk, $ayrac)) {
        $ayrac = "\t";
    }
    $f = fopen('php://temp', 'r+');
    fwrite($f, $veri);
    rewind($f);
    $s = [];
    while (($r = fgetcsv($f, 0, $ayrac, '"', '')) !== false && count($s) < 3000) {
        $s[] = array_map(fn ($h) => trim((string) $h), $r);
    }
    fclose($f);
    return $s;
}

/** İlk sayfayı okur. Yalnız metin ve sayılar; formüller değil sonuçları alınır. */
function tablo_xlsx(string $veri): array
{
    if (!class_exists('ZipArchive')) {
        hata('Sunucuda PHP zip eklentisi yok; dosyayı Excel’de CSV olarak kaydedip yükleyin');
    }
    $gecici = tempnam(sys_get_temp_dir(), 'nbt');
    file_put_contents($gecici, $veri);
    $z = new ZipArchive();
    if ($z->open($gecici) !== true) {
        unlink($gecici);
        hata('Excel dosyası açılamadı');
    }
    $oku = function (string $ad) use ($z): ?SimpleXMLElement {
        $b = $z->statName($ad);
        if (!$b || $b['size'] > 8 * 1048576) {
            return null;
        }
        $x = simplexml_load_string((string) $z->getFromName($ad), SimpleXMLElement::class, LIBXML_NONET);
        return $x ?: null;
    };
    $metinler = [];
    if ($p = $oku('xl/sharedStrings.xml')) {
        foreach ($p->si as $si) {
            $t = (string) $si->t;
            foreach ($si->r as $r) {
                $t .= (string) $r->t;
            }
            $metinler[] = $t;
        }
    }
    $sayfa = $oku('xl/worksheets/sheet1.xml');
    $z->close();
    unlink($gecici);
    if (!$sayfa) {
        hata('Excel dosyasında ilk sayfa okunamadı');
    }
    $s = [];
    foreach ($sayfa->sheetData->row as $row) {
        $satir = [];
        foreach ($row->c as $c) {
            preg_match('/^[A-Z]+/', (string) $c['r'], $m);
            $sutun = 0;
            foreach (str_split($m[0] ?? 'A') as $h) {
                $sutun = $sutun * 26 + (ord($h) - 64);
            }
            if ($sutun > 100) {
                continue;
            }
            $tur = (string) $c['t'];
            $v = $tur === 's' ? ($metinler[(int) $c->v] ?? '') : ($tur === 'inlineStr' ? (string) $c->is->t : (string) $c->v);
            $satir[$sutun - 1] = trim($v);
        }
        if ($satir) {
            $dolu = [];
            for ($i = 0; $i <= max(array_keys($satir)); $i++) {
                $dolu[] = $satir[$i] ?? '';
            }
            $s[] = $dolu;
        }
        if (count($s) >= 3000) {
            break;
        }
    }
    return $s;
}

function tarih_coz(string $s): ?string
{
    $s = trim($s);
    if (preg_match('/^(\d{4})-(\d{1,2})-(\d{1,2})/', $s, $m)) {
        [$y, $a, $g] = [(int) $m[1], (int) $m[2], (int) $m[3]];
    } elseif (preg_match('~^(\d{1,2})[./-](\d{1,2})[./-](\d{2,4})~', $s, $m)) {
        [$g, $a, $y] = [(int) $m[1], (int) $m[2], (int) $m[3] < 100 ? 2000 + (int) $m[3] : (int) $m[3]];
    } elseif (preg_match('/^\d{5}(\.\d+)?$/', $s) && (float) $s > 40000 && (float) $s < 60000) {
        return gmdate('Y-m-d', (int) (((float) $s - 25569) * 86400)); // Excel gün sayısı
    } else {
        return null;
    }
    return checkdate($a, $g, $y) ? sprintf('%04d-%02d-%02d', $y, $a, $g) : null;
}

const SUTUN_ADLARI = [
    'ekip' => ['ekip', 'takim', 'team', 'departman', 'grup', 'birim'],
    'tarih' => ['tarih', 'date', 'baslangic', 'baslangictarihi', 'start', 'gun', 'ilkgun'],
    'bitis' => ['bitis', 'bitistarihi', 'end', 'songun'],
    'ad' => ['ad', 'adsoyad', 'adisoyadi', 'nobetci', 'name', 'personel', 'kisi', 'person', 'oncall'],
    'telefon' => ['telefon', 'tel', 'gsm', 'phone', 'mobile', 'cep', 'ceptelefonu'],
    'eposta' => ['eposta', 'email', 'mail', 'epostaadresi'],
];

/**
 * İki düzeni tanır: (1) satır başına kayıt: ekip, tarih, [bitiş], ad, [telefon], [e-posta]
 * (2) tablo: ilk sütun tarih, diğer sütun başlıkları ekip adı, hücrelerde kişi adı.
 * Dönen: [{ekipAdi, ad, eposta, telefon, bas, son, satir}] ve okunamayan satırlar.
 */
function tablo_coz(array $s, string $varsayilanEkip, array $ekipAdlari): array
{
    // Başlık satırı: ilk 5 satırdan, tanınan sütun içeren ilki.
    $baslik = null;
    foreach (array_slice($s, 0, 5, true) as $n => $r) {
        $sade = array_map('sade_metin', $r);
        if (array_intersect($sade, SUTUN_ADLARI['tarih'])) {
            $baslik = $n;
            break;
        }
    }
    if ($baslik === null) {
        hata('Başlık satırında “Tarih” sütunu bulunamadı');
    }
    $sutun = [];
    foreach ($s[$baslik] as $i => $h) {
        foreach (SUTUN_ADLARI as $alan => $adlar) {
            if (!isset($sutun[$alan]) && in_array(sade_metin($h), $adlar, true)) {
                $sutun[$alan] = $i;
            }
        }
    }
    $matris = [];
    if (!isset($sutun['ad'])) {
        foreach ($s[$baslik] as $i => $h) {
            if (isset($ekipAdlari[sade_metin($h)])) {
                $matris[$i] = $h;
            }
        }
        if (!$matris) {
            hata('“Nöbetçi” sütunu ya da ekip adlarıyla aynı sütun başlığı bulunamadı');
        }
    }
    $kayit = [];
    $okunamayan = [];
    foreach (array_slice($s, $baslik + 1, null, true) as $n => $r) {
        if (!array_filter($r, fn ($h) => $h !== '')) {
            continue;
        }
        $hucre = $r[$sutun['tarih']] ?? '';
        $aralik = preg_split('/\s+(?:-|–|—)\s+/u', $hucre);
        $bas = tarih_coz($aralik[0]);
        $son = isset($sutun['bitis']) && ($r[$sutun['bitis']] ?? '') !== '' ? tarih_coz($r[$sutun['bitis']]) : (isset($aralik[1]) ? tarih_coz($aralik[1]) : $bas);
        if (!$bas || !$son || $son < $bas || gun_no($son) - gun_no($bas) > 92) {
            $okunamayan[] = ['satir' => $n + 1, 'neden' => c('tarih okunamadı: {h}', ['h' => mb_substr($hucre, 0, 40)])];
            continue;
        }
        $girdiler = $matris
            ? array_map(fn ($i) => ['ekipAdi' => $matris[$i], 'ad' => $r[$i] ?? '', 'telefon' => '', 'eposta' => ''], array_keys($matris))
            : [['ekipAdi' => isset($sutun['ekip']) ? ($r[$sutun['ekip']] ?? '') : $varsayilanEkip, 'ad' => $r[$sutun['ad']] ?? '',
                'telefon' => isset($sutun['telefon']) ? ($r[$sutun['telefon']] ?? '') : '', 'eposta' => isset($sutun['eposta']) ? mb_strtolower($r[$sutun['eposta']] ?? '') : '']];
        foreach ($girdiler as $g) {
            if ($g['ad'] === '' || $g['ad'] === '-') {
                continue;
            }
            $kayit[] = $g + ['bas' => $bas, 'son' => $son, 'satir' => $n + 1];
        }
    }
    return [$kayit, $okunamayan];
}

/**
 * Dosyayı okuyup eşler; $uygula ise yazar. Aktarım rotasyonu değiştirmez, günleri "elle yazılmış" olarak işler.
 */
function aktar(array $g, array $ben, bool $uygula): array
{
    $veri = base64_decode((string) ($g['veri'] ?? ''), true);
    if ($veri === false || $veri === '' || strlen($veri) > 2 * 1048576) {
        hata('Dosya 2 MB’tan küçük olmalı');
    }
    $tablo = str_starts_with($veri, "PK") ? tablo_xlsx($veri) : tablo_csv($veri);
    $izinli = $ben['yonetici'] ? null : yonettigi((int) $ben['id']);
    if ($izinli === []) {
        hata('Aktarım için ekip lideri ya da yönetici olmalısınız', 403);
    }
    $ekipAdlari = [];
    foreach (sor('SELECT id, ad FROM ekipler WHERE aktif = 1') as $e) {
        $ekipAdlari[sade_metin($e['ad'])] = (int) $e['id'];
    }
    $varsayilan = '';
    if (!empty($g['ekip'])) {
        $varsayilan = (string) sor('SELECT ad FROM ekipler WHERE id = ? AND aktif = 1', [sayi($g, 'ekip')])->fetchColumn();
    }
    [$kayitlar, $okunamayan] = tablo_coz($tablo, $varsayilan, $ekipAdlari);

    $eposta = [];
    $adlar = [];
    foreach (sor('SELECT id, ad, eposta FROM kisiler WHERE aktif = 1') as $k) {
        $eposta[mb_strtolower($k['eposta'])] = (int) $k['id'];
        $adlar[sade_metin($k['ad'])][] = (int) $k['id'];
    }
    $satirlar = [];
    foreach ($kayitlar as $k) {
        $ekip = $ekipAdlari[sade_metin($k['ekipAdi'])] ?? null;
        $neden = '';
        if (!$ekip) {
            $neden = 'ekip bulunamadı';
        } elseif ($izinli !== null && !in_array($ekip, $izinli, true)) {
            $neden = 'bu ekip için yetkiniz yok';
        }
        $kisi = null;
        if ($k['eposta'] !== '' && isset($eposta[$k['eposta']])) {
            $kisi = $eposta[$k['eposta']];
        } else {
            $ayni = $adlar[sade_metin($k['ad'])] ?? [];
            if (count($ayni) > 1 && $ekip) {
                $ayni = array_values(array_filter($ayni, fn ($id) => uye_mi($ekip, $id)));
            }
            if (count($ayni) === 1) {
                $kisi = $ayni[0];
            } elseif (count($ayni) > 1) {
                $neden = 'aynı adda birden çok kişi; e-posta sütunu ekleyin';
            }
        }
        if ($k['eposta'] !== '' && !filter_var($k['eposta'], FILTER_VALIDATE_EMAIL)) {
            $neden = 'e-posta geçersiz';
        }
        // Lider, başka yöneticinin ya da ekibin kişisini aktarımla ekibine alabilir ama bilgisini değiştiremez.
        $satirlar[] = ['satir' => $k['satir'], 'ekip' => $ekip, 'ekipAdi' => $k['ekipAdi'], 'kisi' => $kisi, 'ad' => mb_substr($k['ad'], 0, 80),
            'eposta' => $k['eposta'], 'telefon' => mb_substr($k['telefon'], 0, 30), 'bas' => $k['bas'], 'son' => $k['son'], 'neden' => $neden];
    }
    $uygun = array_values(array_filter($satirlar, fn ($s) => $s['neden'] === ''));
    $yeni = array_unique(array_map(fn ($s) => sade_metin($s['ad']), array_filter($uygun, fn ($s) => !$s['kisi'])));
    $ozet = ['toplam' => count($satirlar), 'uygun' => count($uygun), 'yeniKisi' => count($yeni), 'okunamayan' => array_slice($okunamayan, 0, 20)];
    if (!$uygula) {
        return $ozet + ['satirlar' => array_slice($satirlar, 0, 200)];
    }

    vt()->exec('BEGIN IMMEDIATE');
    $yeniler = [];
    $uyelik = [];
    // Aynı ekip + kişi için ardışık günler tek kayıt olur.
    usort($uygun, fn ($a, $b) => [$a['ekip'], $a['bas']] <=> [$b['ekip'], $b['bas']]);
    $birlesik = [];
    foreach ($uygun as $s) {
        $kisi = $s['kisi'];
        if (!$kisi) {
            $anahtar = $s['eposta'] !== '' ? $s['eposta'] : sade_metin($s['ad']);
            $kisi = $yeniler[$anahtar] ??= ekle('kisiler', ['ad' => $s['ad'], 'eposta' => $s['eposta'] !== '' ? $s['eposta'] : 'kisi-' . bin2hex(random_bytes(8)) . '@yok.invalid',
                'telefon' => preg_match('/^[0-9+() \-]{3,30}$/', $s['telefon']) ? $s['telefon'] : '', 'olusturma_zamani' => simdi()]);
        }
        if (empty($uyelik[$s['ekip']][$kisi])) {
            sor("INSERT INTO uyelikler (ekip_id, kisi_id, olusturma_zamani) VALUES (?, ?, ?)
                 ON CONFLICT (ekip_id, kisi_id) DO UPDATE SET aktif = 1, rol = CASE WHEN aktif = 1 THEN rol ELSE 'uye' END", [$s['ekip'], $kisi, simdi()]);
            $uyelik[$s['ekip']][$kisi] = true;
        }
        $son = count($birlesik) - 1;
        if ($son >= 0 && $birlesik[$son]['ekip'] === $s['ekip'] && $birlesik[$son]['kisi'] === $kisi && gun_no($s['bas']) <= gun_no($birlesik[$son]['son']) + 1) {
            $birlesik[$son]['son'] = max($birlesik[$son]['son'], $s['son']);
        } else {
            $birlesik[] = ['ekip' => $s['ekip'], 'kisi' => $kisi, 'bas' => $s['bas'], 'son' => $s['son']];
        }
    }
    foreach ($birlesik as $b) {
        ekle('degisiklikler', ['ekip_id' => $b['ekip'], 'kisi_id' => $b['kisi'], 'baslangic_tarihi' => $b['bas'], 'bitis_tarihi' => $b['son'],
            'yapan_id' => $ben['id'], 'olusturma_zamani' => simdi(), 'kaynak' => 'aktarim']);
    }
    foreach (array_keys($uyelik) as $ekip) {
        defter((int) $ben['id'], 'aktarim', ['ekip' => $ekip, 'kayit' => count(array_filter($birlesik, fn ($b) => $b['ekip'] === $ekip))]);
    }
    vt()->exec('COMMIT');
    return $ozet + ['yazilan' => count($birlesik)];
}
