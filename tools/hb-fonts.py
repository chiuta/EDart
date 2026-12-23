"""Fonturi de rezervă pentru titlurile cu fontul pensulat Hiatus, în scripturile pe care Hiatus nu le are (chirilic, grecesc, ebraic/idiș, japoneză, coreeană, chineză).

Toate sunt fonturi libere (SIL OFL) din Google Fonts, luate din pachetele npm @fontsource/*; aici se taie doar glifele de care are nevoie site-ul
și se scriu în fonts/hb-*.woff2, plus regulile @font-face în /tmp/hb-fonts.css (se lipesc în css/style.css).

  chirilic  Caveat 700 (stil pensulă-stilou, cel mai apropiat de Hiatus)       -> hb-cyr, hb-cyr-ext   (fișierele fontsource, neschimbate)
  grecesc   Playpen Sans 500, înclinat cu ~11° ca să semene cu înclinația      -> hb-el
  armean    Noto Sans Armenian 600, la fel înclinat (nu există font pensulat liber)   -> hb-hy
  ebraic    Amatic SC 700 (mână liberă, ductus subțire)                        -> hb-he
  ja        Yuji Boku (pensulă cu cerneală)       -> hb-ja-a (titluri + kana) + hb-ja-b (restul caracterelor din dicționar)
  ko        Nanum Brush Script                    -> hb-ko-a / hb-ko-b
  zh        Zhi Mang Xing                         -> hb-zh-a / hb-zh-b

Rulare:  python3 tools/hb-fonts.py <director cu pachetele fontsource despachetate> <site construit (de ex. /tmp/site31)> [--only-cjk] [--patch-css]

  --only-cjk    reface doar subseturile ja/ko/zh (celelalte fonturi rămân neatinse; trebuie pachetele yuji-boku, nanum-brush-script, zhi-mang-xing)
  --patch-css   rescrie în css/style.css intervalele unicode-range ale subseturilor „-a” (în loc să le lipești de mână din /tmp/hb-fonts.css)

Subsetul „-a” trebuie să conțină TOATE caracterele din titlurile h1/h2.hb ale site-ului construit; un singur caracter lipsă face ca browserul să descarce și
subsetul „-b” (400 KB în japoneză). După orice text nou într-un titlu: rebuild al site-ului, apoi rularea de mai sus; `node tools/font-check.mjs <url>` verifică.
"""
import sys, os, re, glob, html, json, math, shutil
from fontTools.ttLib import TTFont
from fontTools import subset
from fontTools.pens.ttGlyphPen import TTGlyphPen
from fontTools.pens.transformPen import TransformPen

ARGS = [a for a in sys.argv[1:] if not a.startswith('--')]; ONLY_CJK = '--only-cjk' in sys.argv; PATCH_CSS = '--patch-css' in sys.argv
FS = ARGS[0]; SITE = ARGS[1] if len(ARGS) > 1 else '/tmp/site31'
HERE = os.path.dirname(os.path.abspath(__file__)); ROOT = os.path.dirname(HERE); OUT = os.path.join(ROOT, 'fonts')
css = []


def ranges(cps):
    cps = sorted(set(cps)); out = []; s = p = None
    for c in cps:
        if s is None: s = p = c
        elif c == p + 1: p = c
        else: out.append((s, p)); s = p = c
    if s is not None: out.append((s, p))
    return ','.join('U+%04X' % a if a == b else 'U+%04X-%04X' % (a, b) for a, b in out)


def face(fam, fn, rng):
    css.append('@font-face{font-family:"%s";src:url(../fonts/%s) format("woff2");font-weight:400;font-style:normal;font-display:swap;unicode-range:%s}' % (fam, fn, rng))


def patch_css(fn, rng):
    p = os.path.join(ROOT, 'css', 'style.css'); s = open(p, encoding='utf-8').read()
    s2, n = re.subn(r'(src:url\(\.\./fonts/%s\)[^}]*?unicode-range:)[^}]*(\})' % re.escape(fn), lambda m: m.group(1) + rng + m.group(2), s, count=1)
    assert n == 1, 'nu găsesc regula @font-face pentru ' + fn
    open(p, 'w', encoding='utf-8').write(s2)


