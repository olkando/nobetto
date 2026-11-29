<?php
// Kurum ayarları, görseller, tatil, rapor, geçmiş. api.php'nin yetki yardımcılarını kullanır.
declare(strict_types=1);

const GORSEL_ADLARI = ['logo', 'paylasim'];
const GORSEL_TURLERI = [IMAGETYPE_PNG => ['png', 'image/png'], IMAGETYPE_JPEG => ['jpg', 'image/jpeg'], IMAGETYPE_WEBP => ['webp', 'image/webp']];

function gorsel_dosyasi(string $ad): ?array
{
    if (!in_array($ad, GORSEL_ADLARI, true)) {
        return null;
    }
    foreach (GORSEL_TURLERI as [$uzanti, $tur]) {
        $d = vt_klasoru() . '/gorsel/' . $ad . '.' . $uzanti;
        if (is_file($d)) {
            return [$d, $tur];
        }
    }
    return null;
}

/** Tarayıcıya gösterilecek kurum bilgisi (giriş yapmadan da gerekir). */
function kurum_bilgisi(): array
{
    $adres = fn (string $ad) => ($g = gorsel_dosyasi($ad)) ? 'api.php?is=gorsel&ad=' . $ad . '&v=' . filemtime($g[0]) : null;
    return [
        'ad' => ayar('kurum_adi', 'Nobetto'), 'saatDilimi' => ayar('saat_dilimi', 'Europe/Istanbul'), 'dil' => ayar('dil', 'tr'),
        'destekMetni' => ayar('destek_metni'), 'destekTelefon' => ayar('destek_telefon'), 'logo' => $adres('logo'),
    ];
}

function kurum_ayarlari(): array
{
    return kurum_bilgisi() + [
        'siteAdresi' => ayar('site_adresi'), 'aramaGorunur' => ayar('arama_gorunur') === '1',
        'paylasimBaslik' => ayar('paylasim_baslik'), 'paylasimAciklama' => ayar('paylasim_aciklama'),
        'paylasimGorseli' => ($g = gorsel_dosyasi('paylasim')) ? 'api.php?is=gorsel&ad=paylasim&v=' . filemtime($g[0]) : null,
        'bildirimAcik' => ayar('bildirim_acik') === '1', 'smtpSunucu' => ayar('smtp_sunucu'), 'smtpPort' => (int) ayar('smtp_port', '587'),
        'smtpGuvenlik' => ayar('smtp_guvenlik', 'starttls'), 'smtpKullanici' => ayar('smtp_kullanici'), 'smtpParolaVar' => ayar('smtp_parola') !== '',
        'smtpGonderen' => ayar('smtp_gonderen'), 'hatirlatmaSaati' => ayar('hatirlatma_saati', '17:00'),
        'teamsAcik' => ayar('teams_acik') === '1', 'teamsAdresiVar' => ayar('teams_adresi') !== '', 'teamsSaati' => ayar('teams_saati', '09:00'),
        'apiAnahtariVar' => ayar('api_ozeti') !== '', 'panoAnahtariVar' => ayar('pano_ozeti') !== '',
        'sonGorev' => ayar('son_gorev'),
        'bekleyenPosta' => (int) sor("SELECT COUNT(*) FROM bildirimler WHERE durum = 'bekliyor'")->fetchColumn(),
        'hataliPosta' => (string) (sor("SELECT hata FROM bildirimler WHERE hata IS NOT NULL AND durum <> 'gonderildi' ORDER BY id DESC LIMIT 1")->fetchColumn() ?: ''),
    ];
}

function adres_al(array $g, string $ad, bool $yalnizHttps = false): string
{
    $v = rtrim(metin($g, $ad, 500, false), '/');
    if ($v !== '' && !preg_match($yalnizHttps ? '~^https://[^\s<>"]+$~' : '~^https?://[^\s<>"]+$~', $v)) {
        hata('Adres https:// ile başlamalı');
    }
    return $v;
}

function kurum_kaydet(array $g, int $benId): void
{
    $dilim = metin($g, 'saatDilimi', 60);
    if (!in_array($dilim, DateTimeZone::listIdentifiers(), true)) {
        hata('Geçersiz saat dilimi');
    }
    $dil = metin($g, 'dil', 2);
    if (!in_array($dil, ['tr', 'en'], true)) {
        hata('Geçersiz dil');
    }
    foreach ([
        'kurum_adi' => metin($g, 'ad', 60), 'saat_dilimi' => $dilim, 'dil' => $dil,
        'destek_metni' => metin($g, 'destekMetni', 300, false), 'destek_telefon' => metin($g, 'destekTelefon', 30, false),
        'site_adresi' => adres_al($g, 'siteAdresi'), 'arama_gorunur' => ($g['aramaGorunur'] ?? false) === true ? '1' : '0',
        'paylasim_baslik' => metin($g, 'paylasimBaslik', 90, false), 'paylasim_aciklama' => metin($g, 'paylasimAciklama', 200, false),
    ] as $a => $d) {
        ayar_yaz($a, $d);
    }
    defter($benId, 'kurum_kaydet', []);
}

