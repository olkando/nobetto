#!/bin/sh
# Sunucu sınamaları: yetki kuralları ve Microsoft girişi (sahte bir Microsoft ile). Gerçek veriye dokunmaz.
# Kullanım:  sh test/sina.sh            (PHP 8.1+ ve python3 gerekir; PHP=/yol/php ile seçilebilir)
KOK=$(cd "$(dirname "$0")/.." && pwd)
G=$(mktemp -d)
export PHP=${PHP:-php}
A= B= C= D=
trap 'kill $A $B $C $D 2>/dev/null; wait 2>/dev/null; rm -rf "$G"' EXIT

mkdir -p "$G/site" "$G/sahte" "$G/a" "$G/b"
printf '<?php require "%s/sunucu/api.php";\n' "$KOK" > "$G/site/api.php"
printf '<!doctype html><html lang="{{DIL}}"><head><meta name="robots" content="{{ROBOTS}}"><title>{{BASLIK}}</title>{{EK}}<link rel="icon" href="{{SIMGE}}"></head><body>{{AD}}</body></html>' > "$G/site/sablon.html"
printf '<?php require "%s/sunucu/sayfa.php"; sayfa_goster(__DIR__ . "/sablon.html");\n' "$KOK" > "$G/site/index.php"
mkdir -p "$G/c"
cp "$KOK/test/sahte-microsoft.php" "$G/sahte/mock.php"
export KURULUM="$KOK/sunucu/kurulum.php"

NOBETTO_VERI="$G/a/veri" "$PHP" -d variables_order=EGPCS -S 127.0.0.1:8471 -t "$G/site" > "$G/a.log" 2>&1 &
A=$!
"$PHP" -S 127.0.0.1:8473 "$G/sahte/mock.php" > "$G/s.log" 2>&1 &
B=$!
NOBETTO_VERI="$G/b/veri" NOBETTO_MS_GIRIS=http://127.0.0.1:8473 NOBETTO_MS_GRAPH=http://127.0.0.1:8473/v1.0 \
  "$PHP" -d variables_order=EGPCS -S 127.0.0.1:8472 -t "$G/site" > "$G/b.log" 2>&1 &
C=$!
NOBETTO_VERI="$G/c/veri" "$PHP" -d variables_order=EGPCS -S 127.0.0.1:8474 -t "$G/site" > "$G/c.log" 2>&1 &
D=$!
for p in 8471 8472 8473 8474; do
  curl -s --retry 20 --retry-connrefused --retry-delay 1 -o /dev/null "http://127.0.0.1:$p/"
done

echo "== yetki"
VERI_KOKU="$G/a" ADRES=http://127.0.0.1:8471/ python3 -I "$KOK/test/yetki.py"
echo "== Microsoft girişi"
SAHTE="$G/sahte" VERI="$G/b/veri" ADRES=http://127.0.0.1:8472/ python3 -I "$KOK/test/giris.py"
echo "== özellikler"
VERI="$G/c/veri" ADRES=http://127.0.0.1:8474/ SUNUCU="$KOK/sunucu" python3 -W ignore -I "$KOK/test/ozellik.py"
grep -hiE "PHP (warn|fatal|deprecat|parse|notice)" "$G"/*.log | head -5
