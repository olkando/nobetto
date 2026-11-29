"""İngilizcesi eksik metin var mı? Arayüzdeki t(), sunucudaki c() ve hata() anahtarlarını sözlüklerle karşılaştırır.
Kullanım: python3 -I test/dil.py"""
import io
import pathlib
import re
import sys

KOK = pathlib.Path(__file__).resolve().parent.parent
METIN = r"""'((?:[^'\\]|\\.)*)'"""


def oku(yol):
    return io.open(yol, encoding='utf-8').read()


def anahtarlar(dosyalar, desenler):
    bulunan = {}
    for f in dosyalar:
        s = oku(f)
        for d in desenler:
            for m in re.finditer(d, s):
                bulunan.setdefault(m.group(1), f.name)
    return bulunan


ui = anahtarlar([f for f in sorted((KOK / 'src').glob('*.js*')) if f.name not in ('dil.js', 'dil-en.js')],
                [r'(?<![\w.])t\(\s*' + METIN, r'new Error\(\s*' + METIN])
sun = anahtarlar([f for f in sorted((KOK / 'sunucu').glob('*.php')) if f.name not in ('dil.php', 'dil-en.php', 'kontrol.php')],
                 [r'(?<![\w>:$])c\(\s*' + METIN, r'(?<![\w>:$])hata\(\s*' + METIN + r'\s*[,)]', r'new (?:Hata|RuntimeException)\(\s*' + METIN + r'\s*\)',
                  r"\['((?:[^'\\]|\\.)*\{\w+\}(?:[^'\\]|\\.)*|[^'\\\n]*(?:Yanıt için)[^'\\\n]*\.)',? *(?:\[|\])",
                  r"\$neden = '((?:[^'\\]|\\.)+)'"])

ui_sozluk = set(re.findall(r'^\s*' + METIN + r':', oku(KOK / 'src/dil-en.js'), re.M))
sun_sozluk = set(re.findall(r'^\s*' + METIN + r'\s*=>', oku(KOK / 'sunucu/dil-en.php'), re.M))

eksik = 0
for ad, istenen, sozluk in (('arayüz', ui, ui_sozluk), ('sunucu', sun, sun_sozluk)):
    yok = [(k, f) for k, f in istenen.items() if k not in sozluk]
    print(f'{ad}: {len(istenen)} metin, {len(yok)} eksik')
    for k, f in yok:
        print(f'   {f}: {k}')
    eksik += len(yok)
sys.exit(1 if eksik else 0)
