<?php
// Çalışırken güvenli yedek: veri/yedek/nobetto-YYYYAAGG-SSDD.sqlite
// Kullanım: php sunucu/yedek.php [hedef klasör]
declare(strict_types=1);

require __DIR__ . '/cli.php';

umask(0077);
$klasor = $argv[1] ?? vt_klasoru() . '/yedek';
if (!is_dir($klasor) && !mkdir($klasor, 0700, true)) {
    fwrite(STDERR, "Yedek klasörü açılamadı: $klasor\n");
    exit(1);
}
vt(); // veritabanı yoksa şemasıyla oluşur
$hedef = $klasor . '/nobetto-' . date('Ymd-Hi') . '.sqlite';
$kaynak = new SQLite3(vt_klasoru() . '/nobetto.sqlite');
$kaynak->busyTimeout(5000);
$kopya = new SQLite3($hedef);
if (!$kaynak->backup($kopya)) {
    fwrite(STDERR, "Yedek alınamadı\n");
    exit(1);
}
echo $hedef, "\n";
