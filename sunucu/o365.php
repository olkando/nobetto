<?php
// Microsoft 365 (Entra ID) ile giriş ve dizinden ekip eşitleme.
// Giriş: OpenID Connect, yetki kodu + PKCE. Dizin okuma: uygulama izni (User.Read.All, GroupMember.Read.All).
declare(strict_types=1);

function ms_giris_adresi(): string
{
    return getenv('NOBETTO_MS_GIRIS') ?: 'https://login.microsoftonline.com'; // ortam değişkeni yalnız sınama için
}

function ms_graph_adresi(): string
{
    return getenv('NOBETTO_MS_GRAPH') ?: 'https://graph.microsoft.com/v1.0';
}

function o365_hazir(): bool
{
    return ayar('o365_acik') === '1' && ayar('o365_kiraci') !== '' && ayar('o365_istemci') !== '' && ayar('o365_sir') !== '';
}

function ms_istek(string $url, ?array $form = null, ?string $jeton = null): array
{
    $c = curl_init($url);
    $b = ['Accept: application/json'];
    if ($jeton) {
        $b[] = 'Authorization: Bearer ' . $jeton;
    }
    curl_setopt_array($c, [CURLOPT_RETURNTRANSFER => true, CURLOPT_TIMEOUT => 20, CURLOPT_CONNECTTIMEOUT => 8, CURLOPT_HTTPHEADER => $b, CURLOPT_FOLLOWLOCATION => false]);
    if ($form !== null) {
        curl_setopt($c, CURLOPT_POSTFIELDS, http_build_query($form));
    }
    if ($vekil = getenv('NOBETTO_PROXY')) { // şirket internete vekil sunucudan çıkıyorsa
        curl_setopt($c, CURLOPT_PROXY, $vekil);
    }
    $govde = curl_exec($c);
    $kod = (int) curl_getinfo($c, CURLINFO_RESPONSE_CODE);
    $v = is_string($govde) ? json_decode($govde, true) : null;
    if ($kod < 200 || $kod >= 300 || !is_array($v)) {
        // Sır ya da jeton günlüğe yazılmaz; yalnız Microsoft'un hata kodu.
        $ne = $v['error_description'] ?? $v['error']['message'] ?? $v['error'] ?? curl_error($c);
        $ne = is_string($ne) ? trim(explode("\n", $ne)[0]) : 'bilinmeyen';
        error_log('nobetto o365: HTTP ' . $kod . ' ' . mb_substr($ne, 0, 200));
        hata(c('Microsoft yanıtı: {h}', ['h' => ($kod ?: c('bağlantı yok')) . ' ' . mb_substr($ne, 0, 160)]), 502);
    }
    return $v;
}

function ms_jeton(array $form): array
{
    return ms_istek(ms_giris_adresi() . '/' . ayar('o365_kiraci') . '/oauth2/v2.0/token', $form + [
        'client_id' => ayar('o365_istemci'), 'client_secret' => ayar('o365_sir'),
    ]);
}

function ms_uygulama_jetonu(): string
{
    static $j = null;
    return $j ??= ms_jeton(['grant_type' => 'client_credentials', 'scope' => 'https://graph.microsoft.com/.default'])['access_token'];
}

/** Bütün sayfaları toplar. */
function ms_liste(string $url): array
{
    $hepsi = [];
    for ($sayfa = 0; $url && $sayfa < 200; $sayfa++) {
        $v = ms_istek($url, null, ms_uygulama_jetonu());
        $hepsi = array_merge($hepsi, $v['value'] ?? []);
        $sonraki = $v['@odata.nextLink'] ?? null;
        // Jeton yalnız Graph'a gider.
        $url = is_string($sonraki) && str_starts_with($sonraki, ms_graph_adresi()) ? $sonraki : null;
    }
    return $hepsi;
}

const MS_ALANLAR = 'id,displayName,mail,userPrincipalName,mobilePhone,businessPhones,accountEnabled,userType,onPremisesDistinguishedName,department,jobTitle';

function ms_kullanicilar(): array
{
    $k = [];
    foreach (ms_liste(ms_graph_adresi() . '/users?$top=999&$select=' . MS_ALANLAR) as $u) {
        $k[$u['id']] = $u;
    }
    return $k;
}

function ms_kullanici(string $kimlik): array
{
    return ms_istek(ms_graph_adresi() . '/users/' . rawurlencode($kimlik) . '?$select=' . MS_ALANLAR, null, ms_uygulama_jetonu());
}