function gorsel_yukle(array $g, int $benId): void
{
    $ad = metin($g, 'ad', 12);
    if (!in_array($ad, GORSEL_ADLARI, true)) {
        hata('Geçersiz görsel');
    }
    $klasor = vt_klasoru() . '/gorsel';
    if (!is_dir($klasor) && !mkdir($klasor, 0700, true)) {
        hata('Görsel klasörü açılamadı', 500);
    }
    if (($g['sil'] ?? false) === true) {
        foreach (glob($klasor . '/' . $ad . '.*') as $d) {
            rename($d, $klasor . '/eski-' . date('Ymd-His') . '-' . basename($d)); // hiçbir şey silinmez
        }
        defter($benId, 'gorsel_kaldir', ['ad' => $ad]);
        return;
    }
    $veri = base64_decode((string) ($g['veri'] ?? ''), true);
    if ($veri === false || $veri === '' || strlen($veri) > 1048576) {
        hata('Görsel 1 MB’tan küçük olmalı');
    }
    $b = @getimagesizefromstring($veri);
    if (!$b || !isset(GORSEL_TURLERI[$b[2]]) || $b[0] > 4096 || $b[1] > 4096) {
        hata('PNG, JPG ya da WebP yükleyin'); // SVG kabul edilmez: içinde betik taşıyabilir
    }
    foreach (glob($klasor . '/' . $ad . '.*') as $d) {
        rename($d, $klasor . '/eski-' . date('Ymd-His') . '-' . basename($d));
    }
    umask(0077);
    file_put_contents($klasor . '/' . $ad . '.' . GORSEL_TURLERI[$b[2]][0], $veri, LOCK_EX);
    defter($benId, 'gorsel_yukle', ['ad' => $ad]);
}

function bildirim_ayarla(array $g, int $benId): void
{
    $guvenlik = metin($g, 'smtpGuvenlik', 10);
    if (!in_array($guvenlik, ['starttls', 'ssl', 'yok'], true)) {
        hata('Geçersiz güvenlik türü');
    }
    $port = $g['smtpPort'] ?? 0;
    if (!is_int($port) || $port < 1 || $port > 65535) {
        hata('Geçersiz port');
    }
    $sunucu = metin($g, 'smtpSunucu', 200, false);
    if ($sunucu !== '' && !preg_match('/^[a-z0-9.\-]+$/i', $sunucu)) {
        hata('Geçersiz SMTP sunucusu');
    }
    $gonderen = metin($g, 'smtpGonderen', 160, false);
    if ($gonderen !== '' && !filter_var($gonderen, FILTER_VALIDATE_EMAIL)) {
        hata('Gönderen adresi geçersiz');
    }
    $acik = ($g['bildirimAcik'] ?? false) === true;
    if ($acik && ($sunucu === '' || $gonderen === '')) {
        hata('Bildirimi açmak için SMTP sunucusu ve gönderen adresi gerekli');
    }
    $teams = metin($g, 'teamsAdresi', 600, false);
    if ($teams !== '' && !preg_match('~^https://[^\s<>"]+$~', $teams)) {
        hata('Teams adresi https:// ile başlamalı');
    }
    $teamsAcik = ($g['teamsAcik'] ?? false) === true;
    if ($teamsAcik && $teams === '' && ayar('teams_adresi') === '') {
        hata('Teams mesajı için kanal adresi gerekli');
    }
    foreach (['smtp_sunucu' => $sunucu, 'smtp_port' => (string) $port, 'smtp_guvenlik' => $guvenlik, 'smtp_kullanici' => metin($g, 'smtpKullanici', 200, false),
        'smtp_gonderen' => $gonderen, 'bildirim_acik' => $acik ? '1' : '0', 'hatirlatma_saati' => saat_al($g, 'hatirlatmaSaati'),
        'teams_acik' => $teamsAcik ? '1' : '0', 'teams_saati' => saat_al($g, 'teamsSaati')] as $a => $d) {
        ayar_yaz($a, $d);
    }
    // Parola ve kanal adresi yalnız yenisi yazılırsa değişir; tarayıcıya geri gönderilmez.
    $parola = metin($g, 'smtpParola', 300, false);
    if ($parola !== '') {
        ayar_yaz('smtp_parola', $parola);
    }
    if ($teams !== '') {
        ayar_yaz('teams_adresi', $teams);
    }
    defter($benId, 'bildirim_ayarla', ['acik' => $acik, 'teams' => $teamsAcik]);
}

