<?php
// Nöbet hesabının sunucu karşılığı (e-posta, takvim, rapor, API için). Kuralları src/motor.js ile AYNIDIR;
// test/karsilastir.mjs ikisini rastgele verilerle karşılaştırır. Birini değiştirirsen öbürünü de değiştir.
declare(strict_types=1);

function gun_no(string $tarih): int
{
    return intdiv(strtotime($tarih . ' 00:00:00 UTC'), 86400);
}

function gun_tarih(int $no): string
{
    return gmdate('Y-m-d', $no * 86400);
}

/** 0 = Pazartesi */
function hafta_gunu(int $no): int
{
    return ((($no + 3) % 7) + 7) % 7;
}

/**
 * Model dizisi:
 *  siralar: [{id, ekip, baslangic, saat, periyot, kisiler[], haftaSonu[]|null, yedek[]|null}]
 *  degisiklikler: [{id, ekip, kisi, yerine, baslangic, bitis, basSaat, sonSaat}]
 *  yokluklar: [{kisi, baslangic, bitis}]
 *  kisiler: [id => true]   ekipUyeleri: [ekip => [kisi,...]]
 *  simdi: {tarih, saat}
 */
function motor_sirala(array $m): array
{
    usort($m['siralar'], fn ($a, $b) => strcmp($a['baslangic'], $b['baslangic']) ?: $a['id'] <=> $b['id']);
    return $m;
}

function gecerli_sira(array $m, int $ekip, int $g): ?array
{
    $s = gun_tarih($g);
    $bulunan = null;
    foreach ($m['siralar'] as $x) {
        if ($x['ekip'] === $ekip && $x['baslangic'] <= $s) {
            $bulunan = $x;
        }
    }
    return $bulunan;
}

function hafta_ici_sayisi(int $ilk, int $g): int
{
    $tam = intdiv($g - $ilk, 7);
    $n = $tam * 5;
    for ($x = $ilk + $tam * 7; $x < $g; $x++) {
        if (hafta_gunu($x) < 5) {
            $n++;
        }
    }
    return $n;
}

function rota(array $m, int $ekip, int $g): ?array
{
    $s = gecerli_sira($m, $ekip, $g);
    if (!$s || !$s['kisiler']) {
        return null;
    }
    $ilk = gun_no($s['baslangic']);
    $periyot = $s['periyot'] ?: 7;
    $ayri = !empty($s['haftaSonu']);
    $liste = $s['kisiler'];
    if ($ayri && hafta_gunu($g) > 4) {
        $cumartesi = hafta_gunu($g) === 5 ? $g : $g - 1;
        $ilkCumartesi = $ilk - 1 + ((5 - hafta_gunu($ilk - 1) + 7) % 7);
        $liste = $s['haftaSonu'];
        $idx = max(0, (int) floor(($cumartesi - $ilkCumartesi) / 7));
    } elseif ($ayri && $periyot < 7) {
        $idx = intdiv(hafta_ici_sayisi($ilk, $g), $periyot);
    } else {
        $idx = intdiv($g - $ilk, $periyot);
    }
    $asil = $liste[$idx % count($liste)];
    $yedek = null;
    if (!empty($s['yedek'])) {
        $y = $s['yedek'];
        $yedek = $y[$idx % count($y)];
        if ($yedek === $asil) {
            $yedek = $y[($idx + 1) % count($y)];
        }
        if ($yedek === $asil) {
            $yedek = null;
        }
    }
    return ['asil' => $asil, 'yedek' => $yedek, 'sira' => $liste, 'saat' => $s['saat']];
}

function gecerli_rota(array $m, int $ekip, int $g): ?array
{
    $r = rota($m, $ekip, $g);
    if ($r && $g === gun_no($m['simdi']['tarih']) && strcmp($m['simdi']['saat'], $r['saat']) < 0) {
        $dun = rota($m, $ekip, $g - 1);
        if ($dun && $dun['asil'] !== $r['asil']) {
            return $dun;
        }
    }
    return $r;
}

function gun_degisikligi(array $m, int $ekip, string $s, bool $saatlik): ?array
{
    $d = null;
    foreach ($m['degisiklikler'] as $x) {
        if ($x['ekip'] === $ekip && !empty($x['basSaat']) === $saatlik && $x['baslangic'] <= $s && $s <= $x['bitis'] && (!$d || $x['id'] > $d['id'])) {
            $d = $x;
        }
    }
    return $d;
}

function yok_mu(array $m, int $kisi, string $ilk, ?string $son = null): bool
{
    $son ??= $ilk;
    foreach ($m['yokluklar'] as $y) {
        if ($y['kisi'] === $kisi && $y['baslangic'] <= $son && $y['bitis'] >= $ilk) {
            return true;
        }
    }
    return false;
}

