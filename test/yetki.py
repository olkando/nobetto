import json, os, subprocess, urllib.request, urllib.error, http.cookiejar, datetime

K = os.environ['VERI_KOKU']
KOK = os.environ['ADRES']
ORT = dict(os.environ, NOBETTO_VERI=K + '/veri')
gecti, kaldi = 0, []

class K_:
    def __init__(self):
        self.o = urllib.request.build_opener(urllib.request.HTTPCookieProcessor(http.cookiejar.CookieJar()))
    def __call__(self, is_, govde=None, baslik=True, koken=None):
        h = {}
        veri = None
        if govde is not None:
            veri = json.dumps(govde).encode()
            h['Content-Type'] = 'application/json'
            if baslik: h['X-Nobetto'] = '1'
            if koken: h['Origin'] = koken
        try:
            with self.o.open(urllib.request.Request(KOK + 'api.php?is=' + is_, data=veri, headers=h), timeout=20) as y:
                return y.status, json.loads(y.read())
        except urllib.error.HTTPError as e:
            return e.code, json.loads(e.read() or b'{}')

def bekle(ad, sonuc, kod):
    global gecti
    if sonuc[0] == kod: gecti += 1
    else: kaldi.append((ad, kod, sonuc))
    return sonuc[1]

anon, yon, sorumlu, uye, baska = K_(), K_(), K_(), K_(), K_()
bekle('girissiz durum', anon('durum'), 401)
bekle('girissiz yazma', anon('ekip_kaydet', {'ad': 'x'}), 401)

cikti = subprocess.check_output([os.environ.get('PHP', 'php'), os.environ['KURULUM'], KOK.rstrip('/')], env=ORT).decode().strip()
kod = cikti.split('#davet=')[1]
bekle('kurulum bak', anon('davet_bak', {'kod': kod}), 200)
bekle('kisa parola', yon('davet_kullan', {'kod': kod, 'ad': 'Deneme Yonetici', 'eposta': 'yonetici@ornek.com', 'parola': 'kisa'}), 400)
bekle('baslik yok', yon('davet_kullan', {'kod': kod}, baslik=False), 403)
bekle('yabanci koken', yon('davet_kullan', {'kod': kod}, koken='https://kotu.example'), 403)
bekle('kurulum', yon('davet_kullan', {'kod': kod, 'ad': 'Deneme Yönetici', 'eposta': 'yonetici@ornek.com', 'parola': 'parola-deneme-1', 'telefon': '0500 111 11 11'}), 200)
bekle('kurulum ikinci kez', anon('davet_kullan', {'kod': kod, 'ad': 'x', 'eposta': 'x@ornek.com', 'parola': 'parola-deneme-1'}), 410)

e1 = bekle('ekip ac', yon('ekip_kaydet', {'ad': 'Network', 'renk': 'turkuaz', 'sistemler': 'VPN, DNS'}), 200)['id']
e2 = bekle('ekip ac 2', yon('ekip_kaydet', {'ad': 'Microsoft', 'renk': 'mavi', 'sistemler': 'Exchange'}), 200)['id']

def yeni_uye(ekip, ad, ep, kim=yon):
    return bekle('uye ekle ' + ad, kim('uye_ekle', {'ekip': ekip, 'ad': ad, 'eposta': ep, 'telefon': '0500 222 22 22', 'yuz': '23,13,22,'}), 200)['kisi']

s_id = yeni_uye(e1, 'Seda Deneme', 'seda@ornek.com')
b_id = yeni_uye(e2, 'Baska Sorumlu', 'baska@ornek.com')
bekle('sorumlu ata', yon('uye_rol', {'ekip': e1, 'kisi': s_id, 'rol': 'sorumlu'}), 200)
bekle('sorumlu ata 2', yon('uye_rol', {'ekip': e2, 'kisi': b_id, 'rol': 'sorumlu'}), 200)

def davetle(kim_id, oturum, kim=yon):
    k = bekle('davet uret', kim('davet_uret', {'kisi': kim_id}), 200)['kod']
    bekle('davet kullan', oturum('davet_kullan', {'kod': k, 'parola': 'parola-deneme-2'}), 200)

