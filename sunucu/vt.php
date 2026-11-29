<?php
// Veritabanı (SQLite). Klasör site kökünün DIŞINDA. Sınamada NOBETTO_VERI ortam değişkeniyle ayrı klasör.
declare(strict_types=1);

require_once __DIR__ . '/dil.php';

date_default_timezone_set('Europe/Istanbul'); // kurum ayarı okununca değişir (vt)

class Hata extends Exception
{
}

function hata(string $m, int $kod = 400): never
{
    throw new Hata($m, $kod);
}

/** Çerezler yalnız uygulamanın bulunduğu yola gider: aynı sunucudaki başka ürünler oturumu görmez. */
function cerez_yolu(): string
{
    return rtrim(str_replace('\\', '/', dirname((string) ($_SERVER['SCRIPT_NAME'] ?? '/'))), '/') . '/';
}

function vt_klasoru(): string
{
    $k = getenv('NOBETTO_VERI');
    return $k !== false && $k !== '' ? $k : dirname(__DIR__) . '/veri';
}

function vt(): PDO
{
    static $pdo = null;
    if ($pdo) {
        return $pdo;
    }
    $klasor = vt_klasoru();
    if (!is_dir($klasor) && !mkdir($klasor, 0700, true)) {
        throw new RuntimeException('Veri klasörü açılamadı');
    }
    umask(0077);
    $pdo = new PDO('sqlite:' . $klasor . '/nobetto.sqlite', null, null, [
        PDO::ATTR_ERRMODE => PDO::ERRMODE_EXCEPTION,
        PDO::ATTR_DEFAULT_FETCH_MODE => PDO::FETCH_ASSOC,
    ]);
    $pdo->exec('PRAGMA journal_mode=WAL; PRAGMA busy_timeout=5000; PRAGMA foreign_keys=ON; PRAGMA synchronous=NORMAL');
    vt_sema($pdo);
    $dilim = $pdo->query("SELECT deger FROM ayarlar WHERE ad = 'saat_dilimi'")->fetchColumn();
    if ($dilim && in_array($dilim, DateTimeZone::listIdentifiers(), true)) {
        date_default_timezone_set($dilim);
    }
    return $pdo;
}

function ayar(string $ad, string $yoksa = ''): string
{
    $v = sor('SELECT deger FROM ayarlar WHERE ad = ?', [$ad])->fetchColumn();
    return $v === false ? $yoksa : (string) $v;
}

function ayar_yaz(string $ad, string $deger): void
{
    sor('INSERT INTO ayarlar (ad, deger) VALUES (?, ?) ON CONFLICT (ad) DO UPDATE SET deger = excluded.deger', [$ad, $deger]);
}

/** Yönetici yokken tarayıcıdan ilk kurulum için sunucuda duran tek kullanımlık kod. */
function kurulum_kodu(): string
{
    $dosya = vt_klasoru() . '/kurulum-kodu.txt';
    if (!is_file($dosya)) {
        vt();
        umask(0077);
        file_put_contents($dosya, bin2hex(random_bytes(8)) . "\n", LOCK_EX);
    }
    return trim((string) file_get_contents($dosya));
}

