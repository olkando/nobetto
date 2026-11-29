# Linux kurulumu (teknik özet)

İlk kez kuruyorsanız **KURULUM-KITABI.pdf** ile ilerleyin.

Örneklerde web sunucusu kullanıcısı `www-data` (Debian, Ubuntu). RHEL türevlerinde Apache için `apache`, nginx için `nginx` yazın. PHP-FPM kullanıyorsanız havuzun kullanıcısı geçerlidir.

## 1. Dosyaları yerleştirin

```bash
sudo unzip Nobetto-*.zip -d /opt
sudo mv /opt/Nobetto-*/ /opt/nobetto
sudo chown -R root:root /opt/nobetto
sudo chmod -R u=rwX,go=rX /opt/nobetto
sudo chown -R www-data:www-data /opt/nobetto/veri
sudo chmod 700 /opt/nobetto/veri
```

RHEL türevlerinde SELinux açıksa:

```bash
sudo semanage fcontext -a -t httpd_sys_rw_content_t "/opt/nobetto/veri(/.*)?" && sudo restorecon -R /opt/nobetto/veri
sudo setsebool -P httpd_can_network_connect on
```

Gerekli PHP paketleri: Ubuntu `php-sqlite3 php-curl php-mbstring php-zip php-xml`; Red Hat türevleri `php-pdo php-mbstring php-pecl-zip php-xml`.

## 2. Web sunucusu

Apache için hazır ayar dosyası paketteki `apache-nobetto.conf`'tur (sertifikalar `/etc/nobetto/` altında). Adım adım anlatımı KURULUM-KITABI.pdf'tedir.

nginx (PHP-FPM ile; soket yolu dağıtıma göre değişir):

```nginx
server {
    listen 443 ssl;
    server_name nobet.sirket.com;
    ssl_certificate     /etc/ssl/nobet.crt;
    ssl_certificate_key /etc/ssl/nobet.key;
    root /opt/nobetto/public;
    index index.php;

    location ~ ^/(index|api)\.php$ {
        include fastcgi_params;
        fastcgi_param SCRIPT_FILENAME $document_root$fastcgi_script_name;
        fastcgi_pass unix:/run/php/php-fpm.sock;
    }
    location / {
        try_files $uri $uri/ =404;
        add_header Cache-Control "no-cache";
    }
}
```

## 3. Denetleyin

Web sunucusu kullanıcısıyla çalıştırılır (root ile çalışmaz):

```bash
sudo -u www-data php /opt/nobetto/sunucu/kontrol.php https://nobet.sirket.com
```

## 4. Tarayıcıdan ilk kurulum

Sitenin adresini açın; **İlk kurulum** ekranı gelir. İstediği kurulum kodunu sunucudan alın:

```bash
sudo cat /opt/nobetto/veri/kurulum-kodu.txt
```

Kod, sayfa ilk açıldığında oluşur ve kurulum bitince silinir. Burada açılan hesap Microsoft'tan bağımsız yerel yöneticidir; Microsoft ayarı bozulsa da girer.

Tarayıcı kullanılamıyorsa tek kullanımlık bağlantı da üretilebilir: `sudo -u www-data php /opt/nobetto/sunucu/kurulum.php https://nobet.sirket.com`

Microsoft ile giriş istiyorsanız: **MICROSOFT-365.md**.

## 5. Zamanlanmış görev

Hatırlatmalar, Teams mesajı, gece yedeği ve dizin eşitlemesi için `/etc/cron.d/nobetto` (paketteki `cron-nobetto`):

```cron
*/10 * * * *  www-data  php /opt/nobetto/sunucu/gorev.php >> /opt/nobetto/veri/gorev.log 2>&1
```

Yedekler `veri/yedek/` altında günde bir birikir ve uygulama hiçbirini silmez; sunucu yedekleme düzeninize dahil edin. Elle yedek: `yedek.php`.

## Vekil sunucu

İnternete vekil sunucudan çıkılıyorsa `NOBETTO_PROXY=http://vekil.sirket.local:3128` tanımlayın: Apache'de `SetEnv`, PHP-FPM havuzunda `env[NOBETTO_PROXY]`, cron dosyasında en üste bir satır.

## Docker ile

```bash
docker compose up -d --build
```

Uygulama `127.0.0.1:8080` adresinde açılır; zamanlanmış görev ikinci kapsayıcıda kendiliğinden çalışır. Kurulum kodu:

```bash
docker compose exec nobetto cat /var/www/nobetto/veri/kurulum-kodu.txt
```

Önüne HTTPS sağlayan bir vekil sunucu koyun; vekil `Host` başlığını korumalı ve `X-Forwarded-Proto: https` göndermelidir.

## Güncelleme

`sudo bash /opt/nobetto/kur.sh guncelle` (elle kurulmuş sunucuda da çalışır; internet yoksa `--paket Nobetto.zip`). Elle yapmak isterseniz: Önce `yedek.php` çalıştırın. `public` ve `sunucu` klasörlerini yeni paketten alıp değiştirin; `veri` klasörüne dokunmayın. Veritabanı gerekirse ilk istekte kendiliğinden güncellenir.
