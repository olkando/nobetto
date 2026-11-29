"""Ayarlar, kurulum, esnek sıra, bildirim, takvim, API, aktarım, rapor, geçmiş, tatil sınamaları."""
import asyncore, base64, csv, datetime, email, email.header, http.cookiejar, io, json, os, smtpd, sqlite3, subprocess, threading, urllib.request, urllib.error, zipfile
from http.server import BaseHTTPRequestHandler, HTTPServer

KOK = os.environ['ADRES']
VERI = os.environ['VERI']
SUNUCU = os.environ['SUNUCU']
PHP = os.environ.get('PHP', 'php')
ORT = dict(os.environ, NOBETTO_VERI=VERI)
gecti, kaldi = 0, []


def kontrol(ad, kosul, ek=''):
    global gecti
    if kosul:
        gecti += 1
    else:
        kaldi.append((ad, str(ek)[:300]))


# ---- sahte posta ve Teams sunucuları ----
POSTA, TEAMS = [], []


class SahtePosta(smtpd.SMTPServer):
    def process_message(self, peer, mailfrom, rcpttos, data, **kw):
        m = email.message_from_bytes(data if isinstance(data, bytes) else data.encode())
        konu = ''.join(p.decode(c or 'utf-8') if isinstance(p, bytes) else p for p, c in email.header.decode_header(m['Subject']))
        POSTA.append({'kime': rcpttos[0], 'konu': konu, 'govde': m.get_payload(decode=True).decode('utf-8')})


class SahteTeams(BaseHTTPRequestHandler):
    def do_POST(self):
        TEAMS.append(self.rfile.read(int(self.headers['Content-Length'])).decode())
        self.send_response(200)
        self.end_headers()

    def log_message(self, *a):
        pass


SahtePosta(('127.0.0.1', 8476), None)
threading.Thread(target=asyncore.loop, kwargs={'timeout': 0.2}, daemon=True).start()
teams = HTTPServer(('127.0.0.1', 8477), SahteTeams)
threading.Thread(target=teams.serve_forever, daemon=True).start()


class Oturum:
    def __init__(self):
        self.o = urllib.request.build_opener(urllib.request.HTTPCookieProcessor(http.cookiejar.CookieJar()))

    def ham(self, yol, govde=None, baslik=None):
        h, veri = dict(baslik or {}), None
        if govde is not None:
            veri = json.dumps(govde).encode()
            h.update({'Content-Type': 'application/json', 'X-Nobetto': '1'})
        try:
            with self.o.open(urllib.request.Request(KOK + yol, data=veri, headers=h), timeout=30) as y:
                return y.status, y.read(), dict(y.headers)
        except urllib.error.HTTPError as e:
            return e.code, e.read(), dict(e.headers)

    def __call__(self, is_, govde=None):
        k, v, _ = self.ham('api.php?is=' + is_, govde)
        try:
            return k, json.loads(v.decode())
        except ValueError:
            return k, {'ham': v[:200]}


def b64(v):
    return base64.b64encode(v if isinstance(v, bytes) else v.encode()).decode()


bugun = datetime.date.today()
gun = lambda n: (bugun + datetime.timedelta(days=n)).isoformat()
pzt = (bugun - datetime.timedelta(days=bugun.weekday())).isoformat()

# ---- tarayıcıdan ilk kurulum ----
anon, yon = Oturum(), Oturum()
r = anon('giris_bilgisi')
kontrol('kurulum gerekli', r[1].get('kurulumGerekli') is True, r)
kod = open(VERI + '/kurulum-kodu.txt').read().strip()
kontrol('kod dosyasi yalniz sahibine acik', oct(os.stat(VERI + '/kurulum-kodu.txt').st_mode)[-3:] == '600')
govde = {'kurulumKodu': 'yanlis', 'ad': 'Yönetici', 'eposta': 'yonetici@ornek.com', 'parola': 'parola-deneme-1', 'kurumAdi': 'Acme BT',
         'saatDilimi': 'Europe/Istanbul', 'dil': 'tr', 'siteAdresi': 'https://nobet.ornek.com', 'telefon': '', 'yuz': ''}
