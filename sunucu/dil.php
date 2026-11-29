<?php
// Sunucunun yazdığı metinlerin dili. Anahtar Türkçe metnin kendisidir; İngilizcesi dil-en.php'de.
declare(strict_types=1);

/** İsteğin dili (ekrandaki iletiler, CSV başlıkları). */
function dil_kur(?string $kod): void
{
    if ($kod === 'tr' || $kod === 'en') {
        $GLOBALS['nobetto_dil'] = $kod;
    }
}

function dil_su_an(): string
{
    return $GLOBALS['nobetto_dil'] ?? 'tr';
}

/** c('{ad} yok', ['ad' => 'Ali']); $dil verilirse o dilde (e-posta alıcısının dili gibi). */
function c(string $metin, array $degerler = [], ?string $dil = null): string
{
    static $en = null;
    if (($dil ?? dil_su_an()) === 'en') {
        $en ??= require __DIR__ . '/dil-en.php';
        $metin = $en[$metin] ?? $metin;
    }
    foreach ($degerler as $a => $d) {
        $metin = str_replace('{' . $a . '}', (string) $d, $metin);
    }
    return $metin;
}
