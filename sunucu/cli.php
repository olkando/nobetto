<?php
// Komut satırı araçlarının ortak başlangıcı.
declare(strict_types=1);

if (PHP_SAPI !== 'cli') {
    http_response_code(404);
    exit;
}
// root ile çalışırsa veritabanı root'a ait olur ve web sunucusu yazamaz.
if (function_exists('posix_geteuid') && posix_geteuid() === 0) {
    fwrite(STDERR, "root ile çalıştırmayın; web sunucusunun kullanıcısıyla çalıştırın (örnek: sudo -u www-data php ...).\n");
    exit(1);
}
require_once __DIR__ . '/vt.php';
