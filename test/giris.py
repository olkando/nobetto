import json, os, shutil, subprocess, urllib.request, urllib.error, urllib.parse, http.cookiejar

M, KOK = os.environ['SAHTE'], os.environ['ADRES']
VERI = os.environ['VERI']
shutil.rmtree(VERI, ignore_errors=True)
ORT = dict(os.environ, NOBETTO_VERI=VERI)
for f in ('durum.json',):
    if os.path.exists(M + '/' + f): os.remove(M + '/' + f)
gecti, kaldi = 0, []

def kontrol(ad, kosul, ek=''):
    global gecti
    if kosul: gecti += 1
    else: kaldi.append((ad, str(ek)[:300]))

class Oturum:
    def __init__(self):
        self.o = urllib.request.build_opener(urllib.request.HTTPCookieProcessor(http.cookiejar.CookieJar()))
    def __call__(self, is_, govde=None):
        h, veri = {}, None
        if govde is not None:
            veri, h = json.dumps(govde).encode(), {'Content-Type': 'application/json', 'X-Nobetto': '1'}
        try:
            with self.o.open(urllib.request.Request(KOK + 'api.php?is=' + is_, data=veri, headers=h), timeout=30) as y:
                return y.status, json.loads(y.read())
        except urllib.error.HTTPError as e:
            return e.code, json.loads(e.read() or b'{}')
    def ms(self, kim):
        """Microsoft girişi: yönlendirmeler izlenir; son adres döner (hata varsa #hata= içinde)."""
        open(M + '/kim', 'w').write(kim)
        class Durdur(urllib.request.HTTPRedirectHandler):
            son = ''
            def redirect_request(s, req, fp, code, msg, headers, newurl):
                Durdur.son = newurl
                if '#hata=' in newurl or newurl.rstrip('/') == KOK.rstrip('/') or newurl.endswith('/./'): return None
                return super().redirect_request(req, fp, code, msg, headers, newurl)
        o = urllib.request.build_opener(Durdur, self.o.handlers[-1] if False else urllib.request.HTTPCookieProcessor(self.jar()))
        try:
            o.open(KOK + 'api.php?is=o365_basla', timeout=30)
        except urllib.error.HTTPError:
            pass
        return urllib.parse.unquote(Durdur.son)
    def jar(self):
        return [h for h in self.o.handlers if isinstance(h, urllib.request.HTTPCookieProcessor)][0].cookiejar

kod = subprocess.check_output([os.environ.get('PHP', 'php'), os.environ['KURULUM'], KOK.rstrip('/')], env=ORT).decode().split('#davet=')[1].strip()
yon, anon = Oturum(), Oturum()
kontrol('kurulum', yon('davet_kullan', {'kod': kod, 'ad': 'Sabit Yönetici', 'eposta': 'yonetici@ornek.com', 'parola': 'parola-deneme-1'})[0] == 200)
kontrol('o365 kapali', anon('giris_bilgisi')[1]['o365'] is False)
e = yon('ekip_kaydet', {'ad': 'Network', 'renk': 'turkuaz'})[1]['id']
T, C = '11111111-1111-1111-1111-111111111111', '22222222-2222-2222-2222-222222222222'
kontrol('bozuk kimlik', yon('ayar_kaydet', {'kiraci': 'abc', 'istemci': C, 'sir': 'x', 'acik': True, 'herkes': True})[0] == 400)
kontrol('ayar', yon('ayar_kaydet', {'kiraci': T, 'istemci': C, 'sir': 'yanlis-sir', 'acik': True, 'herkes': True})[0] == 200)
r = yon('ayar_sina', {}); kontrol('yanlis sir bildirilir', r[0] == 502 and 'AADSTS' in r[1]['hata'], r)
yon('ayar_kaydet', {'kiraci': T, 'istemci': C, 'sir': 'dogru-sir', 'acik': True, 'herkes': True})
r = yon('ayar_sina', {}); kontrol('sinama sayfalamayla', r[0] == 200 and '10 kullanıcı' in r[1]['mesaj'], r)
a = yon('ayar_getir', {})[1]
kontrol('sir geri verilmiyor', 'dogru-sir' not in json.dumps(a) and a['sirVar'])
kontrol('bozuk ou', yon('kural_ekle', {'ekip': e, 'rol': 'lider', 'tur': 'ou', 'deger': 'Network'})[0] == 400)
kontrol('lider kurali', yon('kural_ekle', {'ekip': e, 'rol': 'lider', 'tur': 'ou', 'deger': 'OU=Liderler,OU=Network,DC=sirket,DC=local'})[0] == 200)
kontrol('uye kurali', yon('kural_ekle', {'ekip': e, 'rol': 'uye', 'tur': 'ou', 'deger': 'ou=network, dc=sirket, dc=local'})[0] == 200)
kontrol('girissiz ayar', anon('ayar_getir', {})[0] == 401)

