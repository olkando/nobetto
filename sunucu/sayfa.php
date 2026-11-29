<?php
// Ana sayfa: kurum adı, logo, paylaşım (OpenGraph) bilgisi sunucuda yazılır; önizleme botları betik çalıştırmaz.
declare(strict_types=1);

require __DIR__ . '/vt.php';
require __DIR__ . '/ozellik.php';

function sayfa_goster(string $sablonDosyasi): void
{
    $ad = 'Nobetto';
    $gorunur = false;
    $ek = '';
    $simge = "data:image/svg+xml,%3Csvg xmlns='http://www.w3.org/2000/svg' viewBox='0 0 32 32'%3E%3Crect width='32' height='32' rx='11' fill='%230e0e10'/%3E%3Ccircle cx='16' cy='16' r='6' fill='none' stroke='%23fff' stroke-width='3'/%3E%3C/svg%3E";
    $e = fn (string $s) => htmlspecialchars($s, ENT_QUOTES | ENT_SUBSTITUTE, 'UTF-8');
    $dil = 'tr';
    $dokunma = 'simge-192.png';
    try {
        $ad = ayar('kurum_adi', 'Nobetto');
        $dil = ayar('dil', 'tr');
        $gorunur = ayar('arama_gorunur') === '1';
        $baslik = ayar('paylasim_baslik') ?: $ad . ($dil === 'en' ? ' · Who is on call?' : ' · Kim nöbette?');
        $aciklama = ayar('paylasim_aciklama') ?: ($dil === 'en' ? 'Today’s on-call person for every team, in one place.' : 'Her ekibin bugünkü nöbetçisi tek ekranda.');
        $kok = ayar('site_adresi');
        $ek = '<meta name="description" content="' . $e($aciklama) . '">' . "\n"
            . '<meta property="og:type" content="website">' . "\n"
            . '<meta property="og:title" content="' . $e($baslik) . '">' . "\n"
            . '<meta property="og:description" content="' . $e($aciklama) . '">' . "\n"
            . '<meta property="og:site_name" content="' . $e($ad) . '">' . "\n";
        if ($kok !== '') {
            $ek .= '<meta property="og:url" content="' . $e($kok . '/') . '">' . "\n";
            $g = gorsel_dosyasi('paylasim') ?? gorsel_dosyasi('logo');
            if ($g) {
                $hangi = gorsel_dosyasi('paylasim') ? 'paylasim' : 'logo';
                $url = $kok . '/api.php?is=gorsel&ad=' . $hangi . '&v=' . filemtime($g[0]);
                $ek .= '<meta property="og:image" content="' . $e($url) . '">' . "\n" . '<meta name="twitter:card" content="summary_large_image">' . "\n";
            }
        }
        if ($logo = gorsel_dosyasi('logo')) {
            $simge = $dokunma = 'api.php?is=gorsel&ad=logo&v=' . filemtime($logo[0]);
        }
    } catch (Throwable $x) {
        error_log('nobetto sayfa: ' . $x->getMessage());
    }
    header('Content-Type: text/html; charset=utf-8');
    header('Cache-Control: no-cache');
    header('X-Content-Type-Options: nosniff');
    header('Referrer-Policy: same-origin');
    // Sayfa yalnız kendi sunucusundan beslenir.
    header("Content-Security-Policy: default-src 'self'; style-src 'self' 'unsafe-inline'; img-src 'self' data:; object-src 'none'; base-uri 'none'; form-action 'self'; frame-ancestors 'none'");
    if (!$gorunur) {
        header('X-Robots-Tag: noindex, nofollow');
    }
    echo strtr((string) file_get_contents($sablonDosyasi), [
        '{{DIL}}' => $e($dil), '{{BASLIK}}' => $e($baslik ?? $ad), '{{ROBOTS}}' => $gorunur ? 'index,follow' : 'noindex,nofollow',
        '{{EK}}' => $ek, '{{SIMGE}}' => $e($simge), '{{DOKUNMA}}' => $e($dokunma), '{{AD}}' => $e($ad),
    ]);
}