function ms_grup_uyeleri(string $grup): array
{
    static $bellek = [];
    return $bellek[$grup] ??= array_flip(array_column(
        ms_liste(ms_graph_adresi() . '/groups/' . rawurlencode($grup) . '/transitiveMembers?$top=999&$select=id'),
        'id'
    ));
}

function dn_sade(string $dn): string
{
    return mb_strtolower(preg_replace('/\s*([,=])\s*/u', '$1', trim($dn)));
}

/** Kullanıcı bu kurala (OU ya da grup) uyuyor mu? */
function kural_uyar(array $kural, array $u): bool
{
    if ($kural['tur'] === 'grup') {
        return isset(ms_grup_uyeleri($kural['deger'])[$u['id']]);
    }
    $dn = dn_sade((string) ($u['onPremisesDistinguishedName'] ?? ''));
    return $dn !== '' && str_ends_with($dn, ',' . dn_sade($kural['deger'])); // alt OU'lar dahil
}

function kurallar(?int $ekip = null): array
{
    return sor('SELECT k.* FROM dizin_kurallari k JOIN ekipler e ON e.id = k.ekip_id AND e.aktif = 1
                WHERE k.aktif = 1' . ($ekip ? ' AND k.ekip_id = ' . $ekip : '') . ' ORDER BY k.id')->fetchAll();
}

function lider_kurallari(): array
{
    return sor('SELECT * FROM lider_kurallari WHERE aktif = 1 ORDER BY id')->fetchAll();
}

/** Genel "lider OU'su / grubu" kuralına uyuyor mu? */
function genel_lider_mi(array $u): bool
{
    foreach (lider_kurallari() as $k) {
        if (kural_uyar($k, $u)) {
            return true;
        }
    }
    return false;
}

/**
 * Genel lider kuralındaki kişinin ekibi yoksa açar. Yönetici sonradan kapattıysa yeniden açılmaz.
 * Kuraldan çıkan kişi, kendiliğinden açılan ekipte sorumluluktan düşer.
 */
function lider_ekibi(int $kisi, array $u, bool $lider): void
{
    $acilan = sor('SELECT * FROM ekipler WHERE otomatik_kisi_id = ?', [$kisi])->fetch();
    if (!$lider) {
        if ($acilan) {
            sor("UPDATE uyelikler SET rol = 'uye', kaynak = 'elle' WHERE ekip_id = ? AND kisi_id = ? AND rol = 'sorumlu' AND kaynak = 'dizin'", [$acilan['id'], $kisi]);
        }
        return;
    }
    if ($acilan) {
        if ($acilan['aktif']) {
            uyelik_dizinden((int) $acilan['id'], $kisi, true);
        }
        return;
    }
    if (sor("SELECT 1 FROM uyelikler u JOIN ekipler e ON e.id = u.ekip_id AND e.aktif = 1
             WHERE u.kisi_id = ? AND u.aktif = 1 AND u.rol = 'sorumlu'", [$kisi])->fetch()) {
        return; // zaten bir ekibin sorumlusu
    }
    $adi = mb_substr(trim((string) ($u['department'] ?? '')), 0, 40);
    $kisiAdi = (string) sor('SELECT ad FROM kisiler WHERE id = ?', [$kisi])->fetchColumn();
    if ($adi === '') {
        $adi = mb_substr($kisiAdi, 0, 40) . ' ekibi';
    } elseif (sor('SELECT 1 FROM ekipler WHERE aktif = 1 AND ad = ?', [$adi])->fetch()) {
        $adi = mb_substr($adi . ' · ' . $kisiAdi, 0, 60);
    }
    $renkler = ['mavi', 'turkuaz', 'mercan', 'mor', 'yesil', 'bal', 'gul'];
    $renk = $renkler[(int) sor('SELECT COUNT(*) FROM ekipler')->fetchColumn() % count($renkler)];
    $ekip = ekle('ekipler', ['ad' => $adi, 'renk' => $renk, 'otomatik_kisi_id' => $kisi, 'olusturma_zamani' => simdi()]);
    uyelik_dizinden($ekip, $kisi, true);
    defter($kisi, 'ekip_kendiliginden_acildi', ['ekip' => $ekip, 'ad' => $adi]);
}

/** AD'de yöneticisi bu kişi olanlar (Graph directReports). */
function ms_bagli_kisiler(string $kimlik): array
{
    $liste = ms_liste(ms_graph_adresi() . '/users/' . rawurlencode($kimlik) . '/directReports?$select=' . MS_ALANLAR);
    return array_values(array_filter($liste, fn ($u) => !empty($u['userPrincipalName']) && kullanilabilir($u)));
}

/** Dizinde ad ya da e-posta başlangıcıyla arama. */
function ms_ara(string $q): array
{
    $q = str_replace("'", "''", $q);
    $suzgec = "startswith(displayName,'$q') or startswith(mail,'$q') or startswith(userPrincipalName,'$q')";
    $v = ms_istek(ms_graph_adresi() . '/users?$top=20&$select=' . MS_ALANLAR . '&$filter=' . rawurlencode($suzgec), null, ms_uygulama_jetonu());
    return array_values(array_filter($v['value'] ?? [], 'kullanilabilir'));
}

function kullanilabilir(array $u): bool
{
    return ($u['accountEnabled'] ?? true) !== false && ($u['userType'] ?? 'Member') !== 'Guest';
}

/**
 * Dizindeki kişiyi bizdeki hesaba bağlar ya da açar. Dönen: kisi_id, atlanacaksa null.
 * Parolalı ya da yönetici bir yerel hesaba e-posta benzerliğiyle ASLA bağlanılmaz (hesap ele geçirme kapısı).
 */
function kisi_dizinden(array $u): ?int
{
    $eposta = mb_strtolower((string) ($u['mail'] ?: $u['userPrincipalName'] ?? ''));
    if ($eposta === '') {
        return null;
    }
    $tel = trim((string) ($u['mobilePhone'] ?: ($u['businessPhones'][0] ?? '')));
    $ad = mb_substr(trim((string) ($u['displayName'] ?? '')) ?: $eposta, 0, 80);
    $dn = (string) ($u['onPremisesDistinguishedName'] ?? '');
    $k = sor('SELECT * FROM kisiler WHERE dizin_kimligi = ?', [$u['id']])->fetch();
    if (!$k) {
        $k = sor('SELECT * FROM kisiler WHERE eposta = ?', [$eposta])->fetch();
        if ($k && ($k['parola'] !== null || $k['yonetici'] || $k['dizin_kimligi'] !== null)) {
            return null;
        }
    }
    if (!$k) {
        return ekle('kisiler', ['ad' => $ad, 'eposta' => $eposta, 'telefon' => mb_substr($tel, 0, 30), 'dizin_kimligi' => $u['id'], 'dizin_dn' => $dn, 'olusturma_zamani' => simdi()]);
    }
    if (sor('SELECT 1 FROM kisiler WHERE eposta = ? AND id <> ?', [$eposta, $k['id']])->fetch()) {
        $eposta = $k['eposta'];
    }
    sor('UPDATE kisiler SET ad = ?, eposta = ?, telefon = ?, dizin_kimligi = ?, dizin_dn = ?, aktif = 1 WHERE id = ?',
        [$ad, $eposta, mb_substr($tel !== '' ? $tel : $k['telefon'], 0, 30), $u['id'], $dn, $k['id']]);
    return (int) $k['id'];
}

/** Dizin kurallarıyla gelen üyeliği yazar. */
function uyelik_dizinden(int $ekip, int $kisi, bool $lider): bool
{
    $u = sor('SELECT * FROM uyelikler WHERE ekip_id = ? AND kisi_id = ?', [$ekip, $kisi])->fetch();
    if (!$u) {
        ekle('uyelikler', ['ekip_id' => $ekip, 'kisi_id' => $kisi, 'rol' => $lider ? 'sorumlu' : 'uye', 'kaynak' => 'dizin', 'olusturma_zamani' => simdi()]);
        return true;
    }
    // Lider kuralı rolü belirler; elle verilen vekillik korunur.
    $rol = $lider ? 'sorumlu' : ($u['rol'] === 'sorumlu' && $u['kaynak'] === 'dizin' ? 'uye' : $u['rol']);
    $kaynak = $lider ? 'dizin' : $u['kaynak'];
    if ($u['aktif'] && $rol === $u['rol'] && $kaynak === $u['kaynak']) {
        return false;
    }
    sor('UPDATE uyelikler SET aktif = 1, rol = ?, kaynak = ? WHERE id = ?', [$rol, $kaynak, $u['id']]);
    return !$u['aktif'];
}

/** Kuralı olan ekipleri dizine göre günceller. $ekipler boşsa hepsi. */
function dizin_esitle(array $ekipler = []): array
{
    @set_time_limit(180); // büyük dizinde birkaç sayfa okunur
    $hepsi = ms_kullanicilar();
    if (!$hepsi) {
        hata('Dizinden hiç kullanıcı gelmedi; hiçbir şey değiştirilmedi', 502);
    }
    $kurallar = kurallar();
    $gruplu = [];
    foreach ($kurallar as $k) {
        if (!$ekipler || in_array((int) $k['ekip_id'], $ekipler, true)) {
            $gruplu[(int) $k['ekip_id']][] = $k;
        }
    }
    // Önce dizinden okunacak her şey okunur; yazma sırasında ağ beklenmez.
    $plan = [];
    foreach ($gruplu as $ekip => $liste) {
        foreach ($hepsi as $u) {
            if (!kullanilabilir($u)) {
                continue;
            }
            foreach ($liste as $k) {
                if (kural_uyar($k, $u)) {
                    $plan[$ekip][$u['id']] = ($plan[$ekip][$u['id']] ?? false) || $k['rol'] === 'lider';
                }
            }
        }
        $plan[$ekip] ??= [];
    }

    $sahipler = [];
    foreach (sor('SELECT k.id, k.dizin_kimligi FROM ekipler e JOIN kisiler k ON k.id = e.otomatik_kisi_id WHERE e.aktif = 1')->fetchAll() as $k) {
        $u = $hepsi[$k['dizin_kimligi']] ?? null;
        $sahipler[(int) $k['id']] = [$u ?? [], $u && kullanilabilir($u) && genel_lider_mi($u)];
    }
    $sonuc = ['eklenen' => 0, 'cikarilan' => 0, 'atlanan' => []];
    vt()->exec('BEGIN IMMEDIATE');
    foreach ($sahipler as $id => [$u, $lider]) {
        lider_ekibi($id, $u, $lider);
    }
    foreach ($plan as $ekip => $kisiler) {
        $gorulen = [];
        foreach ($kisiler as $kimlik => $lider) {
            $id = kisi_dizinden($hepsi[$kimlik]);
            if ($id === null) {
                $sonuc['atlanan'][$kimlik] = $hepsi[$kimlik]['mail'] ?: $hepsi[$kimlik]['userPrincipalName'];
                continue;
            }
            $gorulen[$id] = true;
            $sonuc['eklenen'] += (int) uyelik_dizinden($ekip, $id, $lider);
        }
        foreach (sor("SELECT id, kisi_id FROM uyelikler WHERE ekip_id = ? AND aktif = 1 AND kaynak = 'dizin'", [$ekip])->fetchAll() as $u) {
            if (!isset($gorulen[(int) $u['kisi_id']])) {
                sor('UPDATE uyelikler SET aktif = 0 WHERE id = ?', [$u['id']]);
                $sonuc['cikarilan']++;
            }
        }
    }
    // Dizinde kapatılan ya da silinen hesabın oturumu düşer.
    foreach (sor('SELECT id, dizin_kimligi, yonetici FROM kisiler WHERE aktif = 1 AND dizin_kimligi IS NOT NULL')->fetchAll() as $k) {
        $u = $hepsi[$k['dizin_kimligi']] ?? null;
        if (!$u || ($u['accountEnabled'] ?? true) === false) {
            sor('UPDATE oturumlar SET iptal_zamani = ? WHERE kisi_id = ? AND iptal_zamani IS NULL', [simdi(), $k['id']]);
            if (!$k['yonetici']) {
                sor('UPDATE kisiler SET aktif = 0 WHERE id = ?', [$k['id']]);
            }
        }
    }
    vt()->exec('COMMIT');
    $sonuc['atlanan'] = array_values($sonuc['atlanan']);
    return $sonuc;
}

function donus_adresi(): string
{
    $yol = strtok($_SERVER['REQUEST_URI'] ?? '/api.php', '?');
    return (https() ? 'https://' : 'http://') . ($_SERVER['HTTP_HOST'] ?? '') . $yol . '?is=o365_donus';
}

function b64u(string $s): string
{
    return rtrim(strtr(base64_encode($s), '+/', '-_'), '=');
}

function o365_basla(): never
{
    if (!o365_hazir()) {
        hata('Microsoft ile giriş açık değil', 404);
    }
    $d = ['durum' => bin2hex(random_bytes(16)), 'tek' => bin2hex(random_bytes(16)), 'dogrulayici' => b64u(random_bytes(48))];
    setcookie('nobetto_o365', json_encode($d), ['expires' => time() + 600, 'path' => cerez_yolu(), 'secure' => https(), 'httponly' => true, 'samesite' => 'Lax']);
    header('Location: ' . ms_giris_adresi() . '/' . ayar('o365_kiraci') . '/oauth2/v2.0/authorize?' . http_build_query([
        'client_id' => ayar('o365_istemci'), 'response_type' => 'code', 'redirect_uri' => donus_adresi(), 'response_mode' => 'query',
        'scope' => 'openid profile email', 'state' => $d['durum'], 'nonce' => $d['tek'],
        'code_challenge' => b64u(hash('sha256', $d['dogrulayici'], true)), 'code_challenge_method' => 'S256',
    ]), true, 302);
    exit;
}

/** Dönüşte kimliği doğrular, yetkiye bakar ve kişi numarasını verir. */
function o365_donus(): int
{
    $d = json_decode((string) ($_COOKIE['nobetto_o365'] ?? ''), true);
    setcookie('nobetto_o365', '', ['expires' => 1, 'path' => cerez_yolu(), 'secure' => https(), 'httponly' => true, 'samesite' => 'Lax']);
    $durum = $_GET['state'] ?? '';
    $kod = $_GET['code'] ?? '';
    if (!o365_hazir() || !is_array($d) || !is_string($durum) || !hash_equals((string) ($d['durum'] ?? ''), $durum)) {
        hata('Giriş oturumu zaman aşımına uğradı, tekrar deneyin');
    }
    if (!is_string($kod) || $kod === '') {
        hata('Microsoft girişi tamamlanmadı');
    }
    $y = ms_jeton(['grant_type' => 'authorization_code', 'code' => $kod, 'scope' => 'openid profile email', 'redirect_uri' => donus_adresi(), 'code_verifier' => $d['dogrulayici']]);
    // Kimlik jetonu doğrudan Microsoft'tan TLS üzerinden alındı (OIDC 3.1.3.7); alanları denetlenir.
    $parca = explode('.', (string) ($y['id_token'] ?? ''));
    $c = count($parca) === 3 ? json_decode((string) base64_decode(strtr($parca[1], '-_', '+/')), true) : null;
    $kiraci = ayar('o365_kiraci');
    if (!is_array($c) || ($c['aud'] ?? '') !== ayar('o365_istemci') || ($c['tid'] ?? '') !== $kiraci
        || ($c['iss'] ?? '') !== ms_giris_adresi() . '/' . $kiraci . '/v2.0' || ($c['nonce'] ?? '') !== $d['tek']
        || ($c['exp'] ?? 0) < time() - 60 || empty($c['oid'])) {
        hata('Kimlik doğrulanamadı', 401);
    }
    $u = ms_kullanici((string) $c['oid']);
    if (!kullanilabilir($u)) {
        hata('Bu hesapla giriş yapılamaz', 403);
    }
    $uyan = [];
    foreach (kurallar() as $k) {
        if (kural_uyar($k, $u)) {
            $uyan[(int) $k['ekip_id']] = ($uyan[(int) $k['ekip_id']] ?? false) || $k['rol'] === 'lider';
        }
    }
    $genelLider = genel_lider_mi($u);
    $var = sor('SELECT * FROM kisiler WHERE dizin_kimligi = ? OR eposta = ?', [$u['id'], mb_strtolower((string) ($u['mail'] ?: $u['userPrincipalName']))])->fetch();
    if (!$uyan && !$genelLider && ayar('o365_herkes', '1') !== '1' && !($var && $var['dizin_kimligi'] === $u['id'] && $var['yonetici'])) {
        // Elle ekibe eklenmiş kişi de girebilir.
        if (!$var || !sor('SELECT 1 FROM uyelikler WHERE kisi_id = ? AND aktif = 1', [$var['id']])->fetch()) {
            hata('Bu uygulamaya giriş yetkiniz yok', 403);
        }
    }
    vt()->exec('BEGIN IMMEDIATE');
    $id = kisi_dizinden($u);
    if ($id === null) {
        vt()->exec('ROLLBACK');
        hata('Bu e-posta yerel bir hesaba ait; o hesabın parolasıyla girin', 409);
    }
    foreach ($uyan as $ekip => $lider) {
        uyelik_dizinden($ekip, $id, $lider);
    }
    lider_ekibi($id, $u, $genelLider);
    vt()->exec('COMMIT');
    defter($id, 'o365_giris');
    $liderOldugu = array_keys(array_filter($uyan));
    if ($liderOldugu) {
        try {
            dizin_esitle($liderOldugu); // lider girdiğinde ekibi güncel olsun
        } catch (Throwable $x) {
            error_log('nobetto o365: eşitleme ' . $x->getMessage());
        }
    }
    return $id;
}