davetle(s_id, sorumlu)
u_id = yeni_uye(e1, 'Onur Deneme', 'onur@ornek.com', sorumlu)
davetle(u_id, uye, sorumlu)

# sorumlu kendi ekibi disina dokunamaz
bekle('sorumlu baska ekibe uye', sorumlu('uye_ekle', {'ekip': e2, 'ad': 'y', 'eposta': 'y@ornek.com'}), 403)
bekle('sorumlu ekip acamaz', sorumlu('ekip_kaydet', {'ad': 'z', 'renk': 'mor'}), 403)
bekle('sorumlu ekip kapatamaz', sorumlu('ekip_kapat', {'id': e1}), 403)
bekle('sorumlu sorumlu atayamaz', sorumlu('uye_rol', {'ekip': e1, 'kisi': u_id, 'rol': 'sorumlu'}), 403)
bekle('sorumlu vekil atar', sorumlu('uye_rol', {'ekip': e1, 'kisi': u_id, 'rol': 'vekil'}), 200)
bekle('vekil geri', sorumlu('uye_rol', {'ekip': e1, 'kisi': u_id, 'rol': 'uye'}), 200)
# hesap ele gecirme denemeleri
bekle('sorumlu baska ekip sorumlusunu ekibine ekler', sorumlu('uye_ekle', {'ekip': e1, 'kisi': b_id}), 200)
bekle('onun icin davet uretemez', sorumlu('davet_uret', {'kisi': b_id}), 403)
bekle('onun epostasini degistiremez', sorumlu('kisi_kaydet', {'id': b_id, 'ad': 'B', 'eposta': 'sorumlu-ele@ornek.com'}), 403)
ben_yon = yon('durum')[1]['ben']['id']
bekle('yoneticiyi ekibine ekler', sorumlu('uye_ekle', {'ekip': e1, 'kisi': ben_yon}), 200)
bekle('yonetici icin davet uretemez', sorumlu('davet_uret', {'kisi': ben_yon}), 403)
bekle('yoneticiyi duzenleyemez', sorumlu('kisi_kaydet', {'id': ben_yon, 'ad': 'x', 'eposta': 'x2@ornek.com'}), 403)
bekle('parolali uyeye yeni baglanti yok', sorumlu('davet_uret', {'kisi': u_id}), 403)
bekle('sorumlu kendini yonetici yapamaz', sorumlu('kisi_kaydet', {'id': s_id, 'ad': 'Seda Deneme', 'eposta': 'seda@ornek.com', 'yonetici': True}), 200)
if yon('durum')[1] and not [k for k in yon('durum')[1]['kisiler'] if k['id'] == s_id][0]['yonetici']: gecti += 1
else: kaldi.append(('yonetici yukseltme', 'hayir', 'oldu'))