kontrol('yanlis kurulum kodu', anon('kurulum_yap', govde)[0] == 403)
govde['kurulumKodu'] = kod
r = yon('kurulum_yap', govde)
kontrol('kurulum', r[0] == 200, r)
kontrol('kurulum ikinci kez', anon('kurulum_yap', govde)[0] == 409)
kontrol('kod dosyasi silindi', not os.path.exists(VERI + '/kurulum-kodu.txt'))

# ---- kurum ayarlari, gorsel, ana sayfa ----
PNG = base64.b64decode('iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mNk+M9QDwADhgGAWjR9awAAAABJRU5ErkJggg==')
kurum = {'ad': 'Acme "BT" <x>', 'saatDilimi': 'Europe/Berlin', 'dil': 'en', 'destekMetni': 'Yardım masası', 'destekTelefon': '1234', 'siteAdresi': 'https://nobet.ornek.com',
         'aramaGorunur': False, 'paylasimBaslik': 'Kim "nöbette"? <script>', 'paylasimAciklama': 'Açıklama & daha'}
kontrol('kurum kaydet', yon('kurum_kaydet', kurum)[0] == 200)
kontrol('gecersiz saat dilimi', yon('kurum_kaydet', dict(kurum, saatDilimi='Mars/Olympus'))[0] == 400)
kontrol('svg reddedilir', yon('gorsel_yukle', {'ad': 'logo', 'veri': b64('<svg xmlns="http://www.w3.org/2000/svg"><script>1</script></svg>')})[0] == 400)
kontrol('buyuk gorsel reddedilir', yon('gorsel_yukle', {'ad': 'logo', 'veri': b64(PNG + b'0' * 1100000)})[0] == 400)
kontrol('yol oynamasi reddedilir', yon('gorsel_yukle', {'ad': '../../x', 'veri': b64(PNG)})[0] == 400)
kontrol('logo yukle', yon('gorsel_yukle', {'ad': 'logo', 'veri': b64(PNG)})[0] == 200)
k, v, h = anon.ham('api.php?is=gorsel&ad=logo')
kontrol('logo girissiz okunur', k == 200 and v == PNG and h.get('Content-Type') == 'image/png', (k, h))
k, v, h = anon.ham('')
s = v.decode()
kontrol('ana sayfa kurum adi kacisli', 'Acme &quot;BT&quot; &lt;x&gt;' in s and '<x>' not in s, s[:600])
kontrol('opengraph', 'property="og:title" content="Kim &quot;nöbette&quot;? &lt;script&gt;"' in s and 'og:image" content="https://nobet.ornek.com/api.php?is=gorsel&amp;ad=logo' in s)
kontrol('aramaya kapali', 'noindex' in s and 'noindex' in h.get('X-Robots-Tag', ''))
yon('kurum_kaydet', dict(kurum, aramaGorunur=True, ad='Acme BT', dil='tr', saatDilimi='Europe/Istanbul'))
k, v, h = anon.ham('')
kontrol('aramaya acilir', 'index,follow' in v.decode() and 'X-Robots-Tag' not in h, h)
r = anon('giris_bilgisi')[1]
kontrol('giris ekrani bilgisi', r['kurum']['ad'] == 'Acme BT' and r['kurum']['logo'] and r['kurulumGerekli'] is False, r)
m = json.loads(anon.ham('api.php?is=manifest')[1].decode())
kontrol('manifest', m['name'] == 'Acme BT' and len(m['icons']) == 3, m)

# ---- ekip, kisiler, esnek sira ----
ekip = yon('ekip_kaydet', {'ad': 'Network', 'renk': 'turkuaz', 'sistemler': 'VPN, DNS', 'notu': 'Önce kablo', 'eposta': 'net@ornek.com', 'ustAd': 'Müdür', 'ustTelefon': '0500 1'})[1]['id']
ms = yon('ekip_kaydet', {'ad': 'Microsoft', 'renk': 'mavi', 'sistemler': 'Exchange'})[1]['id']
kisi = {}
for ad in ('Seda', 'Onur', 'Burak'):
    kisi[ad] = yon('uye_ekle', {'ekip': ekip, 'ad': ad, 'eposta': ad.lower() + '@ornek.com', 'telefon': '0500 000 0' + str(len(kisi))})[1]['kisi']