def css_range(pkg, name, tag):
    """intervalul unicode-range al subsetului „tag” din CSS-ul combinat al pachetului fontsource"""
    t = open(os.path.join(FS, pkg, name), encoding='utf-8').read()
    blk = t[t.index('/* %s */' % tag):]
    return re.search(r'unicode-range:\s*([^;]+);', blk).group(1).strip()


def rename(font, fam):
    """fonturile tăiate/înclinate sunt versiuni modificate: li se dă un nume propriu (OFL)"""
    nm = font['name']
    for rec in list(nm.names):
        if rec.nameID in (1, 4, 16): rec.string = fam
        elif rec.nameID in (3, 6): rec.string = fam.replace(' ', '') + '-Regular'
        elif rec.nameID in (2, 17): rec.string = 'Regular'
        elif rec.nameID in (7, 8, 9, 10, 11, 12, 13, 14, 15, 19, 20, 21, 22, 23, 24, 25): nm.names.remove(rec)  # mărci, producători, descrieri, licență în rânduri aparte


def save(font, fn):
    font.flavor = 'woff2'; font.save(os.path.join(OUT, fn)); print('%-18s %7d B' % (fn, os.path.getsize(os.path.join(OUT, fn))))


def non_cjk():
    # --- chirilic: Caveat 700 -------------------------------------------------------------------------------------------------------------
    for sub, nm in (('cyrillic', 'hb-cyr'), ('cyrillic-ext', 'hb-cyr-ext')):
        shutil.copy(os.path.join(FS, 'caveat/files/caveat-%s-700-normal.woff2' % sub), os.path.join(OUT, nm + '.woff2'))
        print('%-18s %7d B' % (nm + '.woff2', os.path.getsize(os.path.join(OUT, nm + '.woff2'))))
        face('HB Cyr', nm + '.woff2', css_range('caveat', '700.css', 'caveat-%s-700-normal' % sub))

    # --- grecesc și armean: fonturi umanist/manuscris, înclinate cu ~11° ca Hiatus --------------------------------------------------------
    def skewed(srcpath, fn, name):
        f = TTFont(srcpath); gs = f.getGlyphSet(); glyf = f['glyf']; SK = math.tan(math.radians(11))
        for n in f.getGlyphOrder():
            pen = TTGlyphPen(gs); gs[n].draw(TransformPen(pen, (1, 0, SK, 1, 0, 0)))
            glyf[n] = pen.glyph()
        for t in ('hdmx', 'LTSH', 'VDMX', 'gasp'):
            if t in f: del f[t]
        f['post'].formatType = 3.0
        rename(f, name)
        save(f, fn)


    skewed(os.path.join(FS, 'playpen-sans/files/playpen-sans-greek-500-normal.woff2'), 'hb-el.woff2', 'Hiatus Greek')
    face('HB El', 'hb-el.woff2', css_range('playpen-sans', '500.css', 'playpen-sans-greek-500-normal'))
    skewed(os.path.join(FS, 'noto-sans-armenian/files/noto-sans-armenian-armenian-600-normal.woff2'), 'hb-hy.woff2', 'Hiatus Armenian')
    face('HB Hy', 'hb-hy.woff2', css_range('noto-sans-armenian', '600.css', 'noto-sans-armenian-armenian-600-normal'))

    # --- ebraic/idiș: Amatic SC 700 --------------------------------------------------------------------------------------------------------
    shutil.copy(os.path.join(FS, 'amatic-sc/files/amatic-sc-hebrew-700-normal.woff2'), os.path.join(OUT, 'hb-he.woff2'))
    print('%-18s %7d B' % ('hb-he.woff2', os.path.getsize(os.path.join(OUT, 'hb-he.woff2'))))
    face('HB He', 'hb-he.woff2', css_range('amatic-sc', '700.css', 'amatic-sc-hebrew-700-normal'))


if not ONLY_CJK:
    non_cjk()

# --- CJK: A = caractere din titluri (+ kana, punctuație), B = restul caracterelor din dicționar --------------------------------------------
def heading_chars(lang):
    cs = set()
    for p in glob.glob(os.path.join(SITE, lang, '**', '*.html'), recursive=True):
        s = open(p, encoding='utf-8').read()
        for m in re.finditer(r'<h([12])\b[^>]*>(.*?)</h\1>', s, re.S):
            cs.update(html.unescape(re.sub(r'<[^>]+>', '', m.group(2))))
        for m in re.finditer(r'<small>(.*?)</small>|<p class="kick">(.*?)</p>', s, re.S):  # sloganul din antet și „kick”
            cs.update(html.unescape(re.sub(r'<[^>]+>', '', m.group(1) or m.group(2) or '')))
    return cs


