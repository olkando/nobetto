<?php
// karsilastir.mjs için: JSON modelleri okur, sunucu hesabının sonucunu yazar.
declare(strict_types=1);
require dirname(__DIR__) . '/sunucu/motor.php';

$sonuc = [];
foreach (json_decode(stream_get_contents(STDIN), true) as $d) {
    $m = $d['model'];
    $m['kisiler'] = array_fill_keys($m['kisiler'], true);
    $m = motor_sirala($m);
    $satir = [];
    foreach ($d['tarihler'] as $t) {
        foreach ($d['ekipler'] as $e) {
            $n = nobet($m, $e, $t);
            $satir[] = [$e, $t, $n['asil'], $n['yedek'], $n['degisti']];
        }
    }
    $sonuc[] = $satir;
}
echo json_encode($sonuc);