d = yon('durum')[1]
e = [x for x in d['ekipler'] if x['id'] == ekip][0]
kontrol('ekip notu', e['notu'] == 'Önce kablo' and e['ustAd'] == 'Müdür' and d['kurum']['ad'] == 'Acme BT', e)
sira = {'ekip': ekip, 'kisiler': [kisi['Seda'], kisi['Onur']], 'baslangic': gun(0), 'saat': '00:00', 'periyot': 1, 'yedek': [kisi['Burak']]}
kontrol('gunluk sira', yon('sira_kaydet', sira)[0] == 200)
kontrol('gecersiz periyot', yon('sira_kaydet', dict(sira, periyot=0))[0] == 400)
kontrol('yabanci yedek', yon('sira_kaydet', dict(sira, yedek=[999]))[0] == 400)
d = yon('durum')[1]
s = d['siralar'][-1]
kontrol('sira alanlari', s['periyot'] == 1 and s['yedek'] == [kisi['Burak']] and s['haftaSonu'] is None, s)

# ---- bildirim ayarlari ve degisiklik postasi ----
bild = {'bildirimAcik': True, 'smtpSunucu': '127.0.0.1', 'smtpPort': 8476, 'smtpGuvenlik': 'yok', 'smtpKullanici': '', 'smtpParola': '', 'smtpGonderen': 'nobet@ornek.com',
        'hatirlatmaSaati': '00:00', 'teamsAcik': False, 'teamsAdresi': '', 'teamsSaati': '00:00'}
kontrol('bildirim ayari', yon('bildirim_ayarla', bild)[0] == 200)
kontrol('eksik ayarla acilmaz', yon('bildirim_ayarla', dict(bild, smtpSunucu=''))[0] == 400)
kontrol('teams http reddedilir', yon('bildirim_ayarla', dict(bild, teamsAdresi='http://x'))[0] == 400)
a = yon('kurum_getir', {})[1]['ayarlar']
kontrol('parola geri verilmiyor', 'smtpParola' not in a and a['smtpParolaVar'] is False, a)
r = yon('deneme_postasi', {})
kontrol('deneme postasi', r[0] == 200 and POSTA and POSTA[-1]['kime'] == 'yonetici@ornek.com', (r, POSTA))
r = yon('degisiklik_ekle', {'ekip': ekip, 'kisi': kisi['Burak'], 'yerine': kisi['Seda'], 'baslangic': gun(0), 'bitis': gun(0)})
degisiklik = r[1]['id']


def gorev():
    return subprocess.check_output([PHP, SUNUCU + '/gorev.php'], env=ORT, stderr=subprocess.STDOUT).decode()


c = yon('yokluk_ekle', {'kisi': kisi['Onur'], 'baslangic': gun(1), 'bitis': gun(1)})
yon('uye_rol', {'ekip': ekip, 'kisi': kisi['Seda'], 'rol': 'sorumlu'})
con = sqlite3.connect(VERI + '/nobetto.sqlite')
con.execute("INSERT OR REPLACE INTO ayarlar VALUES ('teams_adresi', 'http://127.0.0.1:8477/kanca')")
con.execute("INSERT OR REPLACE INTO ayarlar VALUES ('teams_acik', '1')")
con.commit()
POSTA.clear()
cikti = gorev()
import time
time.sleep(1)
konular = sorted((p['kime'].split('@')[0], p['konu']) for p in POSTA)
kontrol('degisim postalari', ('burak', 'Nöbet sizde: Network') in konular and ('seda', 'Nöbetiniz devredildi: Network') in konular, (konular, cikti))
kontrol('yarin hatirlatmasi', any(k == 'onur' and x.startswith('Yarın nöbet sizde') for k, x in konular), (konular, cikti))
kontrol('cakisma lidere', any(k == 'seda' and x.startswith('Nöbette çakışma') for k, x in konular), (konular, cikti))
kontrol('teams mesaji', TEAMS and 'Network: Burak' in TEAMS[-1], (TEAMS, cikti))
kontrol('gece yedegi', any(f.startswith('nobetto-') for f in os.listdir(VERI + '/yedek')), cikti)
POSTA.clear()
TEAMS.clear()
gorev()
time.sleep(1)
kontrol('ikinci calismada tekrar yok', not POSTA and not TEAMS, (POSTA, TEAMS))

