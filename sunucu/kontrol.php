<?php
// Kurulum denetimi (Linux ve Windows). Her satır TAMAM ya da SORUN; sorun varsa çıkış kodu 1.
// Kullanım: php sunucu/kontrol.php https://nobet.sirket.com
// Bu dosya eski PHP'de de okunabilsin diye yeni sözdizimi kullanmaz.

if (PHP_SAPI !== 'cli') {
    http_response_code(404);
    exit;
}

$sorun = 0;
function satir($tamam, $ne, $cozum = '')
{
    global $sorun;
    echo ($tamam ? 'TAMAM  ' : 'SORUN  ') . $ne . PHP_EOL;
    if (!$tamam) {
        $sorun++;
        if ($cozum !== '') {
            echo '       -> ' . $cozum . PHP_EOL;
        }
    }
}

satir(PHP_VERSION_ID >= 80100, 'PHP ' . PHP_VERSION . ' (en az 8.1)', 'PHP sürümünü yükseltin.');
if (PHP_VERSION_ID < 80100) {
    exit(1);
}
$eksik = false;
foreach (['pdo_sqlite', 'sqlite3', 'curl', 'mbstring', 'openssl'] as $e) {
    $var = extension_loaded($e);
    $eksik = $eksik || !$var;
    satir($var, 'PHP eklentisi: ' . $e, 'php.ini içinde eklentiyi açın (' . (php_ini_loaded_file() ?: 'php.ini bulunamadı') . ').');
}
if ($eksik) {
    exit(1);
}
foreach (['zip', 'simplexml'] as $e) {
    if (!extension_loaded($e)) {
        echo 'UYARI  PHP eklentisi yok: ' . $e . ' (yalnız Excel .xlsx aktarımı için; CSV çalışır)' . PHP_EOL;
    }
}
$v = SQLite3::version()['versionString'];
satir(version_compare($v, '3.24', '>='), 'SQLite ' . $v . ' (en az 3.24)', 'PHP ile gelen SQLite kitaplığını güncelleyin.');

require __DIR__ . '/cli.php';

try {
    vt();
    $deneme = vt_klasoru() . '/.yazma-denemesi';
    $yazildi = @file_put_contents($deneme, 'x') === 1;
    if ($yazildi) {
        unlink($deneme);
    }
    satir($yazildi, 'Veri klasörü yazılabilir: ' . vt_klasoru(), 'Klasöre yazma izni verin.');
} catch (Throwable $x) {
    satir(false, 'Veritabanı açılamadı: ' . $x->getMessage(), 'veri klasörünün izinlerini denetleyin.');
}

function cek($url)
{
    $c = curl_init($url);
    curl_setopt_array($c, [CURLOPT_RETURNTRANSFER => true, CURLOPT_TIMEOUT => 15, CURLOPT_CONNECTTIMEOUT => 8, CURLOPT_FOLLOWLOCATION => false]);
    if (($vekil = getenv('NOBETTO_PROXY')) && !preg_match('~^https?://(localhost|127\.)~', $url) && strpos($url, 'microsoft') !== false) {
        curl_setopt($c, CURLOPT_PROXY, $vekil);
    }
    $govde = curl_exec($c);
    return [(int) curl_getinfo($c, CURLINFO_RESPONSE_CODE), is_string($govde) ? $govde : '', curl_error($c)];
}

