<?php
// Sınama için sahte Microsoft (giriş + Graph). Yalnız 127.0.0.1'de çalışır.
$D = __DIR__;
$kiraci = '11111111-1111-1111-1111-111111111111';
$kisiler = [
    'oid-lider'  => ['Lale Lider', 'lale@sirket.test', 'CN=Lale,OU=Liderler,OU=Network,DC=sirket,DC=local', '0500 900 00 01'],
    'oid-uye1'   => ['Umut Üye', 'umut@sirket.test', 'CN=Umut,OU=Network,DC=sirket,DC=local', '0500 900 00 02'],
    'oid-uye2'   => ['Ufuk Üye', 'ufuk@sirket.test', 'CN=Ufuk,OU=Network,DC=sirket,DC=local', ''],
    'oid-baska'  => ['Berk Başka', 'berk@sirket.test', 'CN=Berk,OU=Muhasebe,DC=sirket,DC=local', ''],
    'oid-kapali' => ['Kemal Kapalı', 'kemal@sirket.test', 'CN=Kemal,OU=Network,DC=sirket,DC=local', ''],
    'oid-misafir' => ['Misafir', 'misafir@disari.test', '', ''],
    'oid-taklit' => ['Taklitçi', 'yonetici@ornek.com', 'CN=T,OU=Network,DC=sirket,DC=local', ''],
    'oid-mudur' => ['Meral Müdür', 'meral@sirket.test', 'CN=Meral,OU=Mudurler,DC=sirket,DC=local', '0500 900 00 10'],
    'oid-bagli1' => ['Bora Bağlı', 'bora@sirket.test', 'CN=Bora,OU=Uygulama,DC=sirket,DC=local', '0500 900 00 11'],
    'oid-bagli2' => ["Banu O'Bağlı", 'banu@sirket.test', 'CN=Banu,OU=Uygulama,DC=sirket,DC=local', '0500 900 00 12'],
];
$bagli = ['oid-mudur' => ['oid-bagli1', 'oid-bagli2', 'oid-kapali']];
$durum = is_file("$D/durum.json") ? json_decode(file_get_contents("$D/durum.json"), true) : [];
function kul($id, $k, $durum)
{
    return ['id' => $id, 'displayName' => $k[0], 'mail' => $k[1], 'userPrincipalName' => $k[1], 'mobilePhone' => $k[3] ?: null, 'businessPhones' => [],
        'accountEnabled' => $id !== 'oid-kapali' && !in_array($id, $durum['kapali'] ?? [], true), 'userType' => $id === 'oid-misafir' ? 'Guest' : 'Member', 'onPremisesDistinguishedName' => $k[2] ?: null, 'jobTitle' => 'Uzman', 'department' => $id === 'oid-mudur' ? 'Uygulama Yönetimi' : null];
}
function b64($v)
{
    return rtrim(strtr(base64_encode(json_encode($v)), '+/', '-_'), '=');
}
$yol = parse_url($_SERVER['REQUEST_URI'], PHP_URL_PATH);
$kok = 'http://' . $_SERVER['HTTP_HOST'];
header('Content-Type: application/json');
if (str_ends_with($yol, '/authorize')) {
    // Kim olarak girileceği sahte-kim dosyasından okunur.
    $kim = trim(file_get_contents("$D/kim"));
    file_put_contents("$D/kod-" . $kim, json_encode(['nonce' => $_GET['nonce'], 'challenge' => $_GET['code_challenge'], 'aud' => $_GET['client_id']]));
    header('Location: ' . $_GET['redirect_uri'] . '&code=' . $kim . '&state=' . $_GET['state'], true, 302);
    exit;
}
if (str_ends_with($yol, '/token')) {
    if (($_POST['client_secret'] ?? '') !== 'dogru-sir') {
        http_response_code(401);
        echo json_encode(['error' => 'invalid_client', 'error_description' => 'AADSTS7000215: Invalid client secret.']);
        exit;
    }
    if ($_POST['grant_type'] === 'client_credentials') {
        echo json_encode(['access_token' => 'uygulama']);
        exit;
    }
    $kim = $_POST['code'];
    $k = json_decode(file_get_contents("$D/kod-" . basename($kim)), true);
    if (rtrim(strtr(base64_encode(hash('sha256', $_POST['code_verifier'], true)), '+/', '-_'), '=') !== $k['challenge']) {
        http_response_code(400);
        echo json_encode(['error' => 'pkce']);
        exit;
    }
    $c = ['aud' => $k['aud'], 'tid' => $durum['tid'] ?? $kiraci, 'iss' => "$kok/$kiraci/v2.0", 'nonce' => $k['nonce'], 'exp' => time() + 600, 'oid' => $kim];
    echo json_encode(['id_token' => 'x.' . b64($c) . '.y', 'access_token' => 'kisi']);
    exit;
}
if (($_SERVER['HTTP_AUTHORIZATION'] ?? '') !== 'Bearer uygulama') {
    http_response_code(401);
    echo '{"error":{"message":"jeton yok"}}';
    exit;
}
if (preg_match('~^/v1\.0/users/([\w-]+)/directReports$~', $yol, $m)) {
    echo json_encode(['value' => array_map(fn ($id) => kul($id, $kisiler[$id], $durum), $bagli[$m[1]] ?? [])]);
    exit;
}
if ($yol === '/v1.0/users' && isset($_GET['$filter'])) {
    if (!preg_match("~^startswith\(displayName,'((?:[^']|'')*)'\)~", $_GET['$filter'], $m)) {
        http_response_code(400);
        echo '{"error":{"message":"bozuk filtre"}}';
        exit;
    }
    $q = mb_strtolower(str_replace("''", "'", $m[1]));
    $v = [];
    foreach ($kisiler as $id => $k) {
        if (str_starts_with(mb_strtolower($k[0]), $q)) {
            $v[] = kul($id, $k, $durum);
        }
    }
    echo json_encode(['value' => $v]);
    exit;
}
if ($yol === '/v1.0/users') {
    $atla = (int) ($_GET['atla'] ?? 0);
    $hepsi = array_keys($kisiler);
    $v = ['value' => array_map(fn ($id) => kul($id, $kisiler[$id], $durum), array_slice($hepsi, $atla, 3))];
    if ($atla + 3 < count($hepsi)) {
        $v['@odata.nextLink'] = "$kok/v1.0/users?atla=" . ($atla + 3); // sayfalama sınansın
    }
    echo json_encode($v);
    exit;
}
if (preg_match('~^/v1\.0/users/([\w-]+)$~', $yol, $m) && isset($kisiler[$m[1]])) {
    echo json_encode(kul($m[1], $kisiler[$m[1]], $durum));
    exit;
}
if (str_contains($yol, '/transitiveMembers')) {
    echo json_encode(['value' => [['id' => 'oid-baska']]]);
    exit;
}
http_response_code(404);
echo '{"error":{"message":"yok"}}';
