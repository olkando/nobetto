<?php
// Nobetto API. Kayıt ve YETKİ sunucuda. Nöbet hesabı hem tarayıcıda (src/motor.js) hem sunucuda (motor.php) yapılır.
declare(strict_types=1);

require __DIR__ . '/vt.php';
require __DIR__ . '/o365.php';
require __DIR__ . '/motor.php';
require __DIR__ . '/posta.php';
require __DIR__ . '/ozellik.php';
require __DIR__ . '/disari.php';
require __DIR__ . '/taslak.php';

const CEREZ = 'nobetto_oturum';
const OTURUM_GUN = 90; // yerel hesap: cihaz hatırlar
const OTURUM_GUN_O365 = 7; // Microsoft hesabı kapatılırsa erişim uzamasın
const RENKLER = ['mavi', 'turkuaz', 'mercan', 'mor', 'yesil', 'bal', 'gul'];

header('Content-Type: application/json; charset=utf-8');
header('Cache-Control: no-store');
header('X-Content-Type-Options: nosniff');
header('X-Robots-Tag: noindex, nofollow');

function metin(array $g, string $ad, int $en = 120, bool $zorunlu = true): string
{
    $v = $g[$ad] ?? '';
    if (!is_string($v)) {
        hata(c('Geçersiz değer: {ad}', ['ad' => $ad]));
    }
    $v = trim($v);
    if ($zorunlu && $v === '') {
        hata(c('Boş bırakılamaz: {ad}', ['ad' => $ad]));
    }
    if (mb_strlen($v) > $en) {
        hata(c('Çok uzun: {ad}', ['ad' => $ad]));
    }
    return $v;
}

function sayi(array $g, string $ad): int
{
    $v = $g[$ad] ?? null;
    if (!is_int($v) || $v < 1) {
        hata(c('Geçersiz değer: {ad}', ['ad' => $ad]));
    }
    return $v;
}

function tarih_al(array $g, string $ad): string
{
    $v = metin($g, $ad, 10);
    if (!preg_match('/^(\d{4})-(\d{2})-(\d{2})$/', $v, $m) || !checkdate((int) $m[2], (int) $m[3], (int) $m[1])) {
        hata('Geçersiz tarih');
    }
    return $v;
}

function saat_al(array $g, string $ad): string
{
    $v = metin($g, $ad, 5);
    if (!preg_match('/^([01]\d|2[0-3]):[0-5]\d$/', $v)) {
        hata('Geçersiz saat');
    }
    return $v;
}

function eposta_al(array $g): string
{
    $v = mb_strtolower(metin($g, 'eposta', 160));
    if (!filter_var($v, FILTER_VALIDATE_EMAIL)) {
        hata('E-posta adresi geçersiz');
    }
    return $v;
}

function telefon_al(array $g): string
{
    $v = metin($g, 'telefon', 30, false);
    if ($v !== '' && !preg_match('/^[0-9+() \-]{3,30}$/', $v)) {
        hata('Telefon numarası geçersiz');
    }
    return $v;
}

function yuz_al(array $g): string
{
    $v = metin($g, 'yuz', 20, false);
    if ($v !== '' && !preg_match('/^\d{2},\d{2},\d{2},(\d{2})?$/', $v)) {
        hata('Geçersiz yüz seçimi');
    }
    return $v;
}

function parola_denetle(array $g, string $ad = 'parola'): string
{
    $v = $g[$ad] ?? '';
    if (!is_string($v) || mb_strlen($v) < 10 || strlen($v) > 72) {
        hata('Parola en az 10 karakter olmalı');
    }
    return $v;
}

function https(): bool
{
    return (!empty($_SERVER['HTTPS']) && $_SERVER['HTTPS'] !== 'off') || ($_SERVER['HTTP_X_FORWARDED_PROTO'] ?? '') === 'https';
}

function cerez_yaz(string $deger, int $bitis): void
{
    setcookie(CEREZ, $deger, ['expires' => $bitis, 'path' => cerez_yolu(), 'secure' => https(), 'httponly' => true, 'samesite' => 'Lax']);
}

function oturum_ac(int $kisiId, int $gun = OTURUM_GUN): void
{
    $anahtar = bin2hex(random_bytes(32));
    $bitis = time() + $gun * 86400;
    ekle('oturumlar', [
        'kisi_id' => $kisiId, 'anahtar_ozeti' => hash('sha256', $anahtar), 'olusturma_zamani' => simdi(),
        'son_gorulme_zamani' => simdi(), 'bitis_zamani' => $bitis,
    ]);
    cerez_yaz($anahtar, $bitis);
}