// Hiçbir kayıt silinmez: iptal/pasif işaretlenir.
function vt_sema(PDO $p): void
{
    if ((int) $p->query('PRAGMA user_version')->fetchColumn() >= 4) {
        return;
    }
    $p->exec('BEGIN IMMEDIATE');
    $surum = (int) $p->query('PRAGMA user_version')->fetchColumn();
    if ($surum < 1) {
        $p->exec(<<<'SQL'
CREATE TABLE kisiler (
  id INTEGER PRIMARY KEY, ad TEXT NOT NULL, eposta TEXT NOT NULL, telefon TEXT NOT NULL DEFAULT '', yuz TEXT NOT NULL DEFAULT '',
  parola TEXT, yonetici INTEGER NOT NULL DEFAULT 0, aktif INTEGER NOT NULL DEFAULT 1, olusturma_zamani TEXT NOT NULL
);
CREATE UNIQUE INDEX kisiler_eposta_tekil ON kisiler (eposta);
CREATE TABLE ekipler (
  id INTEGER PRIMARY KEY, ad TEXT NOT NULL, renk TEXT NOT NULL, sistemler TEXT NOT NULL DEFAULT '', takma_adlar TEXT NOT NULL DEFAULT '',
  aktif INTEGER NOT NULL DEFAULT 1, olusturma_zamani TEXT NOT NULL
);
CREATE TABLE uyelikler (
  id INTEGER PRIMARY KEY, ekip_id INTEGER NOT NULL REFERENCES ekipler(id), kisi_id INTEGER NOT NULL REFERENCES kisiler(id),
  rol TEXT NOT NULL DEFAULT 'uye', aktif INTEGER NOT NULL DEFAULT 1, olusturma_zamani TEXT NOT NULL
);
CREATE UNIQUE INDEX uyelikler_ekip_kisi_tekil ON uyelikler (ekip_id, kisi_id);
CREATE TABLE siralar (
  id INTEGER PRIMARY KEY, ekip_id INTEGER NOT NULL REFERENCES ekipler(id), baslangic_tarihi TEXT NOT NULL, devir_saati TEXT NOT NULL,
  kisi_sirasi TEXT NOT NULL, yapan_id INTEGER NOT NULL, olusturma_zamani TEXT NOT NULL
);
CREATE INDEX siralar_ekip_dizin ON siralar (ekip_id, baslangic_tarihi);
CREATE TABLE degisiklikler (
  id INTEGER PRIMARY KEY, ekip_id INTEGER NOT NULL REFERENCES ekipler(id), kisi_id INTEGER NOT NULL REFERENCES kisiler(id), yerine_id INTEGER,
  baslangic_tarihi TEXT NOT NULL, bitis_tarihi TEXT NOT NULL, baslangic_saati TEXT, bitis_saati TEXT,
  yapan_id INTEGER NOT NULL, olusturma_zamani TEXT NOT NULL, iptal_zamani TEXT, iptal_eden_id INTEGER
);
CREATE INDEX degisiklikler_tarih_dizin ON degisiklikler (bitis_tarihi);
CREATE TABLE yokluklar (
  id INTEGER PRIMARY KEY, kisi_id INTEGER NOT NULL REFERENCES kisiler(id), baslangic_tarihi TEXT NOT NULL, bitis_tarihi TEXT NOT NULL,
  yapan_id INTEGER NOT NULL, olusturma_zamani TEXT NOT NULL, iptal_zamani TEXT, iptal_eden_id INTEGER
);
CREATE INDEX yokluklar_tarih_dizin ON yokluklar (bitis_tarihi);
CREATE TABLE oturumlar (
  id INTEGER PRIMARY KEY, kisi_id INTEGER NOT NULL REFERENCES kisiler(id), anahtar_ozeti TEXT NOT NULL,
  olusturma_zamani TEXT NOT NULL, son_gorulme_zamani TEXT NOT NULL, bitis_zamani INTEGER NOT NULL, iptal_zamani TEXT
);
CREATE UNIQUE INDEX oturumlar_ozet_tekil ON oturumlar (anahtar_ozeti);
CREATE TABLE davetler (
  id INTEGER PRIMARY KEY, kisi_id INTEGER, anahtar_ozeti TEXT NOT NULL, tur TEXT NOT NULL, bitis_zamani INTEGER NOT NULL,
  kullanilma_zamani TEXT, yapan_id INTEGER, olusturma_zamani TEXT NOT NULL
);
CREATE UNIQUE INDEX davetler_ozet_tekil ON davetler (anahtar_ozeti);
CREATE TABLE giris_denemeleri (id INTEGER PRIMARY KEY, eposta TEXT NOT NULL, ip TEXT NOT NULL, zaman INTEGER NOT NULL, basarili INTEGER NOT NULL DEFAULT 0);
CREATE INDEX giris_denemeleri_zaman_dizin ON giris_denemeleri (zaman);
CREATE TABLE olay_defteri (id INTEGER PRIMARY KEY, zaman TEXT NOT NULL, kisi_id INTEGER, islem TEXT NOT NULL, ayrinti TEXT NOT NULL);
PRAGMA user_version = 1;
SQL);
    }
    if ($surum < 2) { // Microsoft 365 ile giriş
        $p->exec(<<<'SQL'
ALTER TABLE kisiler ADD COLUMN dizin_kimligi TEXT;
ALTER TABLE kisiler ADD COLUMN dizin_dn TEXT;
CREATE UNIQUE INDEX kisiler_dizin_tekil ON kisiler (dizin_kimligi) WHERE dizin_kimligi IS NOT NULL;
ALTER TABLE uyelikler ADD COLUMN kaynak TEXT NOT NULL DEFAULT 'elle';
CREATE TABLE ayarlar (ad TEXT PRIMARY KEY, deger TEXT NOT NULL);
CREATE TABLE dizin_kurallari (
  id INTEGER PRIMARY KEY, ekip_id INTEGER NOT NULL REFERENCES ekipler(id), rol TEXT NOT NULL, tur TEXT NOT NULL, deger TEXT NOT NULL,
  aktif INTEGER NOT NULL DEFAULT 1, yapan_id INTEGER NOT NULL, olusturma_zamani TEXT NOT NULL
);
PRAGMA user_version = 2;
SQL);
    }
    if ($surum < 3) { // lider OU'su: giren lidere ekibi kendiliğinden açılır
        $p->exec(<<<'SQL'
CREATE TABLE lider_kurallari (
  id INTEGER PRIMARY KEY, tur TEXT NOT NULL, deger TEXT NOT NULL, aktif INTEGER NOT NULL DEFAULT 1, yapan_id INTEGER NOT NULL, olusturma_zamani TEXT NOT NULL
);
ALTER TABLE ekipler ADD COLUMN otomatik_kisi_id INTEGER;
PRAGMA user_version = 3;
SQL);
    }
    if ($surum < 4) { // esnek sıra, ekip notu, tatil, bildirim, takvim
        $p->exec(<<<'SQL'
ALTER TABLE siralar ADD COLUMN periyot_gun INTEGER NOT NULL DEFAULT 7;
ALTER TABLE siralar ADD COLUMN haftasonu_sirasi TEXT;
ALTER TABLE siralar ADD COLUMN yedek_sirasi TEXT;
ALTER TABLE ekipler ADD COLUMN notu TEXT NOT NULL DEFAULT '';
ALTER TABLE ekipler ADD COLUMN eposta TEXT NOT NULL DEFAULT '';
ALTER TABLE ekipler ADD COLUMN ust_ad TEXT NOT NULL DEFAULT '';
ALTER TABLE ekipler ADD COLUMN ust_telefon TEXT NOT NULL DEFAULT '';
ALTER TABLE kisiler ADD COLUMN takvim_ozeti TEXT;
ALTER TABLE kisiler ADD COLUMN bildirim INTEGER NOT NULL DEFAULT 1;
ALTER TABLE kisiler ADD COLUMN dil TEXT NOT NULL DEFAULT '';
ALTER TABLE degisiklikler ADD COLUMN kaynak TEXT NOT NULL DEFAULT 'elle';
CREATE TABLE tatiller (id INTEGER PRIMARY KEY, tarih TEXT NOT NULL, ad TEXT NOT NULL, aktif INTEGER NOT NULL DEFAULT 1, yapan_id INTEGER NOT NULL, olusturma_zamani TEXT NOT NULL);
CREATE TABLE bildirimler (
  id INTEGER PRIMARY KEY, anahtar TEXT NOT NULL, tur TEXT NOT NULL, kisi_id INTEGER, alici TEXT NOT NULL, konu TEXT NOT NULL, govde TEXT NOT NULL,
  durum TEXT NOT NULL DEFAULT 'bekliyor', deneme INTEGER NOT NULL DEFAULT 0, hata TEXT, olusturma_zamani TEXT NOT NULL, gonderim_zamani TEXT
);
CREATE UNIQUE INDEX bildirimler_anahtar_tekil ON bildirimler (anahtar);
PRAGMA user_version = 4;
SQL);
    }
    $p->exec('COMMIT');
}