# ---- takvim, API, pano ----
uye = Oturum()
davet = yon('davet_uret', {'kisi': kisi['Onur'], 'gonder': True})[1]
time.sleep(1)
kontrol('davet postayla', davet['gonderildi'] and 'https://nobet.ornek.com/#davet=' + davet['kod'] in POSTA[-1]['govde'], davet)
uye('davet_kullan', {'kod': davet['kod'], 'parola': 'parola-deneme-2'})
a = uye('takvim_anahtari', {})[1]['anahtar']
k, v, h = anon.ham('api.php?is=takvim&a=' + a)
ics = v.decode()
kontrol('takvim', k == 200 and 'BEGIN:VCALENDAR' in ics and 'Nöbet: Network' in ics and all(len(x.encode()) <= 75 for x in ics.split('\r\n')), (k, ics[:300]))
kontrol('yanlis takvim anahtari', anon.ham('api.php?is=takvim&a=' + 'a' * 40)[0] == 404)
kontrol('api anahtarsiz', anon.ham('api.php?is=nobet')[0] == 401)
kontrol('uye anahtar uretemez', uye('anahtar_uret', {'tur': 'api'})[0] == 403)
api = yon('anahtar_uret', {'tur': 'api'})[1]['anahtar']
k, v, _ = anon.ham('api.php?is=nobet&ekip=vpn', baslik={'Authorization': 'Bearer ' + api})
j = json.loads(v.decode())
kontrol('api sistem adiyla', k == 200 and len(j['nobetler']) == 1 and j['nobetler'][0]['nobetci']['ad'] == 'Burak', j)
pano = yon('anahtar_uret', {'tur': 'pano'})[1]['anahtar']
k, v, _ = anon.ham('api.php?is=pano&anahtar=' + pano)
p = json.loads(v.decode())
kontrol('pano verisi e-postasiz', k == 200 and p['ekipler'] and all(x['eposta'] == '' for x in p['kisiler']) and p['yokluklar'] == [] and 'yonetici@ornek.com' not in v.decode(), p.get('kisiler'))
kontrol('api anahtari pano acmaz', anon.ham('api.php?is=pano&anahtar=' + api)[0] == 401)
yon('anahtar_uret', {'tur': 'pano', 'kapat': True})
kontrol('kapatilan pano', anon.ham('api.php?is=pano&anahtar=' + pano)[0] == 401)

# ---- tatil, rapor, disa aktarma, gecmis ----
kontrol('uye tatil ekleyemez', uye('tatil_ekle', {'tarih': gun(0), 'ad': 'x'})[0] == 403)
tatil = yon('tatil_ekle', {'tarih': gun(0), 'ad': '=Bayram'})[1]['id']
r = yon('rapor', {'ay': gun(0)[:7]})[1]
burak = [x for x in r['satirlar'] if x['kisi'] == kisi['Burak'] and x['ekip'] == ekip]
kontrol('rapor', burak and burak[0]['gun'] >= 1 and burak[0]['tatil'] == 1, r)
kontrol('uye rapor goremez', uye('rapor', {'ay': gun(0)[:7]})[0] == 403)
k, v, h = yon.ham('api.php?is=disa_aktar&tur=cizelge&ilk=%s&son=%s' % (gun(0), gun(2)))
satir = list(csv.reader(io.StringIO(v.decode('utf-8-sig')), delimiter=';'))
kontrol('csv disa aktarma', k == 200 and satir[0][0] == 'Tarih' and any(s[2] == 'Burak' and s[6] == "'=Bayram" for s in satir), (k, satir[:3]))
kontrol('disa aktarma girissiz', anon.ham('api.php?is=disa_aktar&tur=rapor&ay=' + gun(0)[:7])[0] == 401)
kontrol('uye disa aktaramaz', uye.ham('api.php?is=disa_aktar&tur=rapor&ay=' + gun(0)[:7])[0] == 403)
g = yon('gecmis', {})[1]['liste']
kontrol('gecmis', any(x['islem'] == 'degisiklik_ekle' and x['ayrinti'].get('kisiAdi') == 'Burak' and x['ayrinti'].get('ekipAdi') == 'Network' for x in g), g[:4])
kontrol('gecmiste sir yok', 'parola' not in json.dumps(g).replace('parola_', '') and pano not in json.dumps(g))
yon('tatil_sil', {'id': tatil})

