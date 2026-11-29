<?php
// Dizin eşitlemesi (zamanlanmış görev): dizinde kapatılan hesabın oturumu düşer, kurallı ekipler güncellenir.
// Kullanım: php sunucu/esitle.php
declare(strict_types=1);

require __DIR__ . '/cli.php';
require __DIR__ . '/o365.php';

if (!o365_hazir()) {
    echo "Microsoft ile giriş açık değil; yapılacak iş yok.\n";
    exit(0);
}
try {
    $s = dizin_esitle();
    defter(null, 'dizin_esitle_zamanli', $s);
    echo date('Y-m-d H:i'), " eklenen={$s['eklenen']} cikarilan={$s['cikarilan']} atlanan=", count($s['atlanan']), "\n";
} catch (Throwable $x) {
    fwrite(STDERR, 'Eşitleme yapılamadı: ' . $x->getMessage() . "\n");
    exit(1);
}