# lider girer: sorumlu olur, ekip dizinden dolar
lider = Oturum()
son = lider.ms('oid-lider'); kontrol('lider girisi', '#hata' not in son, son)
d = lider('durum'); kontrol('lider durum', d[0] == 200, d)
d = d[1]
ek = d['ekipler'][0]
adlar = {k['id']: k['ad'] for k in d['kisiler']}
roller = sorted((adlar[u['kisi']], u['rol']) for u in ek['uyeler'])
kontrol('ekip dizinden doldu', roller == [('Lale Lider', 'sorumlu'), ('Ufuk Üye', 'uye'), ('Umut Üye', 'uye')], roller)
kontrol('lider yonetici degil', d['ben']['yonetici'] is False and d['ben']['yonettigi'] == [e], d['ben'])
ids = {v: k for k, v in adlar.items()}
kontrol('taklitci yonetici hesabina baglanmadi', 'Taklitçi' not in adlar.values())
kontrol('telefon dizinden', [k for k in d['kisiler'] if k['ad'] == 'Umut Üye'][0]['telefon'] == '0500 900 00 02')
import datetime
pzt = (datetime.date.today() - datetime.timedelta(days=datetime.date.today().weekday())).isoformat()
kontrol('lider sira kurar', lider('sira_kaydet', {'ekip': e, 'kisiler': [ids['Umut Üye'], ids['Ufuk Üye']], 'baslangic': pzt, 'saat': '09:00'})[0] == 200)
kontrol('lider nobetci atar', lider('degisiklik_ekle', {'ekip': e, 'kisi': ids['Ufuk Üye'], 'baslangic': pzt, 'bitis': pzt})[0] == 200)
kontrol('lider ayar goremez', lider('ayar_getir', {})[0] == 403)
kontrol('lider kural ekleyemez', lider('kural_ekle', {'ekip': e, 'rol': 'lider', 'tur': 'ou', 'deger': 'OU=x,DC=y'})[0] == 403)
kontrol('dizin uyesi elle cikmaz', lider('uye_cikar', {'ekip': e, 'kisi': ids['Umut Üye']})[0] == 409)
kontrol('dizin kisisine davet yok', yon('davet_uret', {'kisi': ids['Umut Üye']})[0] == 403)
lider('kisi_kaydet', {'id': ids['Umut Üye'], 'ad': 'Değişti', 'eposta': 'x@y.test', 'telefon': '0500 900 00 09'})
um = [k for k in lider('durum')[1]['kisiler'] if k['id'] == ids['Umut Üye']][0]
kontrol('dizin adi degismez', um['ad'] == 'Umut Üye' and um['eposta'] == 'umut@sirket.test', um)

# sıradan çalışan: bakar, değiştiremez
uye = Oturum(); uye.ms('oid-uye1')
d = uye('durum'); kontrol('uye girisi', d[0] == 200 and d[1]['ben']['yonettigi'] == [], d)
kontrol('uye atayamaz', uye('degisiklik_ekle', {'ekip': e, 'kisi': ids['Ufuk Üye'], 'baslangic': pzt, 'bitis': pzt})[0] == 403)
bas = Oturum(); bas.ms('oid-baska'); kontrol('baska birim bakabilir (herkes acik)', bas('durum')[0] == 200)
for kim, ad in (('oid-kapali', 'kapali hesap'), ('oid-misafir', 'misafir'), ('oid-taklit', 'yerel yonetici epostasi')):
    o = Oturum(); son = o.ms(kim); kontrol(ad + ' giremez', '#hata=' in son and o('durum')[0] == 401, son)
