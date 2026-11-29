# Nobetto kurulum

"Kim nöbette?" sorusunu Excel listesi yerine tek ekrandan yanıtlar. Çalışanlar bakar, ekip liderleri yalnız kendi ekibinin nöbetini yönetir. Giriş yerel hesapla ya da Microsoft 365 (Entra ID) hesabıyla yapılır. English: **INSTALL.md**.

## Hangisini okumalı

- **Linux, adım adım:** **KURULUM-KITABI.pdf**. Komutları kopyalayıp yapıştırarak kurulur; Microsoft 365 ve kullanım da içindedir.
- Teknik başvuru: **KURULUM-LINUX.md** (nginx, Docker, vekil sunucu) ya da **KURULUM-WINDOWS.md**, ardından **MICROSOFT-365.md**.

## Gerekenler

| | |
|---|---|
| PHP | 8.1 ya da üstü: `pdo_sqlite`, `sqlite3`, `curl`, `mbstring`, `openssl`. Excel (.xlsx) aktarmak için ayrıca `zip` ve `simplexml` |
| SQLite | 3.24 ya da üstü (ayrı veritabanı sunucusu gerekmez) |
| Web sunucusu | Linux: Apache, nginx ya da Docker. Windows: IIS |
| HTTPS | Microsoft ile giriş için zorunlu |
| Zamanlanmış görev | `gorev.php`, 10 dakikada bir |

Sunucudan dışarıya çıkan bağlantılar, yalnız ilgili özellik açılırsa:

| Özellik | Adres |
|---|---|
| Microsoft ile giriş | `login.microsoftonline.com`, `graph.microsoft.com` (443) |
| E-posta bildirimi | sizin SMTP sunucunuz |
| Teams mesajı | kanalın webhook adresi (443) |

Kullanıcıların tarayıcısı yalnız bu sunucuyla konuşur; yazı tipi, betik ve görseller paketin içindedir. Kullanım ölçümü ya da dışarı veri gönderimi yoktur.

## Klasörler

```
public/    web sitesinin kökü (yalnız burası yayınlanır)
sunucu/    PHP kodu (web'den erişilmemeli)
veri/      veritabanı (web'den erişilmemeli, web sunucusu yazabilmeli)
```

Üçü aynı üst klasörde kalmalıdır.

## Kurulum denetimi

Kurulum bitince tek komutla denetlenir. PHP sürümü, eklentiler, yazma izni, Microsoft erişimi, web tarafı ve veritabanının dışarıdan erişilememesi satır satır raporlanır:

```
php sunucu/kontrol.php https://nobet.sirket.com
```

Sorun varsa satırın altında ne yapılacağı yazar.

## Kurulumdan sonra tarayıcıdan ayarlananlar

Dosya düzenlemek gerekmez; hepsi **Yönetim** ekranındadır:

| Sekme | Ne ayarlanır |
|---|---|
| Aktarım | Excel ekip taslağını indirme, doldurulan dosyalarla ekipleri topluca kurma; tarihli nöbet listesi aktarma |
| Kurum | ad, logo, dil (Türkçe/İngilizce), saat dilimi, destek telefonu, bağlantı paylaşımı (OpenGraph) başlığı ve görseli, arama motoru görünürlüğü |
| Bildirimler | SMTP, hatırlatma saati, Teams kanalı |
| Tatiller | resmi tatiller |
| Bağlantılar | duvar ekranı adresi, salt okunur API anahtarı |
| Giriş | Microsoft 365, lider OU'su ve grupları |

## Salt okunur API

```bash
curl -H "Authorization: Bearer ANAHTAR" "https://nobet.sirket.com/api.php?is=nobet&ekip=vpn&tarih=2026-01-05"
```

`ekip` ve `tarih` isteğe bağlıdır. Başlığı iletemeyen araçlar `?anahtar=ANAHTAR` kullanabilir; bu durumda anahtar web sunucusu kayıtlarına düşer.

## Sınırlar

- Alarm ya da çağrı sistemi değildir; kimseyi uyandırmaz.
- Excel'den aktarırken tarih `gg.aa.yyyy` ya da `yyyy-aa-gg` yazılmalıdır.
- Takvim aboneliği ve paylaşım önizlemesi için adresin o hizmetten erişilebilir olması gerekir (iç ağdaki bir adresi internetteki takvim ya da mesajlaşma hizmeti okuyamaz).
