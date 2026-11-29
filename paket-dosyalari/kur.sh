#!/usr/bin/env bash
# Nobetto'yu başka ürünlerin de çalıştığı bir Linux sunucuya http(s)://sunucu/nobetto/ olarak kurar.
# Install Nobetto under /nobetto on a Linux server that already runs other things.
#
#   sudo bash kur.sh --deneme     # hiçbir şeyi değiştirmeden ne yapacağını yazar / dry run
#   sudo bash kur.sh              # kurar / install
#   sudo bash /opt/nobetto/kur.sh guncelle    # yeni sürümü indirip uygular / update
#   sudo bash /opt/nobetto/kur.sh denetle     # çalışıyor mu / check
#   sudo bash /opt/nobetto/kur.sh kaldir      # yayından kaldırır, kayıtlar kalır / unpublish, keep data
#
# Şirket (joker) sertifikasıyla kendi adında https / own https name with a company (wildcard) certificate:
#   sudo bash /opt/nobetto/kur.sh sertifika --ad nobet.sirket.com --pfx sirket.pfx
#   sudo bash /opt/nobetto/kur.sh sertifika --ad nobet.sirket.com --crt zincirli.crt --anahtar gizli.key
#
# Seçenekler / options:  --yol /nobet   --adres https://sunucu.sirket.com   --paket dosya.zip
#
# İlkesi: yalnız EKLER. Mevcut PHP'yi yükseltmez, başka sitenin ayar dosyasına dokunmaz,
# web sunucusunu yeniden başlatmaz (kesintisiz yeniden yükler). Emin olamazsa değiştirmeden durur.

set -u
set -o pipefail

K="${NOBETTO_KOK:-}"                      # yalnız sınama: bütün sistem yollarının önüne eklenir
PORT="${NOBETTO_PORT:-80}"                # yalnız sınama
SPORT="${NOBETTO_SPORT:-443}"             # yalnız sınama
INDIRME="${NOBETTO_INDIRME:-https://github.com/olkando/nobetto/releases/latest/download}"
HEDEF="$K/opt/nobetto"
BILGI="$HEDEF/kurulum.bilgi"
CRON="$K/etc/cron.d/nobetto"
BURASI="$(cd "$(dirname "${BASH_SOURCE[0]}")" && pwd)"

EYLEM=kur; DENEME=0; YOL=/nobetto; ADRES=''; PAKET=''; SADI=''; CRT=''; ANAHTAR=''; PFX=''
while [ $# -gt 0 ]; do
  case "$1" in
    kur|guncelle|denetle|kaldir|sertifika) EYLEM="$1" ;;
    --deneme|--dry-run) DENEME=1 ;;
    --yol) YOL="${2:-}"; shift ;;
    --adres) ADRES="${2:-}"; shift ;;
    --paket) PAKET="${2:-}"; shift ;;
    --ad) SADI="${2:-}"; shift ;;
    --crt) CRT="${2:-}"; shift ;;
    --anahtar|--key) ANAHTAR="${2:-}"; shift ;;
    --pfx) PFX="${2:-}"; shift ;;
    -h|--help|--yardim) sed -n '2,19p' "${BASH_SOURCE[0]}"; exit 0 ;;
    *) echo "Bilinmeyen seçenek / unknown option: $1" >&2; exit 2 ;;
  esac
  shift
done

case "${NOBETTO_DIL:-${LC_ALL:-${LANG:-}}}" in en*|C|C.*|POSIX) DIL=en ;; *) DIL=tr ;; esac
m()   { if [ "$DIL" = tr ]; then printf '%s\n' "$1"; else printf '%s\n' "$2"; fi; }
ok()  { printf '  ✓ '; m "$1" "$2"; }
not() { printf '  ! '; m "$1" "$2"; }
DEGISTI=0
dur() {
  echo
  printf 'DURDU / STOPPED: '; m "$1" "$2"
  [ "$DEGISTI" = 0 ] && m "Sunucuda hiçbir şey değiştirilmedi." "Nothing on this server was changed."
  exit 1
}
# Sistemi değiştiren her komut buradan geçer; --deneme yalnız yazar.
yap() {
  if [ "$DENEME" = 1 ]; then printf '  [deneme] %s\n' "$*"; return 0; fi
  DEGISTI=1
  "$@"
}
var() { command -v "$1" >/dev/null 2>&1; }
# Betik nasıl biterse bitsin geçici klasör silinir (içinde gizli anahtar olabilir).
GECICILER=()
gecicileri_sil() { local k; for k in ${GECICILER[@]+"${GECICILER[@]}"}; do rm -rf -- "$k"; done; }
trap gecicileri_sil EXIT
gecici_sil() { GECICILER+=("$1"); }

[ "$(id -u)" = 0 ] || dur "Yönetici olarak çalıştırın: sudo bash kur.sh" "Run as root: sudo bash kur.sh"
case "$YOL" in /[a-z0-9]*) : ;; *) dur "--yol /nobetto gibi olmalı" "--yol must look like /nobetto" ;; esac
printf '%s' "$YOL" | grep -Eq '^/[a-z0-9][a-z0-9_-]{0,40}$' || dur "--yol yalnız küçük harf, rakam, - ve _ içerebilir" "--yol may only contain a-z, 0-9, - and _"

# ---------------------------------------------------------------- sunucuyu tanı
AILE=''; WEB=''; MODPHP=0; PHPBIN=''; SURUMPHP=''; SOKET=''; WEBKUL=''; FPM=''; APCTL=''; APSERVIS=''; PAKETLER=''

aile_bul() {
  [ -r "$K/etc/os-release" ] || dur "/etc/os-release yok; Linux dağıtımı tanınamadı" "cannot identify the Linux distribution"
  local kimlik
  kimlik="$(. "$K/etc/os-release"; echo "${ID:-} ${ID_LIKE:-}")"
  case " $kimlik " in
    *' debian '*|*' ubuntu '*) AILE=debian; APSERVIS=apache2 ;;
    *' rhel '*|*' fedora '*|*' centos '*|*' rocky '*|*' almalinux '*) AILE=rhel; APSERVIS=httpd ;;
    *) dur "Desteklenen: Ubuntu, Debian, Red Hat, Rocky, Alma. Bu sistem: $kimlik" "Supported: Ubuntu, Debian, RHEL, Rocky, Alma. This system: $kimlik" ;;
  esac
  if var apache2ctl; then APCTL=apache2ctl; elif var apachectl; then APCTL=apachectl; fi
}