function tarih_araligi_al(array $g, string $ilkAd, string $sonAd, int $enGun = 31): array
{
    $ilk = tarih_al($g, $ilkAd);
    $son = tarih_al($g, $sonAd);
    if ($son < $ilk || gun_no($son) - gun_no($ilk) >= $enGun) {
        hata('Tarih aralığı geçersiz');
    }
    return [$ilk, $son];
}

function kisi_adi(int $id): string
{
    return (string) sor('SELECT ad FROM kisiler WHERE id = ?', [$id])->fetchColumn();
}

// ---- rapor ve geçmiş ----

/** Aylık nöbet dökümü: kişi başına gün, hafta sonu, tatil ve birkaç saatlik devir sayısı. */
function rapor(string $ay, array $ekipler): array
{
    if (!preg_match('/^\d{4}-(0[1-9]|1[0-2])$/', $ay)) {
        hata('Geçersiz ay');
    }
    $ilk = $ay . '-01';
    $son = date('Y-m-t', strtotime($ilk));
    $m = motor_modeli($ilk);
    $m['simdi'] = ['tarih' => '2000-01-01', 'saat' => '00:00']; // geçmiş dökümde "şu an" kuralı yok
    $tatil = array_flip(sor('SELECT tarih FROM tatiller WHERE aktif = 1 AND tarih BETWEEN ? AND ?', [$ilk, $son])->fetchAll(PDO::FETCH_COLUMN));
    $satirlar = [];
    foreach ($ekipler as $ekip) {
        $say = [];
        $bos = 0;
        $al = function (int $k) use (&$say) {
            $say[$k] ??= ['gun' => 0, 'haftaSonu' => 0, 'tatil' => 0, 'saatlik' => 0];
        };
        for ($g = gun_no($ilk); $g <= gun_no($son); $g++) {
            $t = gun_tarih($g);
            $k = nobet($m, $ekip, $t)['asil'];
            if ($k === null) {
                $bos++;
            } else {
                $al($k);
                $say[$k]['gun']++;
                $say[$k]['haftaSonu'] += (int) (hafta_gunu($g) > 4);
                $say[$k]['tatil'] += (int) isset($tatil[$t]);
            }
            $s = gun_degisikligi($m, $ekip, $t, true);
            if ($s) {
                $al($s['kisi']);
                $say[$s['kisi']]['saatlik']++;
            }
        }
        foreach ($say as $k => $v) {
            $satirlar[] = ['ekip' => $ekip, 'kisi' => $k, 'ad' => kisi_adi($k)] + $v;
        }
        if ($bos) {
            $satirlar[] = ['ekip' => $ekip, 'kisi' => null, 'ad' => null, 'gun' => $bos, 'haftaSonu' => 0, 'tatil' => 0, 'saatlik' => 0];
        }
    }
    return ['ay' => $ay, 'satirlar' => $satirlar];
}

/** Değişiklik geçmişi. $ekipler null ise (yönetici) hepsi. */
function gecmis(?array $ekipler, int $once): array
{
    $liste = [];
    $s = sor('SELECT o.*, k.ad AS kim FROM olay_defteri o LEFT JOIN kisiler k ON k.id = o.kisi_id WHERE o.id < ? ORDER BY o.id DESC LIMIT 2000', [$once ?: PHP_INT_MAX]);
    foreach ($s as $r) {
        $a = json_decode($r['ayrinti'], true) ?: [];
        // Lider yalnız kendi ekiplerinin kayıtlarını görür.
        $ekip = (int) ($a['ekip'] ?? 0);
        if ($ekipler !== null && (!$ekip || !in_array($ekip, $ekipler, true))) {
            continue;
        }
        unset($a['eposta'], $a['kod']);
        foreach (['kisi', 'yerine', 'hedef'] as $alan) {
            if (!empty($a[$alan]) && is_int($a[$alan])) {
                $a[$alan . 'Adi'] = kisi_adi($a[$alan]);
            }
        }
        if ($ekip) {
            $a['ekipAdi'] = (string) sor('SELECT ad FROM ekipler WHERE id = ?', [$ekip])->fetchColumn();
        }
        $liste[] = ['id' => (int) $r['id'], 'zaman' => $r['zaman'], 'kim' => $r['kim'], 'islem' => $r['islem'], 'ayrinti' => $a];
        if (count($liste) >= 60) {
            break;
        }
    }
    return $liste;
}