/** Gün için ['asil' => id|null, 'yedek' => id|null, 'degisti' => bool]. */
function nobet(array $m, int $ekip, string $tarih): array
{
    $d = gun_degisikligi($m, $ekip, $tarih, false);
    $r = gecerli_rota($m, $ekip, gun_no($tarih));
    $var = fn ($id) => $id !== null && isset($m['kisiler'][$id]);
    $asil = $d && $var($d['kisi']) ? $d['kisi'] : ($r['asil'] ?? null);
    if (!$var($asil)) {
        return ['asil' => null, 'yedek' => null, 'degisti' => false];
    }
    $uygun = fn ($id) => $id && $id !== $asil && $id !== ($d['yerine'] ?? null) && $var($id) && !yok_mu($m, $id, $tarih);
    $yedek = null;
    if ($uygun($r['yedek'] ?? null)) {
        $yedek = $r['yedek'];
    } else {
        $sira = $r['sira'] ?? ($m['ekipUyeleri'][$ekip] ?? []);
        $n = count($sira);
        if ($n) {
            $bas = array_search($asil, $sira, true);
            $bas = $bas === false ? 0 : $bas;
            for ($a = 1; $a <= $n; $a++) {
                $id = $sira[($bas - $a + $n * 2) % $n];
                if ($uygun($id)) {
                    $yedek = $id;
                    break;
                }
            }
        }
    }
    return ['asil' => $asil, 'yedek' => $yedek, 'degisti' => (bool) ($d && $d['kisi'] === $asil)];
}

/** Veritabanından modeli kurar. $ilk: bu tarihten sonra biten değişiklikler. */
function motor_modeli(string $ilk = '2000-01-01'): array
{
    $m = ['siralar' => [], 'degisiklikler' => [], 'yokluklar' => [], 'kisiler' => [], 'ekipUyeleri' => [], 'simdi' => ['tarih' => date('Y-m-d'), 'saat' => date('H:i')]];
    foreach (sor('SELECT id FROM kisiler WHERE aktif = 1') as $k) {
        $m['kisiler'][(int) $k['id']] = true;
    }
    foreach (sor('SELECT * FROM uyelikler WHERE aktif = 1 ORDER BY id') as $u) {
        if (isset($m['kisiler'][(int) $u['kisi_id']])) {
            $m['ekipUyeleri'][(int) $u['ekip_id']][] = (int) $u['kisi_id'];
        }
    }
    foreach (sor('SELECT * FROM siralar ORDER BY baslangic_tarihi, id') as $s) {
        $m['siralar'][] = sira_satiri($s);
    }
    foreach (sor('SELECT * FROM degisiklikler WHERE iptal_zamani IS NULL AND bitis_tarihi >= ? ORDER BY id', [$ilk]) as $d) {
        $m['degisiklikler'][] = degisiklik_satiri($d);
    }
    foreach (sor('SELECT * FROM yokluklar WHERE iptal_zamani IS NULL AND bitis_tarihi >= ? ORDER BY id', [$ilk]) as $y) {
        $m['yokluklar'][] = ['id' => (int) $y['id'], 'kisi' => (int) $y['kisi_id'], 'baslangic' => $y['baslangic_tarihi'], 'bitis' => $y['bitis_tarihi']];
    }
    return $m;
}

function sira_satiri(array $s): array
{
    $liste = fn ($v) => $v ? array_map('intval', json_decode((string) $v, true) ?: []) : null;
    return [
        'id' => (int) $s['id'], 'ekip' => (int) $s['ekip_id'], 'baslangic' => $s['baslangic_tarihi'], 'saat' => $s['devir_saati'],
        'periyot' => (int) ($s['periyot_gun'] ?? 7), 'kisiler' => $liste($s['kisi_sirasi']) ?? [],
        'haftaSonu' => $liste($s['haftasonu_sirasi'] ?? null), 'yedek' => $liste($s['yedek_sirasi'] ?? null),
    ];
}

function degisiklik_satiri(array $d): array
{
    return [
        'id' => (int) $d['id'], 'ekip' => (int) $d['ekip_id'], 'kisi' => (int) $d['kisi_id'], 'yerine' => $d['yerine_id'] === null ? null : (int) $d['yerine_id'],
        'baslangic' => $d['baslangic_tarihi'], 'bitis' => $d['bitis_tarihi'], 'basSaat' => $d['baslangic_saati'], 'sonSaat' => $d['bitis_saati'],
        'kaynak' => $d['kaynak'] ?? 'elle',
    ];
}
