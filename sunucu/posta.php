<?php
// E-posta: ayarlanan SMTP sunucusuyla gönderim ve gönderim kuyruğu. Dış kitaplık yok.
declare(strict_types=1);

function posta_hazir(): bool
{
    return ayar('bildirim_acik') === '1' && ayar('smtp_sunucu') !== '' && ayar('smtp_gonderen') !== '';
}

/** Başlık enjeksiyonuna karşı: satır sonu ve denetim karakterleri atılır. */
function tek_satir(string $s): string
{
    return trim(preg_replace('/[\x00-\x1F\x7F]+/u', ' ', $s) ?? '');
}

function smtp_oku($s): array
{
    $metin = '';
    while (($satir = fgets($s, 2048)) !== false) {
        $metin .= $satir;
        if (strlen($satir) < 4 || $satir[3] === ' ') {
            break;
        }
    }
    return [(int) substr($metin, 0, 3), trim($metin)];
}

function smtp_komut($s, string $komut, array $beklenen, string $ad): string
{
    if ($komut !== '') {
        fwrite($s, $komut . "\r\n");
    }
    [$kod, $metin] = smtp_oku($s);
    if (!in_array($kod, $beklenen, true)) {
        // Parola içeren komut hata iletisine yazılmaz; yalnız adım adı ve sunucu yanıtı.
        throw new RuntimeException('SMTP ' . $ad . ': ' . mb_substr($metin ?: 'yanıt yok', 0, 160));
    }
    return $metin;
}

function smtp_gonder(string $alici, string $konu, string $govde): void
{
    $sunucu = ayar('smtp_sunucu');
    $port = (int) ayar('smtp_port', '587');
    $guvenlik = ayar('smtp_guvenlik', 'starttls');
    $gonderen = tek_satir(ayar('smtp_gonderen'));
    $alici = tek_satir($alici);
    if (!filter_var($alici, FILTER_VALIDATE_EMAIL) || !filter_var($gonderen, FILTER_VALIDATE_EMAIL)) {
        throw new RuntimeException(c('Geçersiz e-posta adresi'));
    }
    $s = @stream_socket_client(($guvenlik === 'ssl' ? 'ssl://' : 'tcp://') . $sunucu . ':' . $port, $no, $hata, 12);
    if (!$s) {
        throw new RuntimeException(c('SMTP sunucusuna bağlanılamadı: {h}', ['h' => mb_substr((string) $hata, 0, 120)]));
    }
    stream_set_timeout($s, 15);
    try {
        $ben = preg_replace('/[^a-z0-9.-]/i', '', substr(strrchr($gonderen, '@') ?: '@nobetto', 1)) ?: 'nobetto';
        smtp_komut($s, '', [220], 'karşılama');
        $ozellik = smtp_komut($s, 'EHLO ' . $ben, [250], 'EHLO');
        if ($guvenlik === 'starttls') {
            smtp_komut($s, 'STARTTLS', [220], 'STARTTLS');
            if (!stream_socket_enable_crypto($s, true, STREAM_CRYPTO_METHOD_TLS_CLIENT)) {
                throw new RuntimeException(c('SMTP: TLS kurulamadı (sertifikayı denetleyin)'));
            }
            $ozellik = smtp_komut($s, 'EHLO ' . $ben, [250], 'EHLO');
        }
        $kullanici = ayar('smtp_kullanici');
        if ($kullanici !== '') {
            if (stripos($ozellik, 'AUTH') !== false && stripos($ozellik, 'PLAIN') !== false) {
                smtp_komut($s, 'AUTH PLAIN ' . base64_encode("\0" . $kullanici . "\0" . ayar('smtp_parola')), [235], 'oturum açma');
            } else {
                smtp_komut($s, 'AUTH LOGIN', [334], 'oturum açma');
                smtp_komut($s, base64_encode($kullanici), [334], 'oturum açma');
                smtp_komut($s, base64_encode(ayar('smtp_parola')), [235], 'oturum açma');
            }
        }
        smtp_komut($s, 'MAIL FROM:<' . $gonderen . '>', [250], 'gönderen');
        smtp_komut($s, 'RCPT TO:<' . $alici . '>', [250, 251], 'alıcı');
        smtp_komut($s, 'DATA', [354], 'içerik');
        $kod = fn (string $m) => '=?UTF-8?B?' . base64_encode($m) . '?=';
        $ileti = 'Date: ' . date('r') . "\r\n"
            . 'From: ' . $kod(tek_satir(ayar('kurum_adi', 'Nobetto'))) . ' <' . $gonderen . ">\r\n"
            . 'To: <' . $alici . ">\r\n"
            . 'Subject: ' . $kod(tek_satir($konu)) . "\r\n"
            . 'Message-ID: <' . bin2hex(random_bytes(12)) . '@' . $ben . ">\r\n"
            . "MIME-Version: 1.0\r\nContent-Type: text/plain; charset=UTF-8\r\nContent-Transfer-Encoding: base64\r\nAuto-Submitted: auto-generated\r\n\r\n"
            . chunk_split(base64_encode($govde), 76, "\r\n");
        smtp_komut($s, $ileti . '.', [250], 'gönderim');
        fwrite($s, "QUIT\r\n");
    } finally {
        fclose($s);
    }
}

