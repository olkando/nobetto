<?php
// Zamanlanmış işlerin tek girişi. 10 dakikada bir çalıştırın: php sunucu/gorev.php
// Yarınki nöbeti hatırlatır, çakışmayı lidere bildirir, Teams'e günün listesini yazar,
// bekleyen e-postaları gönderir, günde bir kez dizin eşitlemesi ve yedek alır.
declare(strict_types=1);

require __DIR__ . '/cli.php';
require __DIR__ . '/motor.php';
require __DIR__ . '/posta.php';
require __DIR__ . '/o365.php';

/** Günde bir: aynı iş aynı gün ikinci kez yapılmaz. */
function bugun_ilk_kez(string $is): bool
{
    if (ayar('gorev_' . $is) === date('Y-m-d')) {
        return false;
    }
    ayar_yaz('gorev_' . $is, date('Y-m-d'));
    return true;
}

function ekip_listesi(): array
{
    return sor('SELECT id, ad FROM ekipler WHERE aktif = 1 ORDER BY id')->fetchAll();
}

function hatirlatmalar(): int
{
    $m = motor_modeli(date('Y-m-d', strtotime('-1 day')));
    $bugun = date('Y-m-d');
    $yarin = date('Y-m-d', strtotime('+1 day'));
    $n = 0;
    foreach (ekip_listesi() as $e) {
        $y = nobet($m, (int) $e['id'], $yarin)['asil'];
        if ($y && $y !== nobet($m, (int) $e['id'], $bugun)['asil']) {
            kisiye_bildir($y, "hatirlat:{$e['id']}:$yarin:$y", 'hatirlatma', ['Yarın nöbet sizde: {ekip}', ['ekip' => $e['ad']]], ['{ekip} nöbeti {tarih} günü sizde başlıyor.', ['ekip' => $e['ad'], 'tarih' => $yarin]]);
            $n++;
        }
    }
    return $n;
}

function cakismalar(): void
{
    $m = motor_modeli(date('Y-m-d'));
    foreach (ekip_listesi() as $e) {
        for ($i = 0; $i < 7; $i++) {
            $t = date('Y-m-d', strtotime("+$i day"));
            $k = nobet($m, (int) $e['id'], $t)['asil'];
            if (!$k || !yok_mu($m, $k, $t)) {
                continue;
            }
            $ad = (string) sor('SELECT ad FROM kisiler WHERE id = ?', [$k])->fetchColumn();
            foreach (sor("SELECT kisi_id FROM uyelikler WHERE ekip_id = ? AND aktif = 1 AND rol IN ('sorumlu','vekil')", [$e['id']])->fetchAll(PDO::FETCH_COLUMN) as $l) {
                kisiye_bildir((int) $l, "cakisma:{$e['id']}:$k:$t:$l", 'cakisma', ['Nöbette çakışma: {ekip}', ['ekip' => $e['ad']]], ['{ad} {tarih} günü için “yok” olarak işaretli ama nöbette görünüyor. Yerine birini yazın.', ['ad' => $ad, 'tarih' => $t]]);
            }
            break; // ekip başına en yakın gün yeter
        }
    }
}

function teams_mesaji(): void
{
    $m = motor_modeli(date('Y-m-d'));
    $satirlar = [];
    foreach (ekip_listesi() as $e) {
        $k = nobet($m, (int) $e['id'], date('Y-m-d'))['asil'];
        $kisi = $k ? sor('SELECT ad, telefon FROM kisiler WHERE id = ?', [$k])->fetch() : null;
        $satirlar[] = $e['ad'] . ': ' . ($kisi ? trim($kisi['ad'] . ' ' . $kisi['telefon']) : c('nöbetçi yok', [], ayar('dil', 'tr')));
    }
    if (!$satirlar) {
        return;
    }
    $baslik = c('{kurum} · {tarih} nöbetçileri', ['kurum' => ayar('kurum_adi', 'Nobetto'), 'tarih' => date('d.m.Y')], ayar('dil', 'tr'));
    // Hem eski "Incoming Webhook" hem Teams iş akışı (Workflows) adresi için uyarlamalı kart.
    $govde = json_encode(['type' => 'message', 'attachments' => [['contentType' => 'application/vnd.microsoft.card.adaptive', 'content' => [
        '$schema' => 'http://adaptivecards.io/schemas/adaptive-card.json', 'type' => 'AdaptiveCard', 'version' => '1.4',
        'body' => array_merge([['type' => 'TextBlock', 'weight' => 'Bolder', 'size' => 'Medium', 'text' => $baslik, 'wrap' => true]],
            array_map(fn ($s) => ['type' => 'TextBlock', 'text' => $s, 'wrap' => true, 'spacing' => 'Small'], $satirlar)),
    ]]]], JSON_UNESCAPED_UNICODE);
    $c = curl_init(ayar('teams_adresi'));
    curl_setopt_array($c, [CURLOPT_POSTFIELDS => $govde, CURLOPT_HTTPHEADER => ['Content-Type: application/json'], CURLOPT_RETURNTRANSFER => true, CURLOPT_TIMEOUT => 20]);
    if ($vekil = getenv('NOBETTO_PROXY')) {
        curl_setopt($c, CURLOPT_PROXY, $vekil);
    }
    curl_exec($c);
    $kod = (int) curl_getinfo($c, CURLINFO_RESPONSE_CODE);
    if ($kod < 200 || $kod >= 300) {
        throw new RuntimeException('Teams yanıtı: HTTP ' . $kod);
    }
}

function yedek_al(): void
{
    $klasor = vt_klasoru() . '/yedek';
    if (!is_dir($klasor) && !mkdir($klasor, 0700, true)) {
        return;
    }
    $kaynak = new SQLite3(vt_klasoru() . '/nobetto.sqlite');
    $kaynak->busyTimeout(5000);
    $kopya = new SQLite3($klasor . '/nobetto-' . date('Ymd') . '.sqlite');
    $kaynak->backup($kopya);
}

umask(0077);
vt();
$saat = date('H:i');
$rapor = [];
$dene = function (string $ad, callable $is) use (&$rapor) {
    try {
        $rapor[$ad] = $is() ?? 'tamam';
    } catch (Throwable $x) {
        $rapor[$ad] = 'HATA ' . $x->getMessage();
        fwrite(STDERR, "$ad: {$x->getMessage()}\n");
    }
};
if (posta_hazir()) {
    if ($saat >= ayar('hatirlatma_saati', '17:00') && bugun_ilk_kez('hatirlat')) {
        $dene('hatirlatma', 'hatirlatmalar');
    }
    $dene('cakisma', 'cakismalar');
}
if (ayar('teams_acik') === '1' && ayar('teams_adresi') !== '' && $saat >= ayar('teams_saati', '09:00') && bugun_ilk_kez('teams')) {
    $dene('teams', 'teams_mesaji');
}
if ($saat >= '02:00' && bugun_ilk_kez('gece')) {
    $dene('yedek', 'yedek_al');
    if (o365_hazir()) {
        $dene('dizin', function () {
            $s = dizin_esitle();
            defter(null, 'dizin_esitle_zamanli', $s);
        });
    }
}
$dene('posta', function () {
    $s = kuyruk_gonder();
    return $s['gonderildi'] . ' gönderildi, ' . $s['hata'] . ' hata';
});
ayar_yaz('son_gorev', date('Y-m-d H:i'));
echo date('Y-m-d H:i'), ' ', json_encode($rapor, JSON_UNESCAPED_UNICODE), "\n";