// Microsoft ile giriş açık değilse erişememek kurulumu engellemez.
$microsoftAcik = false;
try {
    $microsoftAcik = ayar('o365_acik') === '1';
} catch (Throwable $x) {
}
foreach ([
    'login.microsoftonline.com' => 'https://login.microsoftonline.com/common/v2.0/.well-known/openid-configuration',
    'graph.microsoft.com' => 'https://graph.microsoft.com/v1.0/$metadata',
] as $ad => $url) {
    [$kod, , $hata] = cek($url);
    $ne = 'Microsoft erişimi: ' . $ad . ($kod === 200 ? '' : ' (' . ($hata ?: 'HTTP ' . $kod) . ')');
    if ($kod !== 200 && !$microsoftAcik) {
        echo 'UYARI  ' . $ne . ' (Microsoft ile giriş kullanacaksanız gerekir)' . PHP_EOL;
        continue;
    }
    satir($kod === 200, $ne, 'Güvenlik duvarında 443 çıkışına izin verin. Vekil sunucu varsa NOBETTO_PROXY tanımlayın. Sertifika hatasıysa curl.cainfo ayarlayın.');
}
try {
    $son = ayar('son_gorev');
    echo $son !== '' ? 'TAMAM  Zamanlanmış görev en son ' . $son . ' tarihinde çalışmış' . PHP_EOL
        : 'UYARI  Zamanlanmış görev (gorev.php) henüz hiç çalışmamış' . PHP_EOL;
} catch (Throwable $x) {
}

$site = rtrim($argv[1] ?? '', '/');
if (!preg_match('~^https?://~', $site)) {
    echo PHP_EOL . 'Web tarafını da denetlemek için adresi verin: php sunucu/kontrol.php https://nobet.sirket.com' . PHP_EOL;
    exit($sorun ? 1 : 0);
}
satir(strpos($site, 'https://') === 0, 'Adres HTTPS', 'Parolalar açık gitmesin ve Microsoft ile giriş çalışsın diye HTTPS gerekir.');

[$kod, $govde, $hata] = cek($site . '/');
if ($kod === 0 && stripos($hata, 'SSL') !== false) {
    satir(false, 'Site sertifikası bu sunucuda tanınmıyor (' . $hata . ')',
        'Şirketin kök sertifikasını sunucuya ekleyin ve sertifikanın bu adres için olduğunu denetleyin. Web denetimi atlandı.');
    echo PHP_EOL . $sorun . ' sorun var.' . PHP_EOL;
    exit(1);
}
satir($kod === 200 && strpos($govde, 'id="kok"') !== false, 'Ana sayfa açılıyor' . ($kod === 200 ? '' : ' (' . ($hata ?: 'HTTP ' . $kod) . ')'),
    'Site kökü "public" klasörü olmalı, index.php varsayılan belge olmalı ve PHP çalışmalı.');

[$kod, $govde] = cek($site . '/api.php?is=giris_bilgisi');
satir($kod === 200 && strpos($govde, '"tamam":true') !== false, 'PHP web üzerinden çalışıyor ve veritabanını açıyor' . ($kod === 200 ? '' : ' (HTTP ' . $kod . ')'),
    'PHP web sunucusuna tanımlı mı, web sunucusunun veri klasörüne yazma izni var mı, PHP hata günlüğü ne diyor?');

[$kod, $govde] = cek($site . '/api.php?is=durum');
satir($kod === 401 && strpos($govde, '"hata"') !== false, 'Uygulamanın hata yanıtları olduğu gibi iletiliyor',
    'IIS ise web.config içindeki httpErrors existingResponse="PassThrough" ayarı geçerli olmalı.');

foreach (['/sunucu/vt.php', '/veri/nobetto.sqlite', '/../veri/nobetto.sqlite'] as $yol) {
    [$kod, $govde] = cek($site . $yol);
    if ($kod === 200 && (strpos($govde, 'SQLite format') === 0 || strpos($govde, '<?php') !== false)) {
        satir(false, 'AÇIKTA: ' . $yol . ' web\'den indirilebiliyor', 'Site kökünü "public" klasörüne alın; sunucu ve veri yayınlanmamalı.');
    }
}
if (!$sorun) {
    satir(true, 'Veritabanı ve sunucu kodu web\'den erişilemiyor');
}

echo PHP_EOL . ($sorun ? $sorun . ' sorun var.' : 'Kurulum hazır.') . PHP_EOL;
exit($sorun ? 1 : 0);