# 80 ve 443'ü dinleyen programlar.
dinleyen() {
  ss -ltnpH 2>/dev/null | awk -v a=":$PORT" -v b=":$SPORT" '$4 ~ (a"$") || $4 ~ (b"$")' | grep -o '(("[^"]*"' | sed 's/(("//; s/"$//' | sort -u
}

web_bul() {
  local d
  d="$(dinleyen | tr '\n' ' ')"
  case " $d " in
    *' nginx '*) WEB=nginx ;;            # önde nginx varsa (Plesk gibi) karar onundur
    *' apache2 '*|*' httpd '*) WEB=apache ;;
    '  ') if [ -n "$APCTL" ]; then WEB=apache; elif var nginx; then WEB=nginx; else WEB=yok; fi ;;
    *) dur "80/443 kapısını şu program kullanıyor: $d. Bunu otomatik ayarlayamam (Docker ya da elle kurulum: KURULUM.md)." "Ports 80/443 are used by: $d. I cannot configure that automatically (use Docker or a manual install: INSTALL.md)." ;;
  esac
}

surum_sayi() { printf '%s' "$1" | awk -F. '{printf "%d%02d", $1, $2}'; }

php_bul() {
  if [ "$WEB" = apache ] && [ -n "$APCTL" ]; then
    local mods
    mods="$("$APCTL" -M 2>/dev/null || true)"
    if printf '%s' "$mods" | grep -Eq 'php[57]_module'; then
      dur "Apache eski bir PHP modülü (PHP 5/7) kullanıyor. Diğer ürünleriniz etkilenmesin diye PHP'ye dokunmuyorum. Çözüm: Docker ile kurulum ya da PHP 8.1+ olan bir sunucu." "Apache runs an old PHP module (PHP 5/7). I will not touch PHP because other products depend on it. Use Docker or a server with PHP 8.1+."
    fi
    printf '%s' "$mods" | grep -Eq 'php_module' && MODPHP=1
  fi
  if var php; then
    PHPBIN="$(command -v php)"
    SURUMPHP="$("$PHPBIN" -r 'echo PHP_MAJOR_VERSION.".".PHP_MINOR_VERSION;' 2>/dev/null)"
    [ -n "$SURUMPHP" ] || dur "php komutu çalışmıyor" "the php command does not run"
    [ "$(surum_sayi "$SURUMPHP")" -ge 801 ] || dur "Sunucuda PHP $SURUMPHP var; en az 8.1 gerekir. Başka ürünler bozulabileceği için yükseltmiyorum. Çözüm: Docker ile kurulum ya da PHP 8.1+ olan bir sunucu." "This server has PHP $SURUMPHP; 8.1+ is required. I will not upgrade it because other products may break. Use Docker or a server with PHP 8.1+."
  elif [ "$AILE" = debian ]; then
    SURUMPHP="$(apt-cache show php-fpm 2>/dev/null | grep -m1 '^Depends:' | grep -o 'php[0-9]\.[0-9]*-fpm' | grep -o '[0-9]\.[0-9]*')"
    [ -n "$SURUMPHP" ] || dur "Paket listesinde PHP bulunamadı; önce 'sudo apt-get update' çalıştırın" "PHP not found in the package list; run 'sudo apt-get update' first"
    [ "$(surum_sayi "$SURUMPHP")" -ge 801 ] || dur "Bu dağıtımın PHP sürümü $SURUMPHP; en az 8.1 gerekir (Ubuntu 22.04+ ya da Debian 12+)" "This distribution ships PHP $SURUMPHP; 8.1+ is required (Ubuntu 22.04+ or Debian 12+)"
  else
    SURUMPHP=8.2    # Red Hat ailesi: hiç PHP yokken 8.2 akışı açılır
  fi
}

ayar_oku() { grep -E "^[[:space:]]*$2[[:space:]]*=" "$1" 2>/dev/null | head -1 | sed -E 's/^[^=]*=[[:space:]]*//; s/[[:space:]]*(;.*)?$//'; }

