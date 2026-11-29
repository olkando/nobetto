# Windows Server (IIS) kurulumu

Komutlar **yönetici olarak açılmış PowerShell** içindir. Örneklerde uygulama `C:\nobetto`, PHP `C:\php` altında.

## 1. IIS ve PHP

```powershell
Install-WindowsFeature Web-Server, Web-CGI, Web-Mgmt-Console
```

1. PHP 8.1 ya da üstünün **Non Thread Safe (NTS) x64** sürümünü `C:\php` içine açın. Gerekli Visual C++ çalışma kitaplığı kurulu olmalıdır.
2. `php.ini-production` dosyasını `php.ini` olarak kopyalayın ve şunları açın:

```ini
extension_dir = "ext"
extension=curl
extension=mbstring
extension=openssl
extension=pdo_sqlite
extension=sqlite3
extension=zip
cgi.force_redirect = 0
```

3. PHP'yi IIS'e FastCGI olarak tanımlayın (IIS Yöneticisi › Handler Mappings › Add Module Mapping: yol `*.php`, modül `FastCgiModule`, çalıştırılabilir `C:\php\php-cgi.exe`).

## 2. Dosyalar ve site

```powershell
Expand-Archive .\Nobetto-*.zip -DestinationPath C:\
Rename-Item (Get-ChildItem C:\ -Directory -Filter "Nobetto-*").FullName C:\nobetto

New-WebAppPool -Name nobetto
Set-ItemProperty IIS:\AppPools\nobetto -Name managedRuntimeVersion -Value ""
New-Website -Name nobetto -PhysicalPath C:\nobetto\public -ApplicationPool nobetto -Port 443 -Ssl -HostHeader nobet.sirket.com
icacls C:\nobetto\veri /grant "IIS AppPool\nobetto:(OI)(CI)M"
```

Sertifikayı siteye IIS Yöneticisi › Bindings bölümünden bağlayın.

Yalnız `public` yayınlanmalıdır. Site kökünü `C:\nobetto` yapmayın: veritabanı dışarı açılır.

## 3. Denetleyin

```powershell
C:\php\php.exe C:\nobetto\sunucu\kontrol.php https://nobet.sirket.com
```

## 4. Tarayıcıdan ilk kurulum

Sitenin adresini açın; **İlk kurulum** ekranı gelir. Kurulum kodu:

```powershell
Get-Content C:\nobetto\veri\kurulum-kodu.txt
```

Burada açılan hesap Microsoft'tan bağımsız yerel yöneticidir. Microsoft ile giriş istiyorsanız: **MICROSOFT-365.md**.

## 5. Zamanlanmış görev

Hatırlatmalar, Teams mesajı, gece yedeği ve dizin eşitlemesi:

```powershell
schtasks /Create /TN "Nobetto gorev" /SC MINUTE /MO 10 /RU "NT AUTHORITY\LOCALSERVICE" /TR "C:\php\php.exe C:\nobetto\sunucu\gorev.php"
icacls C:\nobetto\veri /grant "NT AUTHORITY\LOCALSERVICE:(OI)(CI)M"
```

Yedekler `veri\yedek\` altında günde bir birikir ve uygulama hiçbirini silmez; sunucu yedekleme düzeninize dahil edin.

## Windows'a özgü sorunlar

| Belirti | Çözüm |
|---|---|
| `500.19` ve `httpErrors` satırı | `C:\Windows\System32\inetsrv\appcmd.exe unlock config -section:system.webServer/httpErrors` |
| `404.3` ya da PHP kaynağı görünüyor | `*.php` için FastCGI eşlemesi yapılmamış |
| Microsoft erişiminde sertifika hatası | Güncel bir CA paketi indirip `php.ini` içinde `curl.cainfo` ve `openssl.cafile` ile yolunu verin |
| Vekil sunucudan çıkılıyor | Sistem ortam değişkeni `NOBETTO_PROXY=http://vekil.sirket.local:3128`, ardından `iisreset` |

## Güncelleme

Önce `yedek.php` çalıştırın. `public` ve `sunucu` klasörlerini yeni paketten alıp değiştirin; `veri` klasörüne dokunmayın. Veritabanı gerekirse ilk istekte kendiliğinden güncellenir.