function simdi(): string
{
    return date('Y-m-d H:i:s');
}

function sor(string $sql, array $d = []): PDOStatement
{
    $s = vt()->prepare($sql);
    $s->execute($d);
    return $s;
}

function ekle(string $tablo, array $d): int
{
    $s = array_keys($d);
    sor("INSERT INTO $tablo (" . implode(',', $s) . ') VALUES (' . implode(',', array_fill(0, count($s), '?')) . ')', array_values($d));
    return (int) vt()->lastInsertId();
}

function defter(?int $kisi, string $islem, array $ayrinti = []): void
{
    ekle('olay_defteri', ['zaman' => simdi(), 'kisi_id' => $kisi, 'islem' => $islem, 'ayrinti' => json_encode($ayrinti, JSON_UNESCAPED_UNICODE)]);
}

/** Tek kullanımlık bağlantı kodu üretir; veritabanında yalnız özeti durur. */
function davet_uret(?int $kisiId, string $tur, int $saat, ?int $yapan): string
{
    $kod = bin2hex(random_bytes(24));
    // Aynı kişi için açık eski bağlantılar geçersiz olur.
    sor('UPDATE davetler SET bitis_zamani = 0 WHERE kullanilma_zamani IS NULL AND kisi_id IS ?', [$kisiId]);
    ekle('davetler', [
        'kisi_id' => $kisiId, 'anahtar_ozeti' => hash('sha256', $kod), 'tur' => $tur,
        'bitis_zamani' => time() + $saat * 3600, 'yapan_id' => $yapan, 'olusturma_zamani' => simdi(),
    ]);
    return $kod;
}