# ---- nobetciler arasi takas yoktur: degisikligi yalniz lider ve yonetici yazar ----
yon('degisiklik_iptal', {'id': degisiklik})
for y in [y for y in yon('durum')[1]['yokluklar'] if y['kisi'] == kisi['Onur']]:
    yon('yokluk_iptal', {'id': y['id']})
for eylem in ('takas_iste', 'takas_cevapla', 'takas_iptal'):
    kontrol('takas islemi yok ' + eylem, uye(eylem, {'id': 1, 'ekip': ekip, 'hedef': kisi['Burak'], 'baslangic': gun(1), 'bitis': gun(1)})[0] == 404)
kontrol('uye nobetci yazamaz', uye('degisiklik_ekle', {'ekip': ekip, 'kisi': kisi['Burak'], 'baslangic': gun(1), 'bitis': gun(1)})[0] == 403)
kontrol('uye sirayi degistiremez', uye('sira_kaydet', {'ekip': ekip, 'kisiler': [kisi['Burak']], 'baslangic': gun(1), 'saat': '09:00', 'periyot': 7})[0] == 403)
kontrol('durumda takas alani yok', 'takaslar' not in yon('durum')[1])

# ---- ice aktarma ----
uzak = lambda n: (bugun + datetime.timedelta(days=40 + n))
csv_veri = 'Ekip;Tarih;Nöbetçi;Telefon;E-posta\r\nNetwork;%s;Seda;;\r\nNetwork;%s;Seda;;\r\nNetwork;%s - %s;Yeni Kişi;0500 999 99 99;\r\nYokEkip;%s;Seda;;\r\nNetwork;bozuk;Seda;;\r\n' % (
    uzak(0).strftime('%d.%m.%Y'), uzak(1).strftime('%d.%m.%Y'), uzak(2).strftime('%d.%m.%Y'), uzak(4).strftime('%d.%m.%Y'), uzak(0).isoformat())
r = yon('aktar_onizle', {'veri': b64(csv_veri.encode('cp1254'))})[1]
kontrol('onizleme', r.get('toplam') == 4 and r['uygun'] == 3 and r['yeniKisi'] == 1 and len(r['okunamayan']) == 1, r)
r = yon('aktar_uygula', {'veri': b64(csv_veri.encode('cp1254'))})[1]
kontrol('aktarim (ardisik gunler birlesir)', r.get('yazilan') == 2, r)
d = yon('durum')[1]
yeni = [x for x in d['kisiler'] if x['ad'] == 'Yeni Kişi']
kontrol('yeni kisi, yer tutucu adres gizli', yeni and yeni[0]['eposta'] == '' and yeni[0]['telefon'] == '0500 999 99 99', yeni)
kontrol('epostasiz kisi duzenlenir', yon('kisi_kaydet', {'id': yeni[0]['id'], 'ad': 'Yeni Kişi', 'eposta': '', 'telefon': '0500 1', 'yuz': ''})[0] == 200)


def xlsx(satirlar):
    b = io.BytesIO()
    metinler = []

    def hucre(c, s, v):
        ref = chr(65 + s) + str(c + 1)
        if isinstance(v, int):
            return '<c r="%s"><v>%d</v></c>' % (ref, v)
        metinler.append(v)
        return '<c r="%s" t="s"><v>%d</v></c>' % (ref, len(metinler) - 1)
    govde = ''.join('<row r="%d">%s</row>' % (i + 1, ''.join(hucre(i, j, v) for j, v in enumerate(r))) for i, r in enumerate(satirlar))
    ns = 'xmlns="http://schemas.openxmlformats.org/spreadsheetml/2006/main"'
    with zipfile.ZipFile(b, 'w') as z:
        z.writestr('xl/worksheets/sheet1.xml', '<worksheet %s><sheetData>%s</sheetData></worksheet>' % (ns, govde))
        z.writestr('xl/sharedStrings.xml', '<sst %s>%s</sst>' % (ns, ''.join('<si><t>%s</t></si>' % m for m in metinler)))
    return b.getvalue()


