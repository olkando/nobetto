# Microsoft 365 bağlantısı ve kullanım

İsteğe bağlıdır; Linux ve Windows kurulumunda aynıdır. Önce sunucu kurulmuş ve ilk yönetici hesabı açılmış olmalıdır.

## 1. Entra yönetim merkezi

**App registrations › New registration**

1. Ad: `Nobetto`. Hesap türü: yalnız bu dizin (single tenant).
2. Redirect URI (türü **Web**): uygulamada Yönetim › Giriş sekmesinde yazan adres. Biçimi `https://nobet.sirket.com/api.php?is=o365_donus`.
3. **Certificates & secrets › New client secret.** Gösterilen **Value** değerini kopyalayın. Anahtarın bitiş tarihini takvime yazın: süresi dolunca Microsoft girişi durur.
4. **API permissions › Microsoft Graph › Application permissions:** `User.Read.All` ve `GroupMember.Read.All`. Ardından **Grant admin consent**.

## 2. Uygulamada: Yönetim › Giriş

1. Directory (tenant) ID, Application (client) ID ve gizli anahtarı girin, "Microsoft ile giriş açık" seçeneğini işaretleyip kaydedin.
2. **Bağlantıyı sına.** Kaç kullanıcı okunduğunu ve kaçında OU bilgisi olduğunu söyler.
3. **Liderler kim?** alanına liderlerin OU yolunu ya da grubun nesne kimliğini ekleyin.
4. "Şirketteki herkes girip bakabilsin" kapatılırsa yalnız liderler ve ekiplerdeki kişiler girebilir.

## OU yolu nereden bulunur

```powershell
Get-ADOrganizationalUnit -Filter 'Name -eq "Liderler"' | Select-Object DistinguishedName
```

- OU bilgisi yalnız yerel AD, **Entra Connect** ile eşitleniyorsa gelir. Yalnız bulut hesaplarında Microsoft grubu kullanın.
- Alt OU'lar da kurala dahildir.
- Liderin göreceği "size bağlı kişiler" listesi AD'deki **Yönetici (manager)** alanından gelir. Boşsa lider kişileri adıyla arar.

## Lider ne görür

Girince ekibi AD'deki departman adıyla açılır. **Kişi ekle**'den kendisine bağlı kişileri seçer, nöbet sırasını ve devir saatini kaydeder. İzin ya da ani durumda kartta **Yerine birini yaz** der.

## Sorun giderme

| Belirti | Neden |
|---|---|
| `AADSTS50011` | Entra'daki Redirect URI, Giriş ayarları'ndaki adresle harfi harfine aynı değil |
| `AADSTS7000215` | Gizli anahtar yanlış (Secret ID değil **Value** girilmeli) ya da süresi dolmuş |
| "Bu hesapla giriş yapılamaz" | Konuk ya da kapatılmış hesap |
| "Bu uygulamaya giriş yetkiniz yok" | "Herkes bakabilsin" kapalı ve kişi hiçbir kuralda değil |
| "İstek reddedildi" | Vekil sunucu `Host` başlığını değiştiriyor |
| "Microsoft yanıtı: bağlantı yok" | Sunucu Microsoft'a çıkamıyor; `kontrol.php` çalıştırın |
| "Sunucuda bir sorun oldu" | PHP hata günlüğüne bakın; çoğunlukla `veri` klasörüne yazılamıyordur |