def dict_chars(lang):
    s = open(os.path.join(ROOT, 'i18n', lang + '.js'), encoding='utf-8').read()
    j = re.search(r'\]=(\{.*\});?\s*$', s, re.S).group(1)
    cs = set()
    for v in json.loads(j).values(): cs.update(v)
    return cs


def keep(c):  # nu spații și nu litere latine (le are Hiatus)
    o = ord(c)
    return o > 0x2E7F or 0x3000 <= o <= 0x303F or 0xFF00 <= o <= 0xFFEF or c in '·…—–'


def cut(srcpath, chars, fn, fam):
    f = TTFont(srcpath); cm = f.getBestCmap(); cps = sorted(ord(c) for c in chars if ord(c) in cm)
    opts = subset.Options(); opts.layout_features = []; opts.hinting = False; opts.glyph_names = False; opts.notdef_outline = True
    opts.name_IDs = [1, 2]; opts.drop_tables += ['DSIG', 'vhea', 'vmtx', 'VORG', 'GDEF', 'GSUB', 'GPOS']
    sb = subset.Subsetter(opts); sb.populate(unicodes=cps); sb.subset(f)
    rename(f, fam); save(f, fn); return cps


BROAD = {'ja': 'U+3000-30FF,U+3400-4DBF,U+4E00-9FFF,U+F900-FAFF,U+FF00-FFEF',
         'zh': 'U+3000-303F,U+3400-4DBF,U+4E00-9FFF,U+F900-FAFF,U+FF00-FFEF',
         'ko': 'U+1100-11FF,U+3000-303F,U+3130-318F,U+4E00-9FFF,U+AC00-D7AF,U+FF00-FFEF'}
CJK = {'ja': ('Yuji Boku', 'yuji-boku/files/yuji-boku-japanese-400-normal.woff2', 'HB Ja', [(0x3000, 0x303F), (0x3041, 0x3096), (0x30A0, 0x30FF), (0xFF01, 0xFF5E)]),
       'ko': ('Nanum Brush Script', 'nanum-brush-script/files/nanum-brush-script-korean-400-normal.woff2', 'HB Ko', [(0x3000, 0x303F), (0xFF01, 0xFF5E)]),
       'zh': ('Zhi Mang Xing', 'zhi-mang-xing/files/zhi-mang-xing-chinese-simplified-400-normal.woff2', 'HB Zh', [(0x3000, 0x303F), (0xFF01, 0xFF5E)])}
for lang, (name, path, fam, extra) in CJK.items():
    src = os.path.join(FS, path)
    A = {c for c in heading_chars(lang) if keep(c)}
    for a, b in extra: A.update(chr(x) for x in range(a, b + 1))
    B = {c for c in dict_chars(lang) if keep(c)} - A
    cmap = TTFont(src).getBestCmap()
    cpa = cut(src, A, 'hb-%s-a.woff2' % lang, 'Hiatus ' + lang.upper()); cpb = cut(src, B, 'hb-%s-b.woff2' % lang, 'Hiatus ' + lang.upper())
    # B întâi, cu interval larg; A după el (regulile de mai târziu au prioritate), deci B se descarcă doar pentru un caracter care nu e în A
    face(fam, 'hb-%s-b.woff2' % lang, BROAD[lang]); face(fam, 'hb-%s-a.woff2' % lang, ranges(cpa))
    if PATCH_CSS: patch_css('hb-%s-a.woff2' % lang, ranges(cpa))
    miss = sorted(c for c in (A | B) if ord(c) not in cmap and keep(c))
    print('%s: A %d, B %d glife; fără glifă în %s: %d %s' % (lang, len(cpa), len(cpb), name, len(miss), ''.join(miss)[:60]))

open('/tmp/hb-fonts.css', 'w', encoding='utf-8').write('\n'.join(css) + '\n')
print('CSS:', '/tmp/hb-fonts.css', sum(len(x) for x in css), 'B')