seri = (uzak(10) - datetime.date(1899, 12, 30)).days
matris = xlsx([['Tarih', 'Network', 'Microsoft'], [seri, 'Onur', 'Seda'], [seri + 1, 'Onur', '']])
r = yon('aktar_onizle', {'veri': b64(matris)})[1]
kontrol('excel tablo duzeni', r.get('uygun') == 3 and r['satirlar'][0]['bas'] == uzak(10).isoformat(), r)
yon('uye_rol', {'ekip': ekip, 'kisi': kisi['Onur'], 'rol': 'sorumlu'})
r = uye('aktar_onizle', {'veri': b64(matris)})[1]
kontrol('lider yalniz kendi ekibine aktarir', r.get('uygun') == 2 and any(x['neden'] == 'bu ekip için yetkiniz yok' for x in r['satirlar']), r)
kontrol('bozuk dosya', yon('aktar_onizle', {'veri': b64('PK bozuk')})[0] == 400)

# ---- ekip taslagi ----
def taslak(ad, kisiler, **alan):
    s = [['Nobetto ekip taslağı'], ['Ekip adı *', ad], ['Baktığı sistemler', alan.get('sistemler', '')], ['Devir sıklığı', alan.get('siklik', 'Haftalık')],
         ['İlk devir günü', alan.get('tarih', '')], ['Devir saati', alan.get('saat', '09:00')], ['Ad soyad', 'E-posta', 'Telefon', 'Rol', 'Sıra']]
    return {'veri': b64(xlsx(s + [list(k) for k in kisiler]))}


def durumu():
    return yon('durum')[1]


def ekibi(d, ad):
    return next((e for e in d['ekipler'] if e['ad'] == ad), None)


gecmis_pzt = (bugun - datetime.timedelta(days=bugun.weekday() + 21)).strftime('%d.%m.%Y')
liste = [('Taha Lider', 'taha@ornek.com', '0532 000 00 01', 'Lider', ''), ('Umay Bir', 'umay@ornek.com', '0532 000 00 02', 'Üye', '1'),
         ('Veli İki', '', '', 'Vekil', '2'), ('Zeki Üç', 'zeki@ornek.com', '', '', '3')]
d1 = taslak('Taslak Ekibi', liste, sistemler='SAN, NAS', tarih=gecmis_pzt)
k, r = yon('taslak_onizle', d1)
kontrol('taslak on izleme', k == 200 and r['yeniEkip'] and not r['hatalar'] and r['siraDurumu'] == 'yeni' and len(r['kisiler']) == 4, r)
kontrol('on izleme yazmaz', ekibi(durumu(), 'Taslak Ekibi') is None)
k, r = yon('taslak_uygula', d1)
d = durumu()
e = ekibi(d, 'Taslak Ekibi')
kim = {x['id']: x['ad'] for x in d['kisiler']}
roller = {kim[u['kisi']]: u['rol'] for u in e['uyeler']} if e else {}
sira = [x for x in d['siralar'] if e and x['ekip'] == e['id']]
kontrol('taslak ekip ve roller', k == 200 and roller == {'Taha Lider': 'sorumlu', 'Umay Bir': 'uye', 'Veli İki': 'vekil', 'Zeki Üç': 'uye'} and e['sistemler'] == 'SAN, NAS', (k, r, roller))
kontrol('taslak sirasi', len(sira) == 1 and [kim[i] for i in sira[0]['kisiler']] == ['Umay Bir', 'Veli İki', 'Zeki Üç'], sira)
kisi_sayisi, ekip_sayisi = len(d['kisiler']), len(d['ekipler'])