function oturum_kisisi(): ?array
{
    $a = $_COOKIE[CEREZ] ?? '';
    if (!is_string($a) || !preg_match('/^[0-9a-f]{64}$/', $a)) {
        return null;
    }
    $s = sor('SELECT o.id AS oturum_id, o.son_gorulme_zamani, o.olusturma_zamani AS oturum_baslangici, k.* FROM oturumlar o JOIN kisiler k ON k.id = o.kisi_id
              WHERE o.anahtar_ozeti = ? AND o.iptal_zamani IS NULL AND o.bitis_zamani > ? AND k.aktif = 1', [hash('sha256', $a), time()])->fetch();
    if (!$s) {
        return null;
    }
    // Günde bir kez uzat. Microsoft ile açılan oturum uzamaz: süre dolunca yeniden doğrulanır.
    if ($s['parola'] !== null && substr($s['son_gorulme_zamani'], 0, 10) !== date('Y-m-d')) {
        $bitis = time() + OTURUM_GUN * 86400;
        sor('UPDATE oturumlar SET son_gorulme_zamani = ?, bitis_zamani = ? WHERE id = ?', [simdi(), $bitis, $s['oturum_id']]);
        cerez_yaz($a, $bitis);
    }
    return $s;
}

/** Kişinin sorumlu ya da vekil olduğu ekipler. */
function yonettigi(int $kisiId): array
{
    return array_map('intval', sor("SELECT u.ekip_id FROM uyelikler u JOIN ekipler e ON e.id = u.ekip_id
        WHERE u.kisi_id = ? AND u.aktif = 1 AND e.aktif = 1 AND u.rol IN ('sorumlu','vekil')", [$kisiId])->fetchAll(PDO::FETCH_COLUMN));
}

function ekip_yetkisi(array $ben, int $ekipId): void
{
    if (!sor('SELECT 1 FROM ekipler WHERE id = ? AND aktif = 1', [$ekipId])->fetch()) {
        hata('Ekip bulunamadı', 404);
    }
    if (!$ben['yonetici'] && !in_array($ekipId, yonettigi((int) $ben['id']), true)) {
        hata('Bu ekip için yetkiniz yok', 403);
    }
}

function yonetici_sart(array $ben): void
{
    if (!$ben['yonetici']) {
        hata('Bunu yalnız yönetici yapabilir', 403);
    }
}

function kisi_getir(int $id): array
{
    return sor('SELECT * FROM kisiler WHERE id = ? AND aktif = 1', [$id])->fetch() ?: hata('Kişi bulunamadı', 404);
}

/**
 * Ben bu kişinin bilgilerini değiştirebilir miyim (e-posta, davet bağlantısı)?
 * Yönetici: herkes. Sorumlu: yalnız TÜM ekipleri kendisinde olan, yönetici olmayan kişi.
 * (Aksi hâlde bir sorumlu, başkasının hesabını davet bağlantısıyla ele geçirebilirdi.)
 */
function kisi_yonetebilir(array $ben, array $kisi): bool
{
    if ($ben['yonetici']) {
        return true;
    }
    if ($kisi['yonetici']) {
        return false;
    }
    $benim = yonettigi((int) $ben['id']);
    $onun = array_map('intval', sor('SELECT u.ekip_id FROM uyelikler u JOIN ekipler e ON e.id = u.ekip_id
        WHERE u.kisi_id = ? AND u.aktif = 1 AND e.aktif = 1', [$kisi['id']])->fetchAll(PDO::FETCH_COLUMN));
    return $benim && $onun && !array_diff($onun, $benim);
}

/** Yönetici ya da bir ekibin lideri/vekili mi? Diğerleri yalnız bakar. */
function degistirebilen(array $ben): bool
{
    return (bool) $ben['yonetici'] || yonettigi((int) $ben['id']) !== [];
}

function uye_mi(int $ekipId, int $kisiId): bool
{
    return (bool) sor('SELECT 1 FROM uyelikler u JOIN kisiler k ON k.id = u.kisi_id
        WHERE u.ekip_id = ? AND u.kisi_id = ? AND u.aktif = 1 AND k.aktif = 1', [$ekipId, $kisiId])->fetch();
}

function durum(array $ben): array
{
    $benId = (int) $ben['id'];
    $yon = (bool) $ben['yonetici'];
    $benim = yonettigi($benId);
    $esik = date('Y-m-d', strtotime('-100 days'));

    $kisiler = [];
    foreach (sor('SELECT * FROM kisiler WHERE aktif = 1 ORDER BY ad') as $k) {
        // E-postası olmayan (Excel'den gelen) kişinin yer tutucu adresi gösterilmez.
        $satir = ['id' => (int) $k['id'], 'ad' => $k['ad'], 'telefon' => $k['telefon'], 'eposta' => str_ends_with($k['eposta'], '.invalid') ? '' : $k['eposta'], 'yuz' => $k['yuz']];
        $satir['dizin'] = $k['dizin_kimligi'] !== null;
        if ($yon || $benim) {
            $satir['yonetici'] = (bool) $k['yonetici'];
            $satir['girisYapti'] = $k['parola'] !== null || $k['dizin_kimligi'] !== null;
            $satir['duzenlenebilir'] = kisi_yonetebilir($ben, $k);
        }
        $kisiler[] = $satir;
    }
    $ekipler = [];
    foreach (sor('SELECT * FROM ekipler WHERE aktif = 1 ORDER BY id') as $e) {
        $ekipler[(int) $e['id']] = ['id' => (int) $e['id'], 'ad' => $e['ad'], 'renk' => $e['renk'], 'sistemler' => $e['sistemler'], 'takma' => $e['takma_adlar'],
            'notu' => $e['notu'], 'eposta' => $e['eposta'], 'ustAd' => $e['ust_ad'], 'ustTelefon' => $e['ust_telefon'], 'uyeler' => []];
    }
    foreach (sor('SELECT u.* FROM uyelikler u JOIN kisiler k ON k.id = u.kisi_id WHERE u.aktif = 1 AND k.aktif = 1 ORDER BY u.id') as $u) {
        if (isset($ekipler[(int) $u['ekip_id']])) {
            $ekipler[(int) $u['ekip_id']]['uyeler'][] = ['kisi' => (int) $u['kisi_id'], 'rol' => $u['rol'], 'dizinden' => $u['kaynak'] === 'dizin'];
        }
    }
    $siralar = [];
    foreach (sor('SELECT * FROM siralar ORDER BY baslangic_tarihi, id') as $s) {
        $siralar[] = sira_satiri($s);
    }
    $degisiklikler = [];
    foreach (sor('SELECT * FROM degisiklikler WHERE iptal_zamani IS NULL AND bitis_tarihi >= ? ORDER BY id', [$esik]) as $d) {
        $degisiklikler[] = degisiklik_satiri($d);
    }
    $yokluklar = [];
    foreach (sor('SELECT * FROM yokluklar WHERE iptal_zamani IS NULL AND bitis_tarihi >= ? ORDER BY baslangic_tarihi, id', [date('Y-m-d', strtotime('-1 day'))]) as $y) {
        $yokluklar[] = ['id' => (int) $y['id'], 'kisi' => (int) $y['kisi_id'], 'baslangic' => $y['baslangic_tarihi'], 'bitis' => $y['bitis_tarihi']];
    }
    // Yönetici dışındakilere yalnız nöbetle ilgisi olan kişiler gider: ekip üyeleri, sıra ve değişikliklerde adı geçenler, kendisi.
    // (Şirketten girip hiçbir ekipte olmayanların telefonu kimseye gönderilmez.)
    if (!$yon) {
        $gorunur = [$benId => true];
        foreach ($ekipler as $e) {
            foreach ($e['uyeler'] as $u) {
                $gorunur[$u['kisi']] = true;
            }
        }
        foreach ($siralar as $s) {
            foreach (array_merge($s['kisiler'], $s['haftaSonu'] ?? [], $s['yedek'] ?? []) as $k) {
                $gorunur[$k] = true;
            }
        }
        foreach ($degisiklikler as $d) {
            $gorunur[$d['kisi']] = true;
            if ($d['yerine'] !== null) {
                $gorunur[$d['yerine']] = true;
            }
        }
        $kisiler = array_values(array_filter($kisiler, fn ($k) => isset($gorunur[$k['id']])));
        $yokluklar = array_values(array_filter($yokluklar, fn ($y) => isset($gorunur[$y['kisi']])));
    }
    $tatiller = sor('SELECT id, tarih, ad FROM tatiller WHERE aktif = 1 AND tarih >= ? ORDER BY tarih', [$esik])->fetchAll();
    return [
        'ben' => ['id' => $benId, 'yonetici' => $yon, 'yonettigi' => $benim, 'bildirim' => (bool) ($ben['bildirim'] ?? 1),
            'dil' => $ben['dil'] ?? '', 'takvimVar' => !empty($ben['takvim_ozeti'])],
        'kurum' => kurum_bilgisi() + ['epostaAcik' => posta_hazir()],
        'tatiller' => array_map(fn ($t) => ['id' => (int) $t['id'], 'tarih' => $t['tarih'], 'ad' => $t['ad']], $tatiller),
        'dizinAcik' => ($yon || $benim) && o365_hazir(),
        'kisiler' => $kisiler, 'ekipler' => array_values($ekipler), 'siralar' => $siralar,
        'degisiklikler' => $degisiklikler, 'yokluklar' => $yokluklar,
    ];
}

function kural_denetle(string $tur, string $deger): void
{
    if (!in_array($tur, ['ou', 'grup'], true)) {
        hata('Geçersiz kural');
    }
    if ($tur === 'ou' && !preg_match('/^(OU|CN)=[^,]+(,\s*(OU|CN|DC)=[^,]+)*,\s*DC=[^,]+$/iu', $deger)) {
        hata('OU yolu şöyle olmalı: OU=Liderler,OU=BT,DC=sirket,DC=local');
    }
    if ($tur === 'grup' && !preg_match('/^[0-9a-f]{8}(-[0-9a-f]{4}){3}-[0-9a-f]{12}$/i', $deger)) {
        hata('Grup için grubun nesne kimliğini (Object ID) yazın');
    }
}

function davet_getir(array $g): array
{
    $kod = metin($g, 'kod', 64);
    return sor('SELECT * FROM davetler WHERE anahtar_ozeti = ? AND kullanilma_zamani IS NULL AND bitis_zamani > ?', [hash('sha256', $kod), time()])->fetch()
        ?: hata('Bu bağlantının süresi dolmuş ya da daha önce kullanılmış', 410);
}

function yonetici_sayisi(): int
{
    return (int) sor('SELECT COUNT(*) FROM kisiler WHERE yonetici = 1 AND aktif = 1')->fetchColumn();
}

function calistir(string $is, array $g): array
{
    if ($is === 'giris') {
        $eposta = mb_strtolower(metin($g, 'eposta', 160));
        $parola = is_string($g['parola'] ?? null) ? $g['parola'] : '';
        $ip = (string) ($_SERVER['REMOTE_ADDR'] ?? '');
        $once = time() - 900;
        $epostaSayi = (int) sor('SELECT COUNT(*) FROM giris_denemeleri WHERE basarili = 0 AND zaman > ? AND eposta = ?', [$once, $eposta])->fetchColumn();
        $ipSayi = (int) sor('SELECT COUNT(*) FROM giris_denemeleri WHERE basarili = 0 AND zaman > ? AND ip = ?', [$once, $ip])->fetchColumn();
        if ($epostaSayi >= 8 || $ipSayi >= 30) {
            hata('Çok fazla deneme oldu. 15 dakika sonra tekrar deneyin', 429);
        }
        $k = sor('SELECT * FROM kisiler WHERE eposta = ? AND aktif = 1', [$eposta])->fetch();
        // Hesap yoksa da aynı süre harcansın (adres yoklanamasın).
        $ozet = $k && $k['parola'] ? $k['parola'] : '$2y$12$C6UzMDM.H6dfI/f/IKcEeO7ZxqN8W1y0pY0nQXbU6l1kqfYpQm5xK';
        $dogru = password_verify($parola, $ozet) && $k && $k['parola'];
        ekle('giris_denemeleri', ['eposta' => $eposta, 'ip' => $ip, 'zaman' => time(), 'basarili' => (int) $dogru]);
        if (!$dogru) {
            hata('E-posta ya da parola yanlış', 401);
        }
        oturum_ac((int) $k['id']);
        return [];
    }
    if ($is === 'davet_bak') {
        $d = davet_getir($g);
        if ($d['tur'] === 'kurulum') {
            return ['tur' => 'kurulum'];
        }
        $k = kisi_getir((int) $d['kisi_id']);
        return ['tur' => 'davet', 'ad' => $k['ad'], 'eposta' => $k['eposta']];
    }
    if ($is === 'davet_kullan') {
        $parola = parola_denetle($g);
        vt()->exec('BEGIN IMMEDIATE');
        $d = davet_getir($g);
        $ozet = password_hash($parola, PASSWORD_DEFAULT);
        if ($d['tur'] === 'kurulum') {
            if (yonetici_sayisi() > 0) {
                hata('Kurulum zaten yapılmış', 409);
            }
            $id = ekle('kisiler', ['ad' => metin($g, 'ad', 80), 'eposta' => eposta_al($g), 'telefon' => telefon_al($g), 'yuz' => yuz_al($g), 'parola' => $ozet, 'yonetici' => 1, 'olusturma_zamani' => simdi()]);
        } else {
            $id = (int) kisi_getir((int) $d['kisi_id'])['id'];
            sor('UPDATE kisiler SET parola = ? WHERE id = ?', [$ozet, $id]);
            sor('UPDATE oturumlar SET iptal_zamani = ? WHERE kisi_id = ? AND iptal_zamani IS NULL', [simdi(), $id]);
        }
        sor('UPDATE davetler SET kullanilma_zamani = ? WHERE id = ?', [simdi(), $d['id']]);
        defter($id, $d['tur'] === 'kurulum' ? 'kurulum' : 'parola_belirlendi');
        vt()->exec('COMMIT');
        oturum_ac($id);
        return [];
    }

    if ($is === 'giris_bilgisi') {
        $gerekli = yonetici_sayisi() === 0;
        if ($gerekli) {
            kurulum_kodu(); // sunucuda dosyası hazır olsun
        }
        return ['o365' => o365_hazir(), 'kurum' => kurum_bilgisi(), 'kurulumGerekli' => $gerekli];
    }
    if ($is === 'kurulum_yap') {
        // Tarayıcıdan ilk kurulum: sunucudaki dosyada duran kodu bilen yapar.
        $ip = (string) ($_SERVER['REMOTE_ADDR'] ?? '');
        if ((int) sor('SELECT COUNT(*) FROM giris_denemeleri WHERE basarili = 0 AND zaman > ? AND ip = ?', [time() - 900, $ip])->fetchColumn() >= 10) {
            hata('Çok fazla deneme oldu. 15 dakika sonra tekrar deneyin', 429);
        }
        if (yonetici_sayisi() > 0) {
            hata('Kurulum zaten yapılmış', 409);
        }
        if (!hash_equals(kurulum_kodu(), trim(metin($g, 'kurulumKodu', 40)))) {
            ekle('giris_denemeleri', ['eposta' => 'kurulum', 'ip' => $ip, 'zaman' => time(), 'basarili' => 0]);
            hata('Kurulum kodu yanlış', 403);
        }
        $parola = parola_denetle($g);
        $dilim = metin($g, 'saatDilimi', 60);
        $dil = metin($g, 'dil', 2);
        if (!in_array($dilim, DateTimeZone::listIdentifiers(), true) || !in_array($dil, ['tr', 'en'], true)) {
            hata('Saat dilimi ya da dil geçersiz');
        }
        vt()->exec('BEGIN IMMEDIATE');
        if (yonetici_sayisi() > 0) {
            hata('Kurulum zaten yapılmış', 409);
        }
        $id = ekle('kisiler', ['ad' => metin($g, 'ad', 80), 'eposta' => eposta_al($g), 'telefon' => telefon_al($g), 'yuz' => yuz_al($g),
            'parola' => password_hash($parola, PASSWORD_DEFAULT), 'yonetici' => 1, 'olusturma_zamani' => simdi()]);
        ayar_yaz('kurum_adi', metin($g, 'kurumAdi', 60));
        ayar_yaz('saat_dilimi', $dilim);
        ayar_yaz('dil', $dil);
        ayar_yaz('site_adresi', adres_al($g, 'siteAdresi'));
        defter($id, 'kurulum');
        vt()->exec('COMMIT');
        @unlink(vt_klasoru() . '/kurulum-kodu.txt'); // tek kullanımlık
        oturum_ac($id);
        return [];
    }

    $ben = oturum_kisisi() ?? hata('Giriş gerekli', 401);
    $benId = (int) $ben['id'];
    if (!isset($_SERVER['HTTP_X_NOBETTO_DIL'])) {
        dil_kur($ben['dil'] ?: ayar('dil', 'tr'));
    }

    switch ($is) {
        case 'durum':
            return durum($ben);

        case 'cikis':
            sor('UPDATE oturumlar SET iptal_zamani = ? WHERE id = ?', [simdi(), $ben['oturum_id']]);
            cerez_yaz('', 1);
            return [];

        case 'degisiklik_ekle':
            $ekip = sayi($g, 'ekip');
            ekip_yetkisi($ben, $ekip);
            $kisi = sayi($g, 'kisi');
            if (!uye_mi($ekip, $kisi)) {
                hata('Kişi bu ekipte değil');
            }
            $yerine = isset($g['yerine']) ? sayi($g, 'yerine') : null;
            $bas = tarih_al($g, 'baslangic');
            $son = tarih_al($g, 'bitis');
            if ($son < $bas || (strtotime($son) - strtotime($bas)) > 92 * 86400) {
                hata('Tarih aralığı geçersiz');
            }
            $bs = $bt = null;
            if (!empty($g['basSaat']) || !empty($g['sonSaat'])) {
                $bs = saat_al($g, 'basSaat');
                $bt = saat_al($g, 'sonSaat');
                if ($bt <= $bs || $bas !== $son) {
                    hata('Bitiş saati başlangıçtan sonra olmalı');
                }
            }
            $id = ekle('degisiklikler', [
                'ekip_id' => $ekip, 'kisi_id' => $kisi, 'yerine_id' => $yerine, 'baslangic_tarihi' => $bas, 'bitis_tarihi' => $son,
                'baslangic_saati' => $bs, 'bitis_saati' => $bt, 'yapan_id' => $benId, 'olusturma_zamani' => simdi(),
            ]);
            defter($benId, 'degisiklik_ekle', compact('id', 'ekip', 'kisi', 'yerine', 'bas', 'son', 'bs', 'bt'));
            $ekipAdi = (string) sor('SELECT ad FROM ekipler WHERE id = ?', [$ekip])->fetchColumn();
            $ne = $bas . ($son !== $bas ? ' – ' . $son : '') . ($bs ? " $bs–$bt" : '');
            if ($kisi !== $benId) {
                kisiye_bildir($kisi, "degisim:$id:yeni", 'degisiklik', ['Nöbet sizde: {ekip}', ['ekip' => $ekipAdi]], ['{ekip} nöbetine yazıldınız: {ne}', ['ekip' => $ekipAdi, 'ne' => $ne]],
                    ...($yerine ? [['{ad} yerine.', ['ad' => kisi_adi($yerine)]]] : []));
            }
            if ($yerine && $yerine !== $benId) {
                kisiye_bildir($yerine, "degisim:$id:eski", 'degisiklik', ['Nöbetiniz devredildi: {ekip}', ['ekip' => $ekipAdi]], ['{ne} için {ekip} nöbetine {ad} yazıldı.', ['ne' => $ne, 'ekip' => $ekipAdi, 'ad' => kisi_adi($kisi)]]);
            }
            return ['id' => $id];

        case 'degisiklik_iptal':
            $id = sayi($g, 'id');
            $d = sor('SELECT * FROM degisiklikler WHERE id = ? AND iptal_zamani IS NULL', [$id])->fetch() ?: hata('Kayıt bulunamadı', 404);
            ekip_yetkisi($ben, (int) $d['ekip_id']);
            sor('UPDATE degisiklikler SET iptal_zamani = ?, iptal_eden_id = ? WHERE id = ?', [simdi(), $benId, $id]);
            defter($benId, 'degisiklik_iptal', ['id' => $id]);
            return [];

        case 'yokluk_ekle':
        case 'yokluk_iptal':
            if ($is === 'yokluk_iptal') {
                $id = sayi($g, 'id');
                $y = sor('SELECT * FROM yokluklar WHERE id = ? AND iptal_zamani IS NULL', [$id])->fetch() ?: hata('Kayıt bulunamadı', 404);
                $kisi = (int) $y['kisi_id'];
            } else {
                $kisi = sayi($g, 'kisi');
                kisi_getir($kisi);
            }
            // Yalnız yönetici ya da kişinin ekibinin lideri/vekili; kişi kendi adına da yazamaz.
            $ortak = array_intersect(yonettigi($benId), array_map('intval', sor('SELECT ekip_id FROM uyelikler WHERE kisi_id = ? AND aktif = 1', [$kisi])->fetchAll(PDO::FETCH_COLUMN)));
            if (!$ben['yonetici'] && !$ortak) {
                hata('Bu kişi için yetkiniz yok', 403);
            }
            if ($is === 'yokluk_iptal') {
                sor('UPDATE yokluklar SET iptal_zamani = ?, iptal_eden_id = ? WHERE id = ?', [simdi(), $benId, $id]);
                defter($benId, 'yokluk_iptal', ['id' => $id]);
                return [];
            }
            $bas = tarih_al($g, 'baslangic');
            $son = tarih_al($g, 'bitis');
            if ($son < $bas || (strtotime($son) - strtotime($bas)) > 366 * 86400) {
                hata('Tarih aralığı geçersiz');
            }
            $id = ekle('yokluklar', ['kisi_id' => $kisi, 'baslangic_tarihi' => $bas, 'bitis_tarihi' => $son, 'yapan_id' => $benId, 'olusturma_zamani' => simdi()]);
            defter($benId, 'yokluk_ekle', compact('id', 'kisi', 'bas', 'son'));
            return ['id' => $id];

        case 'ekip_kaydet':
            $id = isset($g['id']) ? sayi($g, 'id') : null;
            if ($id) {
                ekip_yetkisi($ben, $id);
            } else {
                yonetici_sart($ben);
            }
            $renk = metin($g, 'renk', 10);
            if (!in_array($renk, RENKLER, true)) {
                hata('Geçersiz renk');
            }
            $d = ['ad' => metin($g, 'ad', 60), 'renk' => $renk, 'sistemler' => metin($g, 'sistemler', 400, false), 'takma_adlar' => metin($g, 'takma', 400, false),
                'notu' => metin($g, 'notu', 600, false), 'eposta' => metin($g, 'eposta', 160, false), 'ust_ad' => metin($g, 'ustAd', 80, false),
                'ust_telefon' => preg_match('/^[0-9+() \-]{0,30}$/', $ut = metin($g, 'ustTelefon', 30, false)) ? $ut : hata('Telefon numarası geçersiz')];
            if ($d['eposta'] !== '' && !filter_var($d['eposta'], FILTER_VALIDATE_EMAIL)) {
                hata('Ekip e-postası geçersiz');
            }
            if ($id) {
                sor('UPDATE ekipler SET ' . implode(' = ?, ', array_keys($d)) . ' = ? WHERE id = ?', [...array_values($d), $id]);
            } else {
                $id = ekle('ekipler', $d + ['olusturma_zamani' => simdi()]);
            }
            defter($benId, 'ekip_kaydet', ['id' => $id, 'ekip' => $id, 'ad' => $d['ad']]);
            return ['id' => $id];

        case 'ekip_kapat':
            yonetici_sart($ben);
            $id = sayi($g, 'id');
            sor('UPDATE ekipler SET aktif = 0 WHERE id = ?', [$id]);
            defter($benId, 'ekip_kapat', ['id' => $id]);
            return [];

        case 'uye_ekle':
            $ekip = sayi($g, 'ekip');
            ekip_yetkisi($ben, $ekip);
            vt()->exec('BEGIN IMMEDIATE');
            if (isset($g['kisi'])) {
                $kisi = (int) kisi_getir(sayi($g, 'kisi'))['id'];
            } else {
                $eposta = eposta_al($g);
                $var = sor('SELECT * FROM kisiler WHERE eposta = ?', [$eposta])->fetch();
                if ($var && !$var['aktif']) {
                    hata('Bu e-posta kapatılmış bir hesaba ait', 409);
                }
                $kisi = $var ? (int) $var['id'] : ekle('kisiler', ['ad' => metin($g, 'ad', 80), 'eposta' => $eposta, 'telefon' => telefon_al($g), 'yuz' => yuz_al($g), 'olusturma_zamani' => simdi()]);
            }
            sor('INSERT INTO uyelikler (ekip_id, kisi_id, olusturma_zamani) VALUES (?, ?, ?)
                 ON CONFLICT (ekip_id, kisi_id) DO UPDATE SET aktif = 1, rol = CASE WHEN aktif = 1 THEN rol ELSE \'uye\' END, kaynak = CASE WHEN aktif = 1 THEN kaynak ELSE \'elle\' END', [$ekip, $kisi, simdi()]);
            defter($benId, 'uye_ekle', compact('ekip', 'kisi'));
            vt()->exec('COMMIT');
            return ['kisi' => $kisi];

        case 'uye_rol':
        case 'uye_cikar':
            $ekip = sayi($g, 'ekip');
            ekip_yetkisi($ben, $ekip);
            $kisi = sayi($g, 'kisi');
            $u = sor('SELECT * FROM uyelikler WHERE ekip_id = ? AND kisi_id = ? AND aktif = 1', [$ekip, $kisi])->fetch() ?: hata('Üye bulunamadı', 404);
            if ($u['rol'] === 'sorumlu') {
                yonetici_sart($ben); // sorumluyu yalnız yönetici değiştirir
            }
            if ($is === 'uye_cikar') {
                if ($u['kaynak'] === 'dizin') {
                    hata('Bu kişi dizinden geliyor; dizindeki OU ya da gruptan çıkınca listeden düşer', 409);
                }
                sor('UPDATE uyelikler SET aktif = 0 WHERE id = ?', [$u['id']]);
                defter($benId, 'uye_cikar', compact('ekip', 'kisi'));
                return [];
            }
            $rol = metin($g, 'rol', 10);
            if (!in_array($rol, ['uye', 'vekil', 'sorumlu'], true)) {
                hata('Geçersiz rol');
            }
            if ($rol === 'sorumlu') {
                yonetici_sart($ben);
            }
            sor('UPDATE uyelikler SET rol = ? WHERE id = ?', [$rol, $u['id']]);
            defter($benId, 'uye_rol', compact('ekip', 'kisi', 'rol'));
            return [];

        case 'sira_kaydet':
            $ekip = sayi($g, 'ekip');
            ekip_yetkisi($ben, $ekip);
            $kisiListesi = function (string $ad, bool $zorunlu) use ($g, $ekip): ?array {
                $l = $g[$ad] ?? null;
                if (!$zorunlu && ($l === null || $l === [])) {
                    return null;
                }
                if (!is_array($l) || !$l || count($l) > 60) {
                    hata('Sıraya en az bir kişi koyun');
                }
                foreach ($l as $k) {
                    if (!is_int($k) || !uye_mi($ekip, $k)) {
                        hata('Sıradaki kişilerden biri bu ekipte değil');
                    }
                }
                return array_values($l);
            };
            $liste = $kisiListesi('kisiler', true);
            $haftaSonu = $kisiListesi('haftaSonu', false);
            $yedek = $kisiListesi('yedek', false);
            $periyot = $g['periyot'] ?? 7;
            if (!is_int($periyot) || $periyot < 1 || $periyot > 60) {
                hata('Devir sıklığı 1 ile 60 gün arasında olmalı');
            }
            $bas = tarih_al($g, 'baslangic');
            $saat = saat_al($g, 'saat');
            $json = fn (?array $l) => $l === null ? null : json_encode($l);
            ekle('siralar', ['ekip_id' => $ekip, 'baslangic_tarihi' => $bas, 'devir_saati' => $saat, 'kisi_sirasi' => json_encode($liste), 'periyot_gun' => $periyot,
                'haftasonu_sirasi' => $json($haftaSonu), 'yedek_sirasi' => $json($yedek), 'yapan_id' => $benId, 'olusturma_zamani' => simdi()]);
            defter($benId, 'sira_kaydet', compact('ekip', 'liste', 'bas', 'saat', 'periyot', 'haftaSonu', 'yedek'));
            return [];

        case 'kisi_kaydet':
            $hedef = kisi_getir(sayi($g, 'id'));
            $id = (int) $hedef['id'];
            $kendim = $id === $benId;
            if (!($kendim ? degistirebilen($ben) : kisi_yonetebilir($ben, $hedef))) {
                hata($kendim ? 'Bilgilerinizi ekip lideri ya da yönetici değiştirir' : 'Bu kişiyi düzenleme yetkiniz yok', 403);
            }
            // Dizinden gelen kişinin adı ve e-postası dizinde değişir.
            $ad = $hedef['dizin_kimligi'] !== null ? $hedef['ad'] : metin($g, 'ad', 80);
            $eposta = $hedef['dizin_kimligi'] !== null || (trim((string) ($g['eposta'] ?? '')) === '' && str_ends_with($hedef['eposta'], '.invalid')) ? $hedef['eposta'] : eposta_al($g);
            if (sor('SELECT 1 FROM kisiler WHERE eposta = ? AND id <> ?', [$eposta, $id])->fetch()) {
                hata('Bu e-posta başka bir hesapta kayıtlı', 409);
            }
            $yonetici = (int) $hedef['yonetici'];
            if ($ben['yonetici'] && isset($g['yonetici'])) {
                $yonetici = $g['yonetici'] === true ? 1 : 0;
                if (!$yonetici && $hedef['yonetici'] && yonetici_sayisi() < 2) {
                    hata('En az bir yönetici kalmalı', 409);
                }
            }
            sor('UPDATE kisiler SET ad = ?, eposta = ?, telefon = ?, yuz = ?, yonetici = ? WHERE id = ?', [$ad, $eposta, telefon_al($g), yuz_al($g), $yonetici, $id]);
            defter($benId, 'kisi_kaydet', compact('id', 'ad', 'eposta', 'yonetici'));
            return [];

        case 'davet_uret':
            $hedef = kisi_getir(sayi($g, 'kisi'));
            // Parolası olan hesaba yeni bağlantı (parola sıfırlama) yalnız yöneticiden.
            if (!kisi_yonetebilir($ben, $hedef) || ($hedef['parola'] !== null && !$ben['yonetici']) || (int) $hedef['id'] === $benId || $hedef['dizin_kimligi'] !== null) {
                hata('Bu kişi için bağlantı üretemezsiniz', 403);
            }
            $kod = davet_uret((int) $hedef['id'], 'davet', 7 * 24, $benId);
            defter($benId, 'davet_uret', ['kisi' => (int) $hedef['id']]);
            $gonderildi = false;
            if (($g['gonder'] ?? false) === true && posta_hazir() && ayar('site_adresi') !== '' && !str_ends_with($hedef['eposta'], '.invalid')) {
                try {
                    $dil = $hedef['dil'] ?: ayar('dil', 'tr');
                    smtp_gonder($hedef['eposta'], c('{kurum} daveti', ['kurum' => ayar('kurum_adi', 'Nobetto')], $dil),
                        c('Merhaba {ad},', ['ad' => $hedef['ad']], $dil) . "\n\n" . c('Parolanızı belirlemek için (7 gün geçerli, tek kullanımlık):', [], $dil) . "\n" . ayar('site_adresi') . '/#davet=' . $kod);
                    $gonderildi = true;
                } catch (Throwable $x) {
                    error_log('nobetto davet postası: ' . $x->getMessage());
                }
            }
            return ['kod' => $kod, 'gonderildi' => $gonderildi];

        case 'parola_degistir':
            $eski = is_string($g['eski'] ?? null) ? $g['eski'] : '';
            if (!password_verify($eski, (string) $ben['parola'])) {
                hata('Şimdiki parola yanlış', 403);
            }
            sor('UPDATE kisiler SET parola = ? WHERE id = ?', [password_hash(parola_denetle($g, 'yeni'), PASSWORD_DEFAULT), $benId]);
            sor('UPDATE oturumlar SET iptal_zamani = ? WHERE kisi_id = ? AND iptal_zamani IS NULL AND id <> ?', [simdi(), $benId, $ben['oturum_id']]);
            defter($benId, 'parola_degistir');
            return [];

        case 'tercih':
            $dil = metin($g, 'dil', 2, false);
            sor('UPDATE kisiler SET bildirim = ?, dil = ? WHERE id = ?', [($g['bildirim'] ?? true) === true ? 1 : 0, in_array($dil, ['tr', 'en'], true) ? $dil : '', $benId]);
            return [];

        case 'takvim_anahtari':
            if (($g['kapat'] ?? false) === true) {
                sor('UPDATE kisiler SET takvim_ozeti = NULL WHERE id = ?', [$benId]);
                return [];
            }
            $anahtar = bin2hex(random_bytes(20));
            sor('UPDATE kisiler SET takvim_ozeti = ? WHERE id = ?', [hash('sha256', $anahtar), $benId]);
            defter($benId, 'takvim_anahtari');
            return ['anahtar' => $anahtar];

        case 'kurum_getir':
            yonetici_sart($ben);
            return ['ayarlar' => kurum_ayarlari()];

        case 'kurum_kaydet':
            yonetici_sart($ben);
            kurum_kaydet($g, $benId);
            return [];

        case 'gorsel_yukle':
            yonetici_sart($ben);
            gorsel_yukle($g, $benId);
            return [];

        case 'bildirim_ayarla':
            yonetici_sart($ben);
            bildirim_ayarla($g, $benId);
            return [];

        case 'deneme_postasi':
            yonetici_sart($ben);
            if (!posta_hazir()) {
                hata('Önce bildirim ayarlarını açıp kaydedin');
            }
            try {
                smtp_gonder($ben['eposta'], 'Nobetto deneme iletisi', 'E-posta ayarları çalışıyor.');
            } catch (RuntimeException $x) {
                hata($x->getMessage(), 502);
            }
            return ['mesaj' => c('Deneme iletisi {adres} adresine gönderildi', ['adres' => $ben['eposta']])];

        case 'anahtar_uret':
            yonetici_sart($ben);
            $tur = metin($g, 'tur', 6);
            if (!in_array($tur, ['api', 'pano'], true)) {
                hata('Geçersiz tür');
            }
            if (($g['kapat'] ?? false) === true) {
                ayar_yaz($tur . '_ozeti', '');
                defter($benId, 'anahtar_kapat', ['tur' => $tur]);
                return [];
            }
            $anahtar = bin2hex(random_bytes(24));
            ayar_yaz($tur . '_ozeti', hash('sha256', $anahtar));
            defter($benId, 'anahtar_uret', ['tur' => $tur]);
            return ['anahtar' => $anahtar];

        case 'tatil_ekle':
            yonetici_sart($ben);
            $tarih = tarih_al($g, 'tarih');
            $ad = metin($g, 'ad', 60);
            $id = ekle('tatiller', ['tarih' => $tarih, 'ad' => $ad, 'yapan_id' => $benId, 'olusturma_zamani' => simdi()]);
            defter($benId, 'tatil_ekle', ['tarih' => $tarih, 'ad' => $ad]);
            return ['id' => $id];

        case 'tatil_sil':
            yonetici_sart($ben);
            sor('UPDATE tatiller SET aktif = 0 WHERE id = ?', [sayi($g, 'id')]);
            defter($benId, 'tatil_sil', ['id' => $g['id']]);
            return [];

        case 'rapor':
        case 'gecmis':
            $benim = yonettigi($benId);
            if (!$ben['yonetici'] && !$benim) {
                hata('Bunun için ekip lideri ya da yönetici olmalısınız', 403);
            }
            if ($is === 'gecmis') {
                return ['liste' => gecmis($ben['yonetici'] ? null : $benim, isset($g['once']) ? sayi($g, 'once') : 0)];
            }
            $hepsi = array_map('intval', sor('SELECT id FROM ekipler WHERE aktif = 1 ORDER BY id')->fetchAll(PDO::FETCH_COLUMN));
            return rapor(metin($g, 'ay', 7), $ben['yonetici'] ? $hepsi : array_values(array_intersect($hepsi, $benim)));

        case 'aktar_onizle':
            return aktar($g, $ben, false);

        case 'aktar_uygula':
            return aktar($g, $ben, true);

        case 'taslak_onizle':
        case 'taslak_uygula':
            yonetici_sart($ben);
            return taslak($g, $ben, $is === 'taslak_uygula');

        case 'ayar_getir':
            yonetici_sart($ben);
            return [
                'acik' => ayar('o365_acik') === '1', 'herkes' => ayar('o365_herkes', '1') === '1', 'kiraci' => ayar('o365_kiraci'),
                'istemci' => ayar('o365_istemci'), 'sirVar' => ayar('o365_sir') !== '', 'donusAdresi' => donus_adresi(),
                'liderKurallari' => array_map(fn ($k) => ['id' => (int) $k['id'], 'tur' => $k['tur'], 'deger' => $k['deger']], lider_kurallari()),
                'kurallar' => array_map(fn ($k) => ['id' => (int) $k['id'], 'ekip' => (int) $k['ekip_id'], 'rol' => $k['rol'], 'tur' => $k['tur'], 'deger' => $k['deger']], kurallar()),
            ];

        case 'ayar_kaydet':
            yonetici_sart($ben);
            $kiraci = strtolower(metin($g, 'kiraci', 40, false));
            $istemci = strtolower(metin($g, 'istemci', 40, false));
            foreach (['Dizin (kiracı) kimliği' => $kiraci, 'Uygulama (istemci) kimliği' => $istemci] as $ad => $v) {
                if ($v !== '' && !preg_match('/^[0-9a-f]{8}(-[0-9a-f]{4}){3}-[0-9a-f]{12}$/', $v)) {
                    hata(c('{ad} 36 karakterlik bir kimlik olmalı', ['ad' => $ad]));
                }
            }
            $sir = metin($g, 'sir', 200, false);
            $acik = ($g['acik'] ?? false) === true;
            if ($acik && ($kiraci === '' || $istemci === '' || ($sir === '' && ayar('o365_sir') === ''))) {
                hata('Açmak için iki kimlik ve gizli anahtar gerekli');
            }
            ayar_yaz('o365_kiraci', $kiraci);
            ayar_yaz('o365_istemci', $istemci);
            if ($sir !== '') {
                ayar_yaz('o365_sir', $sir);
            }
            ayar_yaz('o365_acik', $acik ? '1' : '0');
            ayar_yaz('o365_herkes', ($g['herkes'] ?? true) === true ? '1' : '0');
            defter($benId, 'ayar_kaydet', compact('kiraci', 'istemci', 'acik'));
            return [];

        case 'ayar_sina':
            yonetici_sart($ben);
            if (ayar('o365_kiraci') === '' || ayar('o365_istemci') === '' || ayar('o365_sir') === '') {
                hata('Önce kimlikleri ve gizli anahtarı kaydedin');
            }
            $u = ms_kullanicilar();
            $ou = count(array_filter($u, fn ($x) => !empty($x['onPremisesDistinguishedName'])));
            return ['mesaj' => c('Bağlantı çalışıyor: {n} kullanıcı okundu, {ou} tanesinde OU bilgisi var.', ['n' => count($u), 'ou' => $ou])];

        case 'kural_ekle':
            yonetici_sart($ben);
            $ekip = sayi($g, 'ekip');
            ekip_yetkisi($ben, $ekip);
            $rol = metin($g, 'rol', 10);
            $tur = metin($g, 'tur', 10);
            $deger = metin($g, 'deger', 400);
            if (!in_array($rol, ['lider', 'uye'], true)) {
                hata('Geçersiz kural');
            }
            kural_denetle($tur, $deger);
            $id = ekle('dizin_kurallari', ['ekip_id' => $ekip, 'rol' => $rol, 'tur' => $tur, 'deger' => $deger, 'yapan_id' => $benId, 'olusturma_zamani' => simdi()]);
            defter($benId, 'kural_ekle', compact('id', 'ekip', 'rol', 'tur', 'deger'));
            return ['id' => $id];

        case 'lider_kurali_ekle':
            yonetici_sart($ben);
            $tur = metin($g, 'tur', 10);
            $deger = metin($g, 'deger', 400);
            kural_denetle($tur, $deger);
            $id = ekle('lider_kurallari', ['tur' => $tur, 'deger' => $deger, 'yapan_id' => $benId, 'olusturma_zamani' => simdi()]);
            defter($benId, 'lider_kurali_ekle', compact('id', 'tur', 'deger'));
            return ['id' => $id];

        case 'lider_kurali_sil':
            yonetici_sart($ben);
            $id = sayi($g, 'id');
            sor('UPDATE lider_kurallari SET aktif = 0 WHERE id = ?', [$id]);
            defter($benId, 'lider_kurali_sil', ['id' => $id]);
            return [];

        case 'ekip_adaylari':
        case 'dizin_ara':
            $ekip = sayi($g, 'ekip');
            ekip_yetkisi($ben, $ekip);
            if (!o365_hazir()) {
                hata('Microsoft ile giriş açık değil');
            }
            if ($is === 'dizin_ara') {
                $q = metin($g, 'q', 60);
                if (mb_strlen($q) < 2) {
                    return ['kisiler' => []];
                }
                $bulunan = ms_ara($q);
            } else {
                // Ekibin sorumlularına AD'de bağlı olanlar.
                $bulunan = [];
                foreach (sor("SELECT k.dizin_kimligi FROM uyelikler u JOIN kisiler k ON k.id = u.kisi_id
                              WHERE u.ekip_id = ? AND u.aktif = 1 AND u.rol = 'sorumlu' AND k.aktif = 1 AND k.dizin_kimligi IS NOT NULL", [$ekip])->fetchAll(PDO::FETCH_COLUMN) as $lider) {
                    foreach (ms_bagli_kisiler($lider) as $u) {
                        $bulunan[$u['id']] = $u;
                    }
                }
            }
            $ekipte = sor('SELECT k.dizin_kimligi FROM uyelikler u JOIN kisiler k ON k.id = u.kisi_id
                           WHERE u.ekip_id = ? AND u.aktif = 1 AND k.aktif = 1 AND k.dizin_kimligi IS NOT NULL', [$ekip])->fetchAll(PDO::FETCH_COLUMN);
            // Telefon gönderilmez; ekibe eklenince görünür.
            $liste = array_map(fn ($u) => [
                'kimlik' => $u['id'], 'ad' => (string) ($u['displayName'] ?? ''), 'eposta' => (string) ($u['mail'] ?: $u['userPrincipalName']),
                'unvan' => (string) ($u['jobTitle'] ?? ''), 'bolum' => (string) ($u['department'] ?? ''), 'ekipte' => in_array($u['id'], $ekipte, true),
            ], array_values($bulunan));
            usort($liste, fn ($a, $b) => strcoll($a['ad'], $b['ad']));
            return ['kisiler' => $liste];

        case 'uye_dizinden':
            $ekip = sayi($g, 'ekip');
            ekip_yetkisi($ben, $ekip);
            if (!o365_hazir()) {
                hata('Microsoft ile giriş açık değil');
            }
            $kimlikler = $g['kimlikler'] ?? null;
            if (!is_array($kimlikler) || !$kimlikler || count($kimlikler) > 40) {
                hata('En az bir kişi seçin');
            }
            $gelen = [];
            foreach ($kimlikler as $kimlik) {
                if (!is_string($kimlik) || !preg_match('/^[\w-]{3,64}$/', $kimlik)) {
                    hata('Geçersiz kişi');
                }
                $u = ms_kullanici($kimlik); // ad ve numara istemciden değil dizinden alınır
                if (kullanilabilir($u)) {
                    $gelen[] = $u;
                }
            }
            $eklenen = 0;
            $atlanan = [];
            vt()->exec('BEGIN IMMEDIATE');
            foreach ($gelen as $u) {
                $kisi = kisi_dizinden($u);
                if ($kisi === null) {
                    $atlanan[] = $u['mail'] ?: $u['userPrincipalName'];
                    continue;
                }
                // Sorumlunun seçtiği kişi "elle" üyedir: kendisi çıkarabilir.
                sor("INSERT INTO uyelikler (ekip_id, kisi_id, olusturma_zamani) VALUES (?, ?, ?)
                     ON CONFLICT (ekip_id, kisi_id) DO UPDATE SET aktif = 1, rol = CASE WHEN aktif = 1 THEN rol ELSE 'uye' END, kaynak = CASE WHEN aktif = 1 THEN kaynak ELSE 'elle' END",
                    [$ekip, $kisi, simdi()]);
                $eklenen++;
            }
            defter($benId, 'uye_dizinden', ['ekip' => $ekip, 'eklenen' => $eklenen]);
            vt()->exec('COMMIT');
            return ['eklenen' => $eklenen, 'atlanan' => $atlanan];

        case 'kural_sil':
            yonetici_sart($ben);
            $id = sayi($g, 'id');
            sor('UPDATE dizin_kurallari SET aktif = 0 WHERE id = ?', [$id]);
            defter($benId, 'kural_sil', ['id' => $id]);
            return [];

        case 'dizin_esitle':
            if (isset($g['ekip'])) {
                $ekip = sayi($g, 'ekip');
                ekip_yetkisi($ben, $ekip);
                $hangi = [$ekip];
            } else {
                yonetici_sart($ben);
                $hangi = [];
            }
            if (!o365_hazir()) {
                hata('Microsoft ile giriş açık değil');
            }
            if (!kurallar($hangi[0] ?? null) && !($hangi === [] && lider_kurallari())) {
                hata('Önce bir dizin kuralı ekleyin');
            }
            $s = dizin_esitle($hangi);
            defter($benId, 'dizin_esitle', $s);
            return $s;
    }
    hata('Bilinmeyen işlem', 404);
}

function sorgu(string $ad, int $en = 200): string
{
    $v = $_GET[$ad] ?? '';
    return is_string($v) ? mb_substr($v, 0, $en) : '';
}

/** JSON dışı ya da anahtarla erişilen okuma uçları. */
function get_islemi(string $is): void
{
    if ($is === 'gorsel') {
        $g = gorsel_dosyasi(sorgu('ad', 12)) ?? hata('Görsel yok', 404);
        header('Content-Type: ' . $g[1]);
        header('Cache-Control: public, max-age=86400');
        header('Content-Length: ' . filesize($g[0]));
        readfile($g[0]);
        return;
    }
    if ($is === 'manifest') {
        header('Content-Type: application/manifest+json; charset=utf-8');
        $simgeler = [['src' => 'simge-192.png', 'sizes' => '192x192', 'type' => 'image/png'], ['src' => 'simge-512.png', 'sizes' => '512x512', 'type' => 'image/png']];
        if ($g = gorsel_dosyasi('logo')) {
            $b = getimagesize($g[0]);
            array_unshift($simgeler, ['src' => 'api.php?is=gorsel&ad=logo', 'sizes' => $b[0] . 'x' . $b[1], 'type' => $g[1]]);
        }
        echo json_encode(['name' => ayar('kurum_adi', 'Nobetto'), 'short_name' => mb_substr(ayar('kurum_adi', 'Nobetto'), 0, 12), 'start_url' => './', 'scope' => './',
            'display' => 'standalone', 'background_color' => '#f3f2ef', 'theme_color' => '#f3f2ef', 'icons' => $simgeler], JSON_UNESCAPED_UNICODE | JSON_UNESCAPED_SLASHES);
        return;
    }
    if ($is === 'takvim') {
        $a = sorgu('a', 64);
        $k = preg_match('/^[0-9a-f]{40}$/', $a) ? sor('SELECT * FROM kisiler WHERE takvim_ozeti = ? AND aktif = 1', [hash('sha256', $a)])->fetch() : null;
        if (!$k) {
            hata('Takvim bağlantısı geçersiz', 404);
        }
        header('Content-Type: text/calendar; charset=utf-8');
        header('Content-Disposition: inline; filename="nobet.ics"');
        echo takvim_metni($k);
        return;
    }
    // Anahtarla okuma: salt okunur API ve duvar ekranı.
    $anahtar = sorgu('anahtar', 80);
    if ($anahtar === '') {
        $anahtar = mb_substr((string) ($_SERVER['HTTP_X_NOBETTO_ANAHTAR'] ?? ''), 0, 80); // duvar ekranı: anahtar kayıtlara düşmesin
    }
    if ($anahtar === '' && preg_match('/^Bearer\s+([0-9a-f]{48})$/', (string) ($_SERVER['HTTP_AUTHORIZATION'] ?? $_SERVER['REDIRECT_HTTP_AUTHORIZATION'] ?? ''), $m)) {
        $anahtar = $m[1];
    }
    $dogru = fn (string $tur) => ayar($tur . '_ozeti') !== '' && hash_equals(ayar($tur . '_ozeti'), hash('sha256', $anahtar));
    if ($is === 'nobet') {
        if (!$dogru('api') && !oturum_kisisi()) {
            hata('API anahtarı gerekli', 401);
        }
        $tarih = sorgu('tarih', 10) !== '' ? tarih_al($_GET, 'tarih') : date('Y-m-d');
        echo json_encode(['tamam' => true, 'nobetler' => nobet_listesi(sorgu('ekip', 60) !== '' ? sorgu('ekip', 60) : null, $tarih)], JSON_UNESCAPED_UNICODE);
        return;
    }
    if ($is === 'pano') {
        if (!$dogru('pano')) {
            hata('Pano bağlantısı geçersiz', 401);
        }
        $d = durum(['id' => 0, 'yonetici' => 0]);
        $d['kisiler'] = array_map(fn ($k) => ['eposta' => ''] + $k, $d['kisiler']);
        $d['yokluklar'] = [];
        echo json_encode(['tamam' => true] + $d, JSON_UNESCAPED_UNICODE);
        return;
    }
    // Dışa aktarma: oturum açmış kullanıcı.
    $ben = oturum_kisisi() ?? hata('Giriş gerekli', 401);
    dil_kur($ben['dil'] ?: ayar('dil', 'tr'));
    $benim = yonettigi((int) $ben['id']);
    if (!$ben['yonetici'] && !$benim) {
        hata('Bunun için ekip lideri ya da yönetici olmalısınız', 403);
    }
    $hepsi = array_map('intval', sor('SELECT id FROM ekipler WHERE aktif = 1 ORDER BY id')->fetchAll(PDO::FETCH_COLUMN));
    $ekipler = $ben['yonetici'] ? $hepsi : array_values(array_intersect($hepsi, $benim));
    if (sorgu('tur', 10) === 'rapor') {
        $r = rapor(sorgu('ay', 7), $ekipler);
        $ad = sor('SELECT id, ad FROM ekipler')->fetchAll(PDO::FETCH_KEY_PAIR);
        $satirlar = [array_map(fn ($b) => c($b), ['Ay', 'Ekip', 'Kişi', 'Nöbet günü', 'Hafta sonu', 'Resmi tatil', 'Birkaç saatlik'])];
        foreach ($r['satirlar'] as $s) {
            $satirlar[] = [$r['ay'], $ad[$s['ekip']] ?? '', $s['ad'] ?? c('(boş)'), $s['gun'], $s['haftaSonu'], $s['tatil'], $s['saatlik']];
        }
        $icerik = csv_yaz($satirlar);
        $dosya = c('nobet-raporu') . '-' . $r['ay'] . '.csv';
    } else {
        [$ilk, $son] = tarih_araligi_al($_GET, 'ilk', 'son', 367);
        $icerik = cizelge_csv($ekipler, $ilk, $son);
        $dosya = c('nobet-cizelgesi') . '-' . $ilk . '.csv';
    }
    header('Content-Type: text/csv; charset=utf-8');
    header('Content-Disposition: attachment; filename="' . $dosya . '"');
    echo $icerik;
}

try {
    // Arayüz kendi dilini bildirir; yoksa kurum (girişten sonra kişi) dili kullanılır.
    dil_kur($_SERVER['HTTP_X_NOBETTO_DIL'] ?? null);
    $is = is_string($_GET['is'] ?? null) ? $_GET['is'] : '';
    if (!isset($_SERVER['HTTP_X_NOBETTO_DIL'])) {
        dil_kur(ayar('dil', 'tr'));
    }
    $g = [];
    if ($_SERVER['REQUEST_METHOD'] === 'POST') {
        // Başka siteden istek gönderilemesin: özel başlık + aynı köken.
        $koken = $_SERVER['HTTP_ORIGIN'] ?? '';
        $ana = parse_url($koken, PHP_URL_HOST) . (parse_url($koken, PHP_URL_PORT) ? ':' . parse_url($koken, PHP_URL_PORT) : '');
        if (($_SERVER['HTTP_X_NOBETTO'] ?? '') !== '1' || ($koken !== '' && $ana !== ($_SERVER['HTTP_HOST'] ?? ''))) {
            hata('İstek reddedildi', 403);
        }
        // Görsel ve Excel yükleme daha büyük; gerisi küçük kalır.
        $govde = file_get_contents('php://input', false, null, 0, in_array($is, ['gorsel_yukle', 'aktar_onizle', 'aktar_uygula', 'taslak_onizle', 'taslak_uygula'], true) ? 3 * 1048576 : 20000);
        $g = json_decode($govde ?: '{}', true);
        if (!is_array($g)) {
            hata('Geçersiz istek');
        }
    } elseif ($is === 'o365_basla' || $is === 'o365_donus') {
        // Tarayıcı yönlendirmesi: sonuç JSON değil, uygulamaya dönüş.
        try {
            if ($is === 'o365_basla') {
                o365_basla();
            }
            oturum_ac(o365_donus(), OTURUM_GUN_O365);
            header('Location: ./', true, 302);
        } catch (Hata $x) {
            header('Location: ./#hata=' . rawurlencode(c($x->getMessage())), true, 302);
        }
        exit;
    } elseif (in_array($is, ['gorsel', 'takvim', 'nobet', 'pano', 'disa_aktar', 'manifest'], true)) {
        get_islemi($is);
        exit;
    } elseif ($is !== 'durum' && $is !== 'giris_bilgisi') {
        hata('Bu işlem için POST gerekli', 405);
    }
    $sonuc = calistir($is, $g);
    echo json_encode(['tamam' => true] + $sonuc, JSON_UNESCAPED_UNICODE);
} catch (Throwable $x) {
    try {
        if (vt()->inTransaction()) {
            vt()->exec('ROLLBACK');
        } else {
            @vt()->exec('ROLLBACK'); // BEGIN IMMEDIATE elle açıldıysa
        }
    } catch (Throwable) {
    }
    if ($x instanceof Hata) {
        http_response_code($x->getCode());
        echo json_encode(['hata' => c($x->getMessage())], JSON_UNESCAPED_UNICODE);
    } else {
        error_log('nobetto: ' . $x->getMessage() . ' @ ' . basename($x->getFile()) . ':' . $x->getLine());
        http_response_code(500);
        echo json_encode(['hata' => c('Sunucuda bir sorun oldu')], JSON_UNESCAPED_UNICODE);
    }
}