calisma_bul() {
  local havuz
  if [ "$AILE" = debian ]; then havuz="$K/etc/php/$SURUMPHP/fpm/pool.d/www.conf"; FPM="php$SURUMPHP-fpm"; SOKET="$K/run/php/php$SURUMPHP-fpm.sock"
  else havuz="$K/etc/php-fpm.d/www.conf"; FPM=php-fpm; SOKET="$K/run/php-fpm/www.sock"; fi
  if [ "$MODPHP" = 1 ]; then
    FPM=''; SOKET=''
    if [ "$AILE" = debian ]; then WEBKUL="$(grep -E '^export APACHE_RUN_USER=' "$K/etc/apache2/envvars" 2>/dev/null | cut -d= -f2)"; WEBKUL="${WEBKUL:-www-data}"
    else WEBKUL="$(awk '$1=="User"{print $2}' "$K/etc/httpd/conf/httpd.conf" 2>/dev/null | tail -1)"; WEBKUL="${WEBKUL:-apache}"; fi
    return
  fi
  local dinle
  dinle="$(ayar_oku "$havuz" listen)"
  [ -n "$dinle" ] && case "$dinle" in /*) SOKET="$dinle" ;; *:*|[0-9]*) SOKET="tcp:$dinle" ;; esac
  WEBKUL="$(ayar_oku "$havuz" user)"
  if [ -z "$WEBKUL" ]; then if [ "$AILE" = debian ]; then WEBKUL=www-data; else WEBKUL=apache; fi; fi
}

# Eksik olanlar. Kurulu olan hiçbir paket listeye girmez.
paket_bul() {
  local moduller='' e
  PAKETLER=''
  ekle() { case " $PAKETLER " in *" $1 "*) : ;; *) PAKETLER="$PAKETLER $1" ;; esac; }
  [ -n "$PHPBIN" ] && moduller="$("$PHPBIN" -m 2>/dev/null | tr 'A-Z' 'a-z')"
  yok() { ! printf '%s\n' "$moduller" | grep -qx "$1"; }
  if [ "$AILE" = debian ]; then
    local p="php$SURUMPHP"
    [ -n "$PHPBIN" ] || ekle "$p-cli"
    { yok pdo_sqlite || yok sqlite3; } && ekle "$p-sqlite3"
    for e in curl mbstring zip; do yok "$e" && ekle "$p-$e"; done
    yok simplexml && ekle "$p-xml"
    if [ "$MODPHP" = 0 ] && [ ! -e "$K/etc/php/$SURUMPHP/fpm/pool.d/www.conf" ]; then ekle "$p-fpm"; fi
    [ "$WEB" = yok ] && ekle apache2
    [ -d "$K/etc/cron.d" ] || ekle cron
  else
    [ -n "$PHPBIN" ] || { ekle php-cli; ekle php-common; }
    { yok pdo_sqlite || yok sqlite3; } && ekle php-pdo
    yok mbstring && ekle php-mbstring
    yok zip && ekle php-pecl-zip
    yok simplexml && ekle php-xml
    if [ "$MODPHP" = 0 ] && [ ! -e "$K/etc/php-fpm.d/www.conf" ]; then ekle php-fpm; fi
    [ "$WEB" = yok ] && ekle httpd
    [ -d "$K/etc/cron.d" ] || ekle cronie
  fi
  var unzip || ekle unzip
  var curl || ekle curl
  PAKETLER="${PAKETLER# }"
}

# Kurulum mevcut bir paketi yükseltecek ya da kaldıracaksa durur.
paket_kur() {
  [ -n "$PAKETLER" ] || { ok "Gereken programların hepsi kurulu" "All required programs are already installed"; return; }
  m "Kurulacak paketler: $PAKETLER" "Packages to install: $PAKETLER"
  local cikti
  if [ "$AILE" = debian ]; then
    cikti="$(LC_ALL=C apt-get install -s -y --no-install-recommends $PAKETLER 2>&1)" || dur "Paket listesi çözülemedi. 'sudo apt-get update' sonrası yeniden deneyin:
$cikti" "Could not resolve packages. Run 'sudo apt-get update' and retry:
$cikti"
    if printf '%s\n' "$cikti" | grep -Eq '^(Remv |Inst [^ ]+ \[)'; then
      dur "Bu kurulum sunucudaki mevcut paketleri yükseltecek ya da kaldıracak; diğer ürünleri etkileyebilir. Paketleri bakım zamanında siz kurun, sonra yeniden çalıştırın:
$(printf '%s\n' "$cikti" | grep -E '^(Remv |Inst [^ ]+ \[)' | head -20)" "Installing would upgrade or remove packages already on this server. Install them yourself in a maintenance window, then run again:
$(printf '%s\n' "$cikti" | grep -E '^(Remv |Inst [^ ]+ \[)' | head -20)"
    fi
    yap env DEBIAN_FRONTEND=noninteractive apt-get install -y --no-install-recommends $PAKETLER || dur "Paketler kurulamadı" "Package installation failed"
  else
    [ -n "$PHPBIN" ] || yap dnf module enable -y "php:$SURUMPHP" || dur "PHP $SURUMPHP akışı açılamadı" "Could not enable the PHP $SURUMPHP module stream"
    cikti="$(LC_ALL=C dnf install --assumeno $PAKETLER 2>&1 || true)"
    if printf '%s\n' "$cikti" | grep -Eq '^(Upgrading|Removing|Downgrading)'; then
      dur "Bu kurulum sunucudaki mevcut paketleri yükseltecek ya da kaldıracak; diğer ürünleri etkileyebilir. Paketleri bakım zamanında siz kurun, sonra yeniden çalıştırın: sudo dnf install $PAKETLER" "Installing would upgrade or remove existing packages. Do it yourself in a maintenance window, then run again: sudo dnf install $PAKETLER"
    fi
    yap dnf install -y $PAKETLER || dur "Paketler kurulamadı" "Package installation failed"
  fi
}

incele() {
  aile_bul; web_bul; php_bul; calisma_bul; paket_bul
  m "Sunucu: $AILE · web: $WEB · PHP: $SURUMPHP $([ "$MODPHP" = 1 ] && echo '(mod_php)' || echo '(php-fpm)') · web kullanıcısı: $WEBKUL" \
    "Server: $AILE · web: $WEB · PHP: $SURUMPHP $([ "$MODPHP" = 1 ] && echo '(mod_php)' || echo '(php-fpm)') · web user: $WEBKUL"
}

# ---------------------------------------------------------------- yoklama
iste() { curl -sk --max-time 15 -L --max-redirs 3 --connect-to '::127.0.0.1:' "$@"; }

# Uygulama bu adreste çalışıyor mu? Çalışan kökü yazar.
yokla() {
  local yol="$1" taban
  for taban in "http://127.0.0.1:$PORT$yol/" "https://127.0.0.1:$SPORT$yol/"; do
    if iste "$taban" 2>/dev/null | grep -q 'id="kok"' && iste "${taban}api.php?is=giris_bilgisi" 2>/dev/null | grep -q '"tamam":true'; then
      printf '%s' "$taban"; return 0
    fi
  done
  return 1
}

yol_bos_mu() {
  local kod
  kod="$(curl -s -o /dev/null -w '%{http_code}' --max-time 10 "http://127.0.0.1:$PORT$YOL/" 2>/dev/null || true)"
  case "$kod" in
    000|404|301|302|307|308|'') : ;;   # yönlendirme: bütün siteyi https'e taşıyan ayar olabilir
    *) dur "Sunucuda $YOL adresi zaten bir şey döndürüyor (HTTP $kod). Üstüne yazmıyorum; başka bir yol verin: --yol /nobet" "$YOL already answers on this server (HTTP $kod). I will not take it over; choose another with --yol /nobet" ;;
  esac
  if grep -RqsE "^[[:space:]]*(Alias|ScriptAlias|ProxyPass)[[:space:]]+$YOL(/|[[:space:]])|location[[:space:]]+[^{]*[[:space:]]$YOL(/|[[:space:]])" "$K/etc/apache2" "$K/etc/httpd" "$K/etc/nginx" 2>/dev/null; then
    dur "Web sunucusu ayarlarında $YOL zaten kullanılıyor; başka bir yol verin: --yol /nobet" "$YOL is already used in the web server configuration; choose another with --yol /nobet"
  fi
}

# ---------------------------------------------------------------- ayar dosyaları
apache_dosyasi() { if [ "$AILE" = debian ]; then echo "$K/etc/apache2/conf-available/nobetto.conf"; else echo "$K/etc/httpd/conf.d/nobetto.conf"; fi; }
fcgi_adresi() { case "$SOKET" in tcp:*) echo "proxy:fcgi://${SOKET#tcp:}" ;; *) echo "proxy:unix:$SOKET|fcgi://localhost" ;; esac; }

apache_ayari() {
  echo "# Nobetto: yalnız $YOL yolunu ekler, başka siteleri değiştirmez. (kur.sh yazdı)"
  echo "Alias $YOL $HEDEF/public"
  echo "<Directory $HEDEF/public>"
  echo "    Options -Indexes"
  echo "    AllowOverride All"
  echo "    Require all granted"
  echo "    CGIPassAuth On"
  echo "    DirectoryIndex index.php"
  if [ "$MODPHP" = 0 ]; then
    echo '    <FilesMatch "\.php$">'
    echo "        SetHandler \"$(fcgi_adresi)\""
    echo '    </FilesMatch>'
  fi
  echo "</Directory>"
}

nginx_ayari() {
  local gecis
  case "$SOKET" in tcp:*) gecis="${SOKET#tcp:}" ;; *) gecis="unix:$SOKET" ;; esac
  cat <<SON
# Nobetto: yalnız $YOL yolunu ekler. (kur.sh yazdı) Sitenizin server { } bloğuna include edin.
location = $YOL { return 301 $YOL/; }
location ^~ $YOL/ {
    alias $HEDEF/public/;
    index index.php;
    location ~ ^$YOL/(index|api)\\.php\$ {
        include $K/etc/nginx/fastcgi_params;
        fastcgi_param SCRIPT_FILENAME \$request_filename;
        fastcgi_param HTTP_AUTHORIZATION \$http_authorization;
        fastcgi_pass $gecis;
    }
}
SON
}

yeniden_yukle() {
  if [ -n "$FPM" ]; then
    yap systemctl enable --now "$FPM" >/dev/null 2>&1 || true
    yap systemctl reload "$FPM" || yap systemctl restart "$FPM" || return 1
  fi
  if [ "$WEB" = apache ] || [ "$WEB" = yok ]; then
    if systemctl is-active --quiet "$APSERVIS" 2>/dev/null; then yap systemctl reload "$APSERVIS" || return 1
    else yap systemctl enable --now "$APSERVIS" || return 1; fi
  fi
}

izinler() {
  yap chown -R root:root "$HEDEF/public" "$HEDEF/sunucu"
  yap chmod -R u=rwX,go=rX "$HEDEF/public" "$HEDEF/sunucu"
  yap chmod 755 "$HEDEF"
  yap chown -R "$WEBKUL" "$HEDEF/veri"
  yap chmod 700 "$HEDEF/veri"
  if var getenforce && [ "$(getenforce 2>/dev/null)" = Enforcing ]; then
    if var semanage; then
      yap semanage fcontext -a -t httpd_sys_content_t "$HEDEF/(public|sunucu)(/.*)?" 2>/dev/null || true
      yap semanage fcontext -a -t httpd_sys_rw_content_t "$HEDEF/veri(/.*)?" 2>/dev/null || true
      yap restorecon -R "$HEDEF"
    else
      not "SELinux açık ama semanage yok: sudo dnf install policycoreutils-python-utils, sonra yeniden kurun" "SELinux is enforcing but semanage is missing: install policycoreutils-python-utils and run again"
    fi
  fi
}

paket_mi() { [ -f "$1/public/index.php" ] && [ -f "$1/sunucu/api.php" ] && [ -f "$1/SURUM.txt" ]; }
surum_oku() { grep -o '[0-9][0-9]*\.[0-9][0-9]*\.[0-9][0-9]*' "$1/SURUM.txt" 2>/dev/null | head -1; }
dosyalari_koy() {   # $1: paket klasörü  $2: hedef
  if [ "$DENEME" = 1 ]; then echo "  [deneme] $1 -> $2 (public, sunucu, rehberler)"; return; fi
  yap cp -R "$1/public" "$1/sunucu" "$2/"
  local f
  for f in "$1"/*; do
    [ -f "$f" ] && yap cp "$f" "$2/.yeni-dosya" && yap mv -f "$2/.yeni-dosya" "$2/$(basename "$f")"
  done
}

bilgi_yaz() {
  [ "$DENEME" = 1 ] && return
  printf 'YOL=%s\nWEB=%s\nAILE=%s\nMODPHP=%s\nSURUMPHP=%s\nFPM=%s\nSOKET=%s\nWEBKUL=%s\nPHPBIN=%s\n' "$YOL" "$WEB" "$AILE" "$MODPHP" "$SURUMPHP" "$FPM" "$SOKET" "$WEBKUL" "$PHPBIN" > "$BILGI"
}

bilgi_oku() {
  [ -f "$HEDEF/SURUM.txt" ] || dur "Nobetto $HEDEF altında kurulu değil" "Nobetto is not installed in $HEDEF"
  aile_bul
  if [ -f "$BILGI" ]; then
    local a d
    while IFS='=' read -r a d; do
      case "$a" in YOL) YOL="$d" ;; WEB) WEB="$d" ;; MODPHP) MODPHP="$d" ;; SURUMPHP) SURUMPHP="$d" ;; FPM) FPM="$d" ;; SOKET) SOKET="$d" ;; WEBKUL) WEBKUL="$d" ;; PHPBIN) PHPBIN="$d" ;; esac
    done < "$BILGI"
  else
    # Kitapla elle kurulmuş sunucu: ayarlar yerinden okunur, adres kökte olabilir.
    web_bul; php_bul; calisma_bul
    WEBKUL="$(stat -c %U "$HEDEF/veri")"
    YOL=''
  fi
}

web_kullanicisiyla() { runuser -u "$WEBKUL" -- "$@"; }

# ---------------------------------------------------------------- kur
kur() {
  m "Nobetto kurulumu$([ "$DENEME" = 1 ] && echo ' (DENEME: hiçbir şey değişmez)')" "Nobetto installation$([ "$DENEME" = 1 ] && echo ' (DRY RUN: nothing changes)')"
  paket_mi "$BURASI" || dur "Bu betik açılmış kurulum paketinin içinden çalışır. İndirin: $INDIRME/Nobetto.zip" "Run this from inside the unzipped release package. Download: $INDIRME/Nobetto.zip"
  [ -f "$HEDEF/SURUM.txt" ] && dur "Nobetto zaten kurulu ($(surum_oku "$HEDEF")). Güncellemek için: sudo bash $HEDEF/kur.sh guncelle" "Nobetto is already installed ($(surum_oku "$HEDEF")). To update: sudo bash $HEDEF/kur.sh guncelle"
  [ -e "$HEDEF" ] && dur "$HEDEF klasörü zaten var ve bana ait değil" "$HEDEF already exists and was not created by this script"
  incele
  [ -e "$(apache_dosyasi)" ] && dur "$(apache_dosyasi) zaten var" "$(apache_dosyasi) already exists"
  yol_bos_mu
  paket_kur
  [ "$DENEME" = 1 ] || { PHPBIN="$(command -v php)" || dur "PHP kurulamadı" "PHP was not installed"; calisma_bul; }
  local yeni_web=0
  if [ "$WEB" = yok ]; then
    WEB=apache; yeni_web=1
    if var apache2ctl; then APCTL=apache2ctl; elif var apachectl; then APCTL=apachectl; else [ "$DENEME" = 1 ] || dur "Apache kurulamadı" "Apache was not installed"; fi
  fi

  yap mkdir -p "$HEDEF/veri"
  dosyalari_koy "$BURASI" "$HEDEF"
  izinler

  if [ "$WEB" = nginx ]; then
    if [ "$DENEME" = 1 ]; then
      m "nginx: sitenizin ayarını DEĞİŞTİRMEM. Şu parçayı $HEDEF/nginx-nobetto.conf dosyasına yazarım:" "nginx: I will NOT edit your site. I write this snippet to $HEDEF/nginx-nobetto.conf:"
      nginx_ayari
    else
      nginx_ayari > "$HEDEF/nginx-nobetto.conf"
      if [ -n "$FPM" ]; then systemctl enable --now "$FPM" >/dev/null 2>&1; systemctl reload "$FPM" || true; fi
    fi
    bilgi_yaz; gorev_kur
    echo
    m "SON ADIM SİZDE: nginx'teki sitenizin server { } bloğuna şu satırı ekleyin:" "ONE STEP LEFT: add this line inside the server { } block of your nginx site:"
    echo "    include $HEDEF/nginx-nobetto.conf;"
    m "Sonra:  sudo nginx -t && sudo systemctl reload nginx && sudo bash $HEDEF/kur.sh denetle" "Then:   sudo nginx -t && sudo systemctl reload nginx && sudo bash $HEDEF/kur.sh denetle"
    return
  fi

  local dosya
  dosya="$(apache_dosyasi)"
  if [ "$DENEME" = 1 ]; then
    m "$dosya dosyasına yazılacak:" "Would write $dosya:"
    apache_ayari
    m "Apache ayarı sınanıp kesintisiz yeniden yüklenecek." "Apache configuration would be tested and gracefully reloaded."
    return
  fi
  if [ "$AILE" = debian ]; then
    [ "$MODPHP" = 0 ] && yap a2enmod -q proxy_fcgi >/dev/null
    yap a2enmod -q alias dir >/dev/null
  fi
  apache_ayari > "$dosya"; DEGISTI=1
  [ "$AILE" = debian ] && yap a2enconf -q nobetto >/dev/null
  if ! "$APCTL" configtest >/dev/null 2>&1; then
    geri_al
    dur "Apache ayar sınaması geçmedi; eklediğim ayarı geri aldım. Ayrıntı: sudo $APCTL configtest" "Apache configuration test failed; I removed what I added. Details: sudo $APCTL configtest"
  fi
  yeniden_yukle || { geri_al; dur "Web sunucusu yeniden yüklenemedi; eklediğim ayarı geri aldım" "Could not reload the web server; I removed what I added"; }
  sleep 1
  local calisan
  if ! calisan="$(yokla "$YOL")"; then
    geri_al
    dur "Kurdum ama $YOL yanıt vermedi (mevcut bir yönlendirme ya da vekil ayarı araya giriyor olabilir). Eklediğim ayarı geri aldım. Günlük: $([ "$AILE" = debian ] && echo /var/log/apache2/error.log || echo /var/log/httpd/error_log)" "Installed but $YOL did not answer (an existing rewrite or proxy rule may be catching it). I removed what I added."
  fi
  ok "Uygulama yanıt veriyor" "The application answers"
  bilgi_yaz
  gorev_kur
  sonuc
  [ "$yeni_web" = 0 ] || not "Web sunucusunu yeni kurdum: güvenlik duvarında 80 (ve 443) kapısı kapalıysa siz açın." "The web server is newly installed: open port 80 (and 443) in the firewall if it is closed."
}

# Başarısız kurulum: yayından çek, dosyaları silmeden kenara al.
geri_al() {
  if [ "$AILE" = debian ]; then a2disconf -q nobetto >/dev/null 2>&1 || true; fi
  rm -f "$(apache_dosyasi)"
  systemctl reload "$APSERVIS" >/dev/null 2>&1 || true
  [ -d "$HEDEF" ] && mv "$HEDEF" "$HEDEF.basarisiz-$(date +%Y%m%d-%H%M%S)"
}

gorev_kur() {
  if [ ! -d "$K/etc/cron.d" ]; then not "cron yok: gorev.php'yi 10 dakikada bir elle zamanlayın" "no cron: schedule gorev.php every 10 minutes yourself"; return; fi
  if [ "$DENEME" = 1 ]; then echo "  [deneme] $CRON"; return; fi
  printf '# Nobetto: hatırlatma, Teams, gece yedeği, dizin eşitlemesi\n*/10 * * * *  %s  %s %s/sunucu/gorev.php >> %s/veri/gorev.log 2>&1\n' "$WEBKUL" "$PHPBIN" "$HEDEF" "$HEDEF" > "$CRON"
  chmod 644 "$CRON"
  ok "Zamanlanmış görev eklendi: $CRON" "Scheduled task added: $CRON"
}