k, r = yon('taslak_uygula', d1)
d = durumu()
kontrol('ayni dosya ikinci ekip acmaz', not r['yeniEkip'] and r['siraDurumu'] == 'ayni' and len(d['ekipler']) == ekip_sayisi and len(d['kisiler']) == kisi_sayisi
        and len([x for x in d['siralar'] if x['ekip'] == e['id']]) == 1, r)
k, r = yon('taslak_uygula', taslak('taslak ekibi', liste))
kontrol('tarihsiz ayni dongu degismez', r['siraDurumu'] == 'ayni', r)

# sira degisir, bir kisi dosyadan cikar: gecmis degismez, kisi silinmez
yeni_liste = [liste[0], ('Zeki Üç', 'zeki@ornek.com', '0532 999 99 99', '', '1'), ('Umay Bir', 'umay@ornek.com', '', 'Üye', '2')]
k, r = yon('taslak_uygula', taslak('Taslak Ekibi', yeni_liste, tarih=gecmis_pzt))
d = durumu()
e2 = ekibi(d, 'Taslak Ekibi')
siralar = sorted([x for x in d['siralar'] if x['ekip'] == e['id']], key=lambda x: x['id'])
kontrol('yeni sira bugunden sonra baslar', r['siraDurumu'] == 'degisecek' and len(siralar) == 2 and siralar[-1]['baslangic'] >= bugun.isoformat(), (r, siralar))
kontrol('dosyada olmayan silinmez', r['dosyadaYok'] == ['Veli İki'] and len(e2['uyeler']) == 4, r)
tel = {x['ad']: x['telefon'] for x in d['kisiler']}
kontrol('bos telefon silmez, dolu gunceller', tel['Umay Bir'] == '0532 000 00 02' and tel['Zeki Üç'] == '0532 999 99 99', tel)
kontrol('bos sistemler alani silmez', e2['sistemler'] == 'SAN, NAS', e2['sistemler'])

# baska ekipte ayni adli, e-postasiz kisi birlesmez; e-postasi olan birlesir
k, r = yon('taslak_uygula', taslak('İkinci Taslak', [('Veli İki', '', '', '', '1'), ('Umay Bir', 'umay@ornek.com', '', '', '2')]))
d2 = durumu()
kontrol('e-postasiz adas ayri kisi, e-postali ayni kisi', len(d2['kisiler']) == len(d['kisiler']) + 1, (len(d2['kisiler']), len(d['kisiler']), r))

bozuk = taslak('Bozuk Taslak', [('Ada', 'eposta-degil', '', 'Patron', '1'), ('Can', '', '', '', '1')], siklik='ara sıra')
k, r = yon('taslak_onizle', bozuk)
kontrol('hatalar tek tek yazilir', k == 200 and len(r['hatalar']) == 4, r)
kontrol('hatali dosya yazilmaz', yon('taslak_uygula', bozuk)[0] == 400 and ekibi(durumu(), 'Bozuk Taslak') is None)
kontrol('taslak olmayan dosya', yon('taslak_onizle', {'veri': b64('a;b\r\n1;2\r\n')})[0] == 400)
ing = {'veri': b64(xlsx([['Team name *', 'English Team'], ['Handover every', 'Daily'], ['Handover time', 'x'], ['Full name', 'Email', 'Phone', 'Role', 'Order'], ['Ann', 'ann@ornek.com', '', 'Lead', '1']]))}
k, r = yon('taslak_onizle', ing)
kontrol('ingilizce taslak', k == 200 and r['ekipAdi'] == 'English Team' and r['kisiler'][0]['rol'] == 'sorumlu' and len(r['hatalar']) == 1, r)
kontrol('taslagi yalniz yonetici yukler', uye('taslak_onizle', d1)[0] == 403)
for dosya in ('nobet-ekip-taslagi.xlsx', 'oncall-team-template.xlsx'):
    with open(os.path.join(SUNUCU, '..', 'taslak', dosya), 'rb') as f:
        k, r = yon('taslak_onizle', {'veri': b64(f.read())})
    kontrol('bos taslak okunur ' + dosya, k == 200 and len(r['hatalar']) == 2, r)

print('gecti', gecti, 'kaldi', len(kaldi))
for k in kaldi:
    print('  KALDI', k)