/** Kuyruğa ekler. Aynı anahtar ikinci kez eklenmez. */
function bildirim_ekle(string $anahtar, string $tur, ?int $kisiId, string $alici, string $konu, string $govde): void
{
    if (!posta_hazir() || str_ends_with($alici, '.invalid') || !filter_var($alici, FILTER_VALIDATE_EMAIL)) {
        return;
    }
    sor('INSERT OR IGNORE INTO bildirimler (anahtar, tur, kisi_id, alici, konu, govde, olusturma_zamani) VALUES (?, ?, ?, ?, ?, ?, ?)',
        [$anahtar, $tur, $kisiId, $alici, $konu, $govde, simdi()]);
}

/**
 * Kişiye bildirim (kendisi kapatmadıysa), kendi dilinde.
 * $konu ve her gövde satırı: [metin, değerler]
 */
function kisiye_bildir(int $kisiId, string $anahtar, string $tur, array $konu, array ...$satirlar): void
{
    $k = sor('SELECT id, eposta, bildirim, dil FROM kisiler WHERE id = ? AND aktif = 1', [$kisiId])->fetch();
    if (!$k || !$k['bildirim']) {
        return;
    }
    $dil = $k['dil'] ?: ayar('dil', 'tr');
    $yaz = fn (array $s) => c($s[0], $s[1] ?? [], $dil);
    $alt = ayar('site_adresi');
    bildirim_ekle($anahtar, $tur, $kisiId, $k['eposta'], $yaz($konu), implode("\n", array_map($yaz, $satirlar)) . ($alt !== '' ? "\n\n" . $alt : ''));
}

/** Bekleyenleri gönderir; üç kez başarısız olan 'hata' olarak kalır (silinmez). */
function kuyruk_gonder(int $en = 50): array
{
    $s = ['gonderildi' => 0, 'hata' => 0];
    if (!posta_hazir()) {
        return $s;
    }
    foreach (sor("SELECT * FROM bildirimler WHERE durum = 'bekliyor' ORDER BY id LIMIT " . $en)->fetchAll() as $b) {
        try {
            smtp_gonder($b['alici'], $b['konu'], $b['govde']);
            sor("UPDATE bildirimler SET durum = 'gonderildi', gonderim_zamani = ?, deneme = deneme + 1 WHERE id = ?", [simdi(), $b['id']]);
            $s['gonderildi']++;
        } catch (Throwable $x) {
            sor("UPDATE bildirimler SET deneme = deneme + 1, hata = ?, durum = CASE WHEN deneme >= 2 THEN 'hata' ELSE 'bekliyor' END WHERE id = ?",
                [mb_substr($x->getMessage(), 0, 200), $b['id']]);
            $s['hata']++;
        }
    }
    return $s;
}