# sira, degisiklik, yokluk
pzt = datetime.date.today() - datetime.timedelta(days=datetime.date.today().weekday())
bugun = datetime.date.today().isoformat()
bekle('sira', sorumlu('sira_kaydet', {'ekip': e1, 'kisiler': [s_id, u_id], 'baslangic': pzt.isoformat(), 'saat': '09:00'}), 200)
bekle('sirada yabanci', sorumlu('sira_kaydet', {'ekip': e1, 'kisiler': [999], 'baslangic': pzt.isoformat(), 'saat': '09:00'}), 400)
bekle('uye sira degistiremez', uye('sira_kaydet', {'ekip': e1, 'kisiler': [u_id], 'baslangic': bugun, 'saat': '09:00'}), 403)
d = bekle('degisiklik', sorumlu('degisiklik_ekle', {'ekip': e1, 'kisi': u_id, 'yerine': s_id, 'baslangic': bugun, 'bitis': bugun}), 200)['id']
bekle('uye degisiklik yapamaz', uye('degisiklik_ekle', {'ekip': e1, 'kisi': u_id, 'baslangic': bugun, 'bitis': bugun}), 403)
bekle('uye geri alamaz', uye('degisiklik_iptal', {'id': d}), 403)
bekle('ters tarih', sorumlu('degisiklik_ekle', {'ekip': e1, 'kisi': u_id, 'baslangic': bugun, 'bitis': '2020-01-01'}), 400)
bekle('ters saat', sorumlu('degisiklik_ekle', {'ekip': e1, 'kisi': u_id, 'baslangic': bugun, 'bitis': bugun, 'basSaat': '18:00', 'sonSaat': '14:00'}), 400)
bekle('geri al', sorumlu('degisiklik_iptal', {'id': d}), 200)
bekle('iki kez geri alinamaz', sorumlu('degisiklik_iptal', {'id': d}), 404)
# uye yalniz bakar: kendi adina da yazamaz
bekle('uye kendi yoklugunu yazamaz', uye('yokluk_ekle', {'kisi': u_id, 'baslangic': bugun, 'bitis': bugun}), 403)
bekle('uye kendi bilgisini degistiremez', uye('kisi_kaydet', {'id': u_id, 'ad': 'Onur Deneme', 'eposta': 'onur@ornek.com', 'telefon': '0500 000 00 00'}), 403)
y = bekle('sorumlu uyesine yokluk yazar', sorumlu('yokluk_ekle', {'kisi': u_id, 'baslangic': bugun, 'bitis': bugun}), 200)['id']
bekle('uye yoklugu kaldiramaz', uye('yokluk_iptal', {'id': y}), 403)
bekle('sorumlu uyesinin telefonunu degistirir', sorumlu('kisi_kaydet', {'id': u_id, 'ad': 'Onur Deneme', 'eposta': 'onur@ornek.com', 'telefon': '0500 222 22 23'}), 200)
bekle('sorumlu kendi bilgisini degistirir', sorumlu('kisi_kaydet', {'id': s_id, 'ad': 'Seda Deneme', 'eposta': 'seda@ornek.com', 'telefon': '0500 222 22 24'}), 200)
bekle('uye baskasinin yoklugu', uye('yokluk_ekle', {'kisi': b_id, 'baslangic': bugun, 'bitis': bugun}), 403)
bekle('sorumlu uyesinin yoklugunu kaldirir', sorumlu('yokluk_iptal', {'id': y}), 200)
dv = bekle('uye durum', uye('durum'), 200)
if all('yonetici' not in k and 'girisYapti' not in k for k in dv['kisiler']) and 'parola' not in json.dumps(dv): gecti += 1
else: kaldi.append(('uyeye fazla bilgi', '', ''))
if 'parola' not in json.dumps(yon('durum')[1]).replace('parolaVar', ''): gecti += 1
else: kaldi.append(('parola ozeti sizmasi', '', ''))
yon('ekip_kaydet', {'ad': 'Bos', 'renk': 'mor'})
bos = yon('durum')[1]['ekipler'][-1]['id']
dis_id = yeni_uye(bos, 'Disarida Kalan', 'disari@ornek.com')
yon('uye_cikar', {'ekip': bos, 'kisi': dis_id})
if any(k['id'] == dis_id for k in yon('durum')[1]['kisiler']) and not any(k['id'] == dis_id for k in uye('durum')[1]['kisiler']): gecti += 1
else: kaldi.append(('ekipsiz kisi uyeye gidiyor', '', ''))
bekle('son yonetici', yon('kisi_kaydet', {'id': ben_yon, 'ad': 'Deneme Yönetici', 'eposta': 'yonetici@ornek.com', 'yonetici': False}), 409)

# parola ve oturum
bekle('yanlis eski parola', uye('parola_degistir', {'eski': 'yanlis', 'yeni': 'parola-deneme-3'}), 403)
bekle('parola degistir', uye('parola_degistir', {'eski': 'parola-deneme-2', 'yeni': 'parola-deneme-3'}), 200)
bekle('yeni parola ile giris', baska('giris', {'eposta': 'ONUR@ornek.com', 'parola': 'parola-deneme-3'}), 200)
bekle('cikis', baska('cikis', {}), 200)
bekle('cikistan sonra', baska('durum'), 401)
for i in range(8):
    anon('giris', {'eposta': 'seda@ornek.com', 'parola': 'yanlis-parola'})
bekle('cok deneme', anon('giris', {'eposta': 'seda@ornek.com', 'parola': 'parola-deneme-2'}), 429)
bekle('bilinmeyen islem', yon('yok_boyle', {}), 404)
bekle('GET ile yazma', yon('ekip_kapat'), 405)

print('gecti', gecti, 'kaldi', len(kaldi))
for k in kaldi: print('  KALDI', k)