sonuc() {
  local ip
  ip="$(hostname -I 2>/dev/null | awk '{print $1}')"
  echo
  m "KURULDU." "INSTALLED."
  if [ -n "$ADRES" ]; then m "Adres:  ${ADRES%/}$YOL/" "Address:  ${ADRES%/}$YOL/"
  else m "Adres:  http://${ip:-SUNUCU-IP}$YOL/" "Address:  http://${ip:-SERVER-IP}$YOL/"; fi
  m "İlk kurulum ekranını açın; istediği kurulum kodu:  sudo cat $HEDEF/veri/kurulum-kodu.txt" "Open it to run first-time setup; get the setup code with:  sudo cat $HEDEF/veri/kurulum-kodu.txt"
  case "${ADRES:-http:}" in
    https:*) : ;;
    *)
      echo
      not "http ile parolalar ağda şifresiz gider ve Microsoft ile giriş ÇALIŞMAZ." "Over http, passwords travel unencrypted and Microsoft sign-in does NOT work."
      if iste "https://127.0.0.1:$SPORT$YOL/" 2>/dev/null | grep -q 'id="kok"'; then
        not "Sunucunuzda https de açık: https://SUNUCU-ADI$YOL/ adresini kullanın." "This server also serves https: use https://SERVER-NAME$YOL/ instead."
      fi
      ;;
  esac
  if var getenforce && [ "$(getenforce 2>/dev/null)" = Enforcing ]; then
    not "Microsoft girişi, e-posta ya da Teams kullanacaksanız (bu ayar bütün web sunucusu için geçerlidir): sudo setsebool -P httpd_can_network_connect on" "For Microsoft sign-in, e-mail or Teams (this switch affects the whole web server): sudo setsebool -P httpd_can_network_connect on"
  fi
  m "Güncelleme:  sudo bash $HEDEF/kur.sh guncelle      Kaldırma:  sudo bash $HEDEF/kur.sh kaldir" "Update:  sudo bash $HEDEF/kur.sh guncelle      Remove:  sudo bash $HEDEF/kur.sh kaldir"
}

