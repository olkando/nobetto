# Nobetto

**Bugün kim nöbette?** Elden ele dolaşan nöbet Excel'inin yerine, kendi sunucunuzda çalışan küçük bir pano: her ekibin nöbetçisi, numarası ve yedeği tek ekranda.

**Türkçe** · **[English](README.en.md)**

## ▶ Kurmadan deneyin: [oncall.olkando.com](https://oncall.olkando.com/#tr)

Kayıt ya da parola istemez; veriler uydurmadır, hiçbir şey kaydedilmez. Açılan sayfada **Yönetici olarak gez** düğmesine basın: yönetim panelinin tamamını görürsünüz, alttaki rehber adım adım gezdirir. **Ekip lideri** ve **Çalışan** gözüyle de bakabilirsiniz.

![Pano: bugün kim nöbette](kitap/resim/pano.jpg)

| Yönetim: ekipler ve nöbet sırası | Yönetim: ekipleri Excel'den toplu kurma |
|---|---|
| ![Ekipler ve nöbet sırası](kitap/resim/yonetim-ekip-tr.jpg) | ![Excel taslağıyla kurulum](kitap/resim/yonetim-taslak-tr.jpg) |

## Nedir?

Nobetto bir alarm ya da çağrı sistemi **değildir**. Tek soruyu hızlı yanıtlar: *bu sistem için şu an kimi arayacağım?*

## Özellikler

**Herkes**
- Her ekibin bugünkü (ya da seçilen günkü) nöbetçisi; tek dokunuşla arama, e-posta, Teams
- Sistem adıyla ("vpn"), ekiple ya da kişiyle arama
- Ekip notu ("önce hata kodunu alın") ve ulaşılamazsa aranacak kişi
- Kendi nöbetlerine Outlook ya da telefon takviminden abonelik
- Yalnız bakar: panodaki bilgiyi lider ve yönetici değiştirir

**Ekip lideri**
- Sıra: günlük, haftalık, iki haftalık ya da istenen gün sayısı; hafta sonu ve yedek için ayrı liste; kaydetmeden ön izleme
- Sırayı bozmadan gün boyu ya da birkaç saat yerine birini yazma; uygun kişi önerilir
- Ekibindekilerin yok olacağı günleri işaretleme; nöbetle çakışınca uyarı (sebep sorulmaz, saklanmaz)
- Eldeki listeyi Excel (.xlsx) ya da CSV'den ön izlemeyle aktarma
- Aylık döküm (kişi başına gün, hafta sonu, tatil) ve çizelge indirme
- Kim neyi değiştirdi geçmişi

**Yönetici — hepsi tarayıcıdan, dosya düzenlemeden**
- İlk kurulum ekranı
- Bütün ekipleri tek seferde kurma: Excel taslağı indirilir, her ekip kendi dosyasını doldurur, hepsi birden yüklenir. Ekip, kişiler, lider ve nöbet sırası ön izlemeden sonra kurulur; dosya yeniden yüklenirse ekip güncellenir, kimse silinmez
- Ad, logo, dil (Türkçe ya da İngilizce), saat dilimi, yardım masası numarası
- Bağlantı paylaşımı başlığı, açıklaması ve görseli (OpenGraph); arama motoru görünürlüğü
- E-posta bildirimi (sizin SMTP sunucunuz) ve Teams kanalına günlük mesaj
- Resmi tatiller
- Operasyon odası için salt okunur duvar ekranı, salt okunur API
- İsteğe bağlı Microsoft 365 girişi: liderler AD OU'su ya da Microsoft grubuyla belirlenir, lider kendisine bağlı kişileri seçer

PHP + SQLite; veritabanı sunucusu gerekmez. Yazı tipi, betik ve çizimler pakettedir; tarayıcı yalnız sizin sunucunuzla konuşur.

## Kurulum

Hiçbir şey derlemeniz gerekmez:

1. [Releases (Sürümler)](../../releases/latest) sayfasında *Assets* altından **Nobetto-1.0.0.zip** dosyasını indirin.
2. Adım adım anlatan **[Linux Kurulum Kitabı](paket-dosyalari/KURULUM-KITABI.pdf)**'nı izleyin. Komutları kopyalayıp yapıştırmanız yeterli.

Başlamadan hazır olmalı: yönetici yetkisiyle bir sunucu, bir site adresi ve o adres için güvenlik sertifikası. Şirkette bunları genellikle BT, ağ ve güvenlik ekipleri verir.

Sunucuda başka ürünler de çalışıyorsa aşağıdaki tek komutluk yolu kullanın. Windows, nginx ya da Docker için paketteki **KURULUM.md** dosyasına bakın.

## Sunucuda başka ürünler varsa: tek komut, `/nobetto`

```bash
curl -fsSLO https://github.com/olkando/nobetto/releases/latest/download/Nobetto.zip
unzip -q Nobetto.zip
sudo bash Nobetto-*/kur.sh --deneme    # hiçbir şeyi değiştirmeden ne yapacağını yazar
sudo bash Nobetto-*/kur.sh             # kurar: http://sunucu/nobetto/
```

Betik yalnız ekler: kurulu PHP'yi yükseltmez, başka sitelerin ayarına dokunmaz, emin olamazsa hiçbir şeyi değiştirmeden durur ve nedenini yazar. Apache'de kurulumu tamamlar; nginx'te eklenecek satırı gösterir.

**Yapay zekâ aracıyla:** SSH erişimi olan araca şunu yazmanız yeterli: *"https://github.com/olkando/nobetto deposundaki AGENTS.md talimatına göre Nobetto'yu bu sunucuya kur."*

**Şirket sertifikasıyla kendi adında https:**

```bash
sudo bash /opt/nobetto/kur.sh sertifika --ad nobet.sirket.com --pfx sirket.pfx
```

**Güncelleme:** `sudo bash /opt/nobetto/kur.sh guncelle`. Son sürümü indirir, veritabanını yedekler, uygular; yeni sürüm çalışmazsa eskisine döner. Kendiliğinden güncelleme ya da dışarıya bilgi gönderimi yoktur; sunucu yalnız bu komutu verdiğinizde GitHub'a bağlanır.

## Geliştirme

Yalnız kodu değiştirecekseniz gerekir (Node 18+):

```bash
npm ci
node kur.mjs --paket      # -> paket/Nobetto-<sürüm>.zip
```

## Durum

İlk sürüm. Sunucu sınamaları ve tarayıcıda baştan sona deneme yapıldı. **Henüz denenmeyenler:** gerçek bir şirket diziniyle Microsoft girişi, Docker, Windows/IIS ve Ubuntu adımları, şifreli SMTP, gerçek Teams kanalı.

## Lisans

[MIT](LICENSE) © 2026 OLKANDO. Pakete giren üçüncü taraf bileşenler: [THIRD-PARTY-NOTICES.txt](THIRD-PARTY-NOTICES.txt).