yon('ayar_kaydet', {'kiraci': T, 'istemci': C, 'sir': '', 'acik': True, 'herkes': False})
b2 = Oturum()
# daha önce girmiş ama hiçbir ekipte olmayan kişi, herkes kapalıyken giremez
son = b2.ms('oid-baska'); kontrol('herkes kapali: baska birim giremez', '#hata=' in son and b2('durum')[0] == 401, son)
u2 = Oturum(); u2.ms('oid-uye2'); kontrol('herkes kapali: ekip uyesi girer', u2('durum')[0] == 200)
# yanlış kiracı jetonu
json.dump({'tid': '99999999-9999-9999-9999-999999999999'}, open(M + '/durum.json', 'w'))
o = Oturum(); son = o.ms('oid-lider'); kontrol('yanlis kiraci reddedilir', '#hata=' in son and o('durum')[0] == 401, son)
# hesap kapatılınca eşitleme oturumu düşürür
json.dump({'kapali': ['oid-uye1']}, open(M + '/durum.json', 'w'))
r = yon('dizin_esitle', {}); kontrol('esitleme', r[0] == 200 and r[1]['cikarilan'] == 1, r)
kontrol('kapatilanin oturumu dustu', uye('durum')[0] == 401)
os.remove(M + '/durum.json')
yon('dizin_esitle', {})
kontrol('yeniden acilan geri gelir', any(k['ad'] == 'Umut Üye' for k in yon('durum')[1]['kisiler']))
# --- genel lider OU'su: ekip kendiliginden acilir, bagli kisiler secilir
yon('ayar_kaydet', {'kiraci': T, 'istemci': C, 'sir': '', 'acik': True, 'herkes': False})
kontrol('bozuk lider kurali', yon('lider_kurali_ekle', {'tur': 'ou', 'deger': 'Mudurler'})[0] == 400)
lk = yon('lider_kurali_ekle', {'tur': 'ou', 'deger': 'OU=Mudurler,DC=sirket,DC=local'})
kontrol('lider kurali eklendi', lk[0] == 200, lk)
m = Oturum(); son = m.ms('oid-mudur'); d = m('durum')
kontrol('mudur girer (herkes kapali)', '#hata' not in son and d[0] == 200, (son, d))
d = d[1]
benim = [x for x in d['ekipler'] if x['id'] in d['ben']['yonettigi']]
kontrol('ekip kendiliginden acildi', len(benim) == 1 and benim[0]['ad'] == 'Uygulama Yönetimi' and len(benim[0]['uyeler']) == 1 and benim[0]['uyeler'][0]['rol'] == 'sorumlu', benim)
kontrol('dizin acik isareti', d['dizinAcik'] is True)
em = benim[0]['id']
m.ms('oid-mudur'); kontrol('ikinci giriste yeni ekip acilmaz', len(m('durum')[1]['ekipler']) == len(d['ekipler']))
r = m('ekip_adaylari', {'ekip': em}); adl = [k['ad'] for k in r[1].get('kisiler', [])]
kontrol('bagli kisiler (kapali haric)', adl == ["Banu O'Bağlı", 'Bora Bağlı'] or adl == ['Bora Bağlı', "Banu O'Bağlı"], r)
kontrol('adaylarda telefon yok', 'telefon' not in json.dumps(r[1]) and '0500' not in json.dumps(r[1]))
r = m('dizin_ara', {'ekip': em, 'q': "banu o'"}); kontrol('kesme isaretli arama', r[0] == 200 and len(r[1]['kisiler']) == 1, r)
kontrol('baska ekibin adaylarini goremez', m('ekip_adaylari', {'ekip': e})[0] == 403 and m('dizin_ara', {'ekip': e, 'q': 'bo'})[0] == 403)
kontrol('siradan uye arayamaz', u2('dizin_ara', {'ekip': e, 'q': 'bo'})[0] == 403)
r = m('uye_dizinden', {'ekip': em, 'kimlikler': ['oid-bagli1', 'oid-bagli2', 'oid-kapali', 'oid-taklit']})
kontrol('secilenler eklendi', r[0] == 200 and r[1]['eklenen'] == 2 and r[1]['atlanan'] == ['yonetici@ornek.com'], r)
kontrol('uydurma kimlik', m('uye_dizinden', {'ekip': em, 'kimlikler': ['../x']})[0] == 400)
d = m('durum')[1]
ids2 = {k['ad']: k['id'] for k in d['kisiler']}
kontrol('numara dizinden', [k for k in d['kisiler'] if k['ad'] == 'Bora Bağlı'][0]['telefon'] == '0500 900 00 11')
kontrol('mudur sira kurar', m('sira_kaydet', {'ekip': em, 'kisiler': [ids2['Bora Bağlı'], ids2["Banu O'Bağlı"]], 'baslangic': pzt, 'saat': '09:00'})[0] == 200)
yon('dizin_esitle', {})
d = m('durum')[1]
kontrol('esitleme secilenleri silmez', len([x for x in d['ekipler'] if x['id'] == em][0]['uyeler']) == 3)
kontrol('mudur sectigini cikarabilir', m('uye_cikar', {'ekip': em, 'kisi': ids2["Banu O'Bağlı"]})[0] == 200)
yon('lider_kurali_sil', {'id': lk[1]['id']})
kontrol('kural varken diger kurallar', yon('dizin_esitle', {})[0] == 200)
kontrol('kuraldan cikan lider sorumluluktan duser', m('durum')[0] == 200 and em not in m('durum')[1]['ben']['yonettigi'])
yon('lider_kurali_ekle', {'tur': 'ou', 'deger': 'OU=Mudurler,DC=sirket,DC=local'})
m.ms('oid-mudur'); kontrol('kural geri gelince sorumluluk doner', em in m('durum')[1]['ben']['yonettigi'])
yon('ekip_kapat', {'id': em})
m.ms('oid-mudur'); kontrol('kapatilan ekip yeniden acilmaz', all(x['ad'] != 'Uygulama Yönetimi' for x in yon('durum')[1]['ekipler']))

# durumsuz dönüş isteği
o = Oturum()
try:
    o.o.open(KOK + 'api.php?is=o365_donus&code=oid-lider&state=uydurma', timeout=20)
except urllib.error.HTTPError:
    pass
kontrol('uydurma donus oturum acmaz', o('durum')[0] == 401)
kontrol('yerel yonetici her zaman girer', anon('giris', {'eposta': 'yonetici@ornek.com', 'parola': 'parola-deneme-1'})[0] == 200)

print('gecti', gecti, 'kaldi', len(kaldi))
for k in kaldi: print('  KALDI', k)
