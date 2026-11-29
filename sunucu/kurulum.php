<?php
// İlk yönetici için tek kullanımlık kurulum bağlantısı (48 saat). Yalnız komut satırından.
// Kullanım: php sunucu/kurulum.php https://nobet.sirket.com   (web sunucusu kullanıcısıyla çalıştırın)
declare(strict_types=1);

if (PHP_SAPI !== 'cli') {
    http_response_code(404);
    exit;
}
require __DIR__ . '/cli.php';

if ((int) sor('SELECT COUNT(*) FROM kisiler WHERE yonetici = 1 AND aktif = 1')->fetchColumn() > 0) {
    echo "Yönetici hesabı zaten var.\n";
    exit(1);
}
$adres = rtrim($argv[1] ?? '', '/');
if (!preg_match('~^https?://~', $adres)) {
    echo "Sitenin adresini verin: php sunucu/kurulum.php https://nobet.sirket.com\n";
    exit(1);
}
echo $adres . '/#davet=' . davet_uret(null, 'kurulum', 48, null) . "\n";