# ---------------------------------------------------------------- sertifika
# Kendi adıyla ayrı bir https sitesi. Dosya adı "zz-" ile başlar: en son okunur, mevcut sitelerin varsayılanını almaz.
https_dosyasi() { if [ "$AILE" = debian ]; then echo "$K/etc/apache2/sites-available/zz-nobetto-https.conf"; else echo "$K/etc/httpd/conf.d/zz-nobetto-https.conf"; fi; }
SERT="$K/etc/nobetto"

https_ayari() {
  echo "# Nobetto: yalnız $SADI adına yanıt verir. (kur.sh yazdı)"
  echo "<VirtualHost *:$SPORT>"
  echo "    ServerName $SADI"
  echo "    SSLEngine on"
  echo "    SSLCertificateFile $SERT/sertifika.crt"
  echo "    SSLCertificateKeyFile $SERT/sertifika.key"
  echo "    DocumentRoot $HEDEF/public"
  apache_ayari | sed -n '/^<Directory/,/^<\/Directory>/p' | sed 's/^/    /'
  echo "</VirtualHost>"
}

sertifika() {
  bilgi_oku
  printf '%s' "$SADI" | grep -Eqi '^[a-z0-9]([a-z0-9-]*[a-z0-9])?(\.[a-z0-9]([a-z0-9-]*[a-z0-9])?)+$' || dur "Sitenin adını verin: --ad nobet.sirket.com" "Give the host name: --ad oncall.company.com"
  [ "$WEB" = nginx ] && dur "Sunucuda nginx var; sitenizin ayarına dokunmuyorum. nginx'te $SADI için kendi server bloğunuzu açıp 'include $HEDEF/nginx-nobetto.conf;' ekleyin (KURULUM.md)." "This server uses nginx; I will not edit it. Add your own server block for $SADI (see INSTALL.md)."
  var openssl || dur "openssl bulunamadı" "openssl not found"
  local g
  g="$(mktemp -d)"; chmod 700 "$g"
  gecici_sil "$g"
  if [ -n "$PFX" ]; then
    [ -f "$PFX" ] || dur "Dosya yok: $PFX" "No such file: $PFX"
    # Parola bir kez sorulur; komut satırına yazılmaz. Otomasyon için NOBETTO_PFX_PAROLA.
    if [ -z "${NOBETTO_PFX_PAROLA+x}" ] && [ -t 0 ]; then
      m ".pfx parolası (yazarken görünmez):" ".pfx password (hidden):"
      read -rs NOBETTO_PFX_PAROLA
    fi
    export NOBETTO_PFX_PAROLA="${NOBETTO_PFX_PAROLA-}"
    local eski=()
    # Windows'un eski tip dışa aktarımı OpenSSL 3'te ancak -legacy ile açılır.
    if ! openssl pkcs12 -in "$PFX" -noout -passin env:NOBETTO_PFX_PAROLA >/dev/null 2>&1; then
      openssl pkcs12 -legacy -in "$PFX" -noout -passin env:NOBETTO_PFX_PAROLA >/dev/null 2>&1 && eski=(-legacy) || dur ".pfx açılamadı (parola yanlış olabilir)" "Could not open the .pfx (wrong password?)"
    fi
    pfx() { openssl pkcs12 ${eski[@]+"${eski[@]}"} -in "$PFX" -passin env:NOBETTO_PFX_PAROLA "$@" 2>/dev/null; }
    pfx -nocerts -nodes | openssl pkey -out "$g/key" 2>/dev/null || dur ".pfx içinde gizli anahtar yok" "No private key in the .pfx"
    pfx -clcerts -nokeys | openssl x509 -out "$g/crt" 2>/dev/null || dur ".pfx içinde sertifika yok" "No certificate in the .pfx"
    pfx -cacerts -nokeys | sed -n '/BEGIN CERTIFICATE/,/END CERTIFICATE/p' >> "$g/crt"
  else
    { [ -f "$CRT" ] && [ -f "$ANAHTAR" ]; } || dur "--pfx dosya.pfx ya da --crt zincirli.crt --anahtar gizli.key verin" "Give --pfx file.pfx, or --crt fullchain.crt --key private.key"
    cp "$CRT" "$g/crt"
    openssl pkey -in "$ANAHTAR" -out "$g/key" 2>/dev/null || dur "Gizli anahtar okunamadı" "Could not read the private key"
  fi
  chmod 600 "$g/key"
  openssl x509 -in "$g/crt" -noout 2>/dev/null || dur "Sertifika dosyası okunamadı (PEM olmalı)" "Could not read the certificate (PEM expected)"
  openssl x509 -in "$g/crt" -noout -checkend 0 >/dev/null || dur "Sertifikanın süresi dolmuş" "The certificate has expired"
  openssl x509 -in "$g/crt" -noout -checkhost "$SADI" | grep -q 'does match' || dur "Bu sertifika $SADI adını kapsamıyor (joker sertifika yalnız bir alt düzeyi kapsar)" "This certificate does not cover $SADI (a wildcard covers one level only)"
  [ "$(openssl x509 -in "$g/crt" -noout -pubkey | sha256sum)" = "$(openssl pkey -in "$g/key" -pubout | sha256sum)" ] || dur "Gizli anahtar bu sertifikaya ait değil" "The private key does not belong to this certificate"
  ok "Sertifika uygun; bitiş: $(openssl x509 -in "$g/crt" -noout -enddate | cut -d= -f2)" "Certificate is valid; expires: $(openssl x509 -in "$g/crt" -noout -enddate | cut -d= -f2)"
  [ "$(grep -c 'BEGIN CERTIFICATE' "$g/crt")" -gt 1 ] || not "Dosyada ara sertifika yok; bazı bilgisayarlar 'güvenli değil' diyebilir" "No intermediate certificate in the file; some clients may not trust it"

  local d80
  d80="$(ss -ltnpH 2>/dev/null | awk -v b=":$SPORT" '$4 ~ (b"$")' | grep -o '(("[^"]*"' | sed 's/(("//; s/"$//' | sort -u | tr '\n' ' ')"
  case " $d80 " in *' apache2 '*|*' httpd '*|'  ') : ;; *) dur "$SPORT kapısını başka bir program kullanıyor: $d80" "Port $SPORT is used by: $d80" ;; esac
  local dosya
  dosya="$(https_dosyasi)"
  if grep -RqsE "^[[:space:]]*Server(Name|Alias)[[:space:]].*(^|[[:space:]])$SADI([[:space:]]|:|$)" "$K/etc/apache2" "$K/etc/httpd" 2>/dev/null; then
    grep -qsF "ServerName $SADI" "$dosya" || dur "$SADI adı sunucuda başka bir sitede tanımlı" "$SADI is already used by another site on this server"
  fi
  if [ "$DENEME" = 1 ]; then m "Sertifika $SERT altına konacak ve $dosya yazılacak:" "Would copy the certificate to $SERT and write $dosya:"; https_ayari; return; fi

  if [ "$AILE" = rhel ] && ! "$APCTL" -M 2>/dev/null | grep -q ssl_module; then PAKETLER=mod_ssl; paket_kur; fi
  if [ "$AILE" = debian ]; then yap a2enmod -q ssl >/dev/null; fi
  local damga
  damga="$(date +%Y%m%d-%H%M%S)"
  mkdir -p "$SERT"; chmod 755 "$SERT"
  # Yenilemede eskisi saklanır; yeni dosyalar çalışmazsa geri konur.
  for f in sertifika.crt sertifika.key; do [ -f "$SERT/$f" ] && cp -p "$SERT/$f" "$SERT/$f.$damga"; done
  [ -f "$dosya" ] && cp -p "$dosya" "$SERT/https.conf.$damga"
  DEGISTI=1
  install -m 644 "$g/crt" "$SERT/sertifika.crt"
  install -m 600 "$g/key" "$SERT/sertifika.key"
  https_ayari > "$dosya"
  [ "$AILE" = debian ] && a2ensite -q zz-nobetto-https >/dev/null
  sertifika_geri() {
    if [ -f "$SERT/https.conf.$damga" ]; then
      cp -p "$SERT/https.conf.$damga" "$dosya"
      for f in sertifika.crt sertifika.key; do [ -f "$SERT/$f.$damga" ] && cp -p "$SERT/$f.$damga" "$SERT/$f"; done
    else
      [ "$AILE" = debian ] && a2dissite -q zz-nobetto-https >/dev/null 2>&1
      rm -f "$dosya"
    fi
    systemctl reload "$APSERVIS" >/dev/null 2>&1 || true
  }
  "$APCTL" configtest >/dev/null 2>&1 || { sertifika_geri; dur "Apache ayar sınaması geçmedi; geri aldım. Ayrıntı: sudo $APCTL configtest" "Apache configuration test failed; reverted."; }
  # ssl modülü ve yeni 443 kapısı yeniden yüklemeyle açılır.
  systemctl reload "$APSERVIS" || { sertifika_geri; dur "Web sunucusu yeniden yüklenemedi; geri aldım" "Could not reload the web server; reverted"; }
  sleep 1
  if ! curl -sk --max-time 15 --resolve "$SADI:$SPORT:127.0.0.1" "https://$SADI:$SPORT/" | grep -q 'id="kok"'; then
    sertifika_geri
    dur "https://$SADI/ yanıt vermedi; geri aldım. Apache'de $SPORT kapısının açık olduğunu denetleyin." "https://$SADI/ did not answer; reverted."
  fi
  ok "https://$SADI/ hazır" "https://$SADI/ is ready"
  m "Ağ ekibi $SADI adını bu sunucuya yönlendirmeli. Sonra Yönetim → Kurum → Sitenin adresi: https://$SADI" "Point $SADI at this server (DNS), then set Manage → Organisation → Site address to https://$SADI"
  m "Sertifika yenilenince aynı komutu yeni dosyayla tekrar çalıştırın." "When the certificate is renewed, run the same command with the new file."
}

# ---------------------------------------------------------------- güncelle
guncelle() {
  bilgi_oku
  local gecici zip kaynak eski yeni
  eski="$(surum_oku "$HEDEF")"
  gecici="$(mktemp -d)"
  gecici_sil "$gecici"
  if [ -n "$PAKET" ]; then
    [ -f "$PAKET" ] || dur "Paket bulunamadı: $PAKET" "Package not found: $PAKET"
    zip="$PAKET"
  else
    zip="$gecici/Nobetto.zip"
    m "Son sürüm indiriliyor: $INDIRME/Nobetto.zip" "Downloading the latest release: $INDIRME/Nobetto.zip"
    curl -fsSL --max-time 300 -o "$zip" "$INDIRME/Nobetto.zip" || dur "İndirilemedi. Sunucudan GitHub'a çıkış yoksa zip'i kendiniz getirip: kur.sh guncelle --paket dosya.zip" "Download failed. Without access to GitHub, copy the zip here and use: kur.sh guncelle --paket file.zip"
    curl -fsSL --max-time 60 -o "$zip.sha256" "$INDIRME/Nobetto.zip.sha256" || dur "Sağlama dosyası indirilemedi" "Could not download the checksum"
    [ "$(sha256sum "$zip" | cut -d' ' -f1)" = "$(cut -d' ' -f1 "$zip.sha256")" ] || dur "İndirilen dosya bozuk (sağlama uymuyor)" "Downloaded file is corrupt (checksum mismatch)"
  fi
  unzip -q "$zip" -d "$gecici/acik" || dur "Zip açılamadı" "Could not unzip"
  kaynak="$(dirname "$(find "$gecici/acik" -maxdepth 2 -name SURUM.txt | head -1)")"
  paket_mi "$kaynak" || dur "Bu bir Nobetto paketi değil" "This is not a Nobetto package"
  yeni="$(surum_oku "$kaynak")"
  m "Kurulu: $eski   Gelen: $yeni" "Installed: $eski   New: $yeni"
  [ "$eski" = "$yeni" ] && { ok "Zaten güncel" "Already up to date"; return; }
  [ "$(printf '%s\n%s\n' "$eski" "$yeni" | sort -V | tail -1)" = "$yeni" ] || dur "Gelen sürüm daha eski" "The package is older than what is installed"
  if [ "$DENEME" = 1 ]; then m "Yedek alınıp public/ ve sunucu/ değiştirilecek; veri/ yerinde kalacak." "Would back up, replace public/ and sunucu/, and keep veri/."; return; fi

  if [ -f "$HEDEF/veri/nobetto.sqlite" ]; then
    web_kullanicisiyla "$PHPBIN" "$HEDEF/sunucu/yedek.php" >/dev/null || dur "Veritabanı yedeği alınamadı" "Could not back up the database"
    ok "Veritabanı yedeklendi (veri/yedek/)" "Database backed up (veri/yedek/)"
  fi
  local onceki="$HEDEF/onceki/$eski-$(date +%Y%m%d-%H%M%S)" f
  mkdir -p "$onceki" "$HEDEF/.yeni"
  DEGISTI=1
  cp -R "$kaynak/public" "$kaynak/sunucu" "$HEDEF/.yeni/"
  for f in "$HEDEF"/*; do if [ -f "$f" ]; then cp -p "$f" "$onceki/"; fi; done
  mv "$HEDEF/public" "$onceki/public" && mv "$HEDEF/.yeni/public" "$HEDEF/public"
  mv "$HEDEF/sunucu" "$onceki/sunucu" && mv "$HEDEF/.yeni/sunucu" "$HEDEF/sunucu"
  rmdir "$HEDEF/.yeni"
  for f in "$kaynak"/*; do
    if [ -f "$f" ]; then cp "$f" "$HEDEF/.yeni-dosya" && mv -f "$HEDEF/.yeni-dosya" "$HEDEF/$(basename "$f")"; fi
  done
  izinler
  yeniden_yukle || not "Web sunucusu yeniden yüklenemedi" "Could not reload the web server"
  sleep 1
  # PHP dosyaları sözdizimi olarak sağlam mı ve uygulama yanıt veriyor mu?
  local saglam=1
  for f in "$HEDEF"/sunucu/*.php; do "$PHPBIN" -l "$f" >/dev/null 2>&1 || saglam=0; done
  if [ "$saglam" = 1 ] && [ -n "$YOL" ]; then yokla "$YOL" >/dev/null || saglam=0; fi
  if [ "$saglam" = 0 ]; then
    mv "$HEDEF/public" "$onceki/public-yeni"; mv "$onceki/public" "$HEDEF/public"
    mv "$HEDEF/sunucu" "$onceki/sunucu-yeni"; mv "$onceki/sunucu" "$HEDEF/sunucu"
    for f in "$onceki"/*; do if [ -f "$f" ]; then cp -p "$f" "$HEDEF/"; fi; done
    yeniden_yukle || true
    dur "Yeni sürüm çalışmadı; $eski sürümüne geri döndüm. Kayıtlarınız yerinde." "The new version did not work; I restored $eski. Your data is intact."
  fi
  ok "Güncellendi: $eski → $yeni (önceki dosyalar: $onceki)" "Updated: $eski → $yeni (previous files: $onceki)"
}

denetle() {
  bilgi_oku
  m "Sürüm: $(surum_oku "$HEDEF")" "Version: $(surum_oku "$HEDEF")"
  local calisan
  if [ -n "$YOL" ]; then
    if calisan="$(yokla "$YOL")"; then ok "Uygulama yanıt veriyor: $calisan" "The application answers: $calisan"
    else not "$YOL yanıt vermiyor" "$YOL does not answer"; exit 1; fi
  fi
  web_kullanicisiyla "$PHPBIN" "$HEDEF/sunucu/kontrol.php" ${ADRES:+"${ADRES%/}$YOL"} || true
}

kaldir() {
  bilgi_oku
  [ -n "$YOL" ] || dur "Bu kurulum betikle yapılmamış; web ayarını elle kaldırın" "This install was not made by the script; remove the web configuration yourself"
  if [ "$WEB" = nginx ]; then
    not "nginx ayarınızdaki 'include $HEDEF/nginx-nobetto.conf;' satırını siz silin" "Remove the 'include $HEDEF/nginx-nobetto.conf;' line from your nginx configuration yourself"
  else
    [ "$AILE" = debian ] && { yap a2disconf -q nobetto >/dev/null || true; }
    if [ -f "$(https_dosyasi)" ]; then [ "$AILE" = debian ] && { yap a2dissite -q zz-nobetto-https >/dev/null || true; }; yap rm -f "$(https_dosyasi)"; fi
    yap rm -f "$(apache_dosyasi)"
    yap systemctl reload "$APSERVIS"
  fi
  yap rm -f "$CRON"
  [ "$DENEME" = 1 ] && return
  yap mv "$HEDEF" "$HEDEF.kaldirildi-$(date +%Y%m%d-%H%M%S)"
  ok "Kaldırıldı. Kayıtlar silinmedi: $HEDEF.kaldirildi-*/veri" "Removed. Data was kept: $HEDEF.kaldirildi-*/veri"
}

"$EYLEM"
