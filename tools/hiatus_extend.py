"""Extinde fontul Hiatus (Khurasan, freeware) cu literele latine accentuate de care au nevoie cele 18 limbi cu alfabet latin ale site-ului.

Original: doar ASCII (+ ă â î ș ț compuse de tools/hiatus_diacritice.py). Aici se compun, din glifele originale ale fontului,
toate literele cu semne diacritice (accent ascuțit/grav, circumflex, caron, tildă, trema, inel, macron, breve, punct, cedilă, ogonek,
dublu ascuțit), plus ł đ ø ı İ ß æ œ, ghilimelele « » „ ‚, ¿ ¡, liniuțele – —, punctele de suspensie și punctul median.

Rulare:  python3 tools/hiatus_extend.py fonts/Hiatus-ro.ttf fonts/Hiatus-latin.ttf [fonts/Hiatus.woff2]
Fișierele woff2 pentru site (întreg + „miez” pentru română/engleză) se obțin apoi cu:  python3 tools/hiatus_subset.py fonts/Hiatus-latin.ttf fonts
"""
import sys, unicodedata
from fontTools.ttLib import TTFont
from fontTools.pens.ttGlyphPen import TTGlyphPen
from fontTools.pens.transformPen import TransformPen
from fontTools.pens.boundsPen import BoundsPen
from fontTools.pens.recordingPen import DecomposingRecordingPen

src, dst = sys.argv[1], sys.argv[2]
woff = sys.argv[3] if len(sys.argv) > 3 else None
f = TTFont(src)
gs = f.getGlyphSet(); cm = f.getBestCmap(); glyf = f['glyf']; hmtx = f['hmtx']
order = f.getGlyphOrder()[:]
made = {}  # codepoint -> glyph name


def gname(ch): return cm[ord(ch)]


def bounds(n):
    bp = BoundsPen(gs); gs[n].draw(bp); return bp.bounds


def points(n):
    rp = DecomposingRecordingPen(gs); gs[n].draw(rp)
    pts = []
    for op, args in rp.value:
        for a in args:
            if a is not None: pts.append(a)
    return pts


def put(pen, n, x=0, y=0, sx=1.0, sy=None, flipx=False, flipy=False, anchor='center'):
    """desenează glifa n; anchor: 'center' (x = centrul cerneleii, y = baza ei), 'left' (x = marginea stângă a cernelii), 'top' (y = marginea de sus a cernelii)"""
    sy = sx if sy is None else sy
    b = bounds(n); cx = (b[0] + b[2]) / 2
    ox = cx if anchor in ('center', 'topcenter') else b[0]
    oy = b[3] if anchor in ('top', 'topcenter') else b[1]
    a = -sx if flipx else sx; d = -sy if flipy else sy
    # punctul (ox, oy) ajunge în (x, y)
    gs[n].draw(TransformPen(pen, (a, 0, 0, d, x - a * ox, y - d * oy)))


def base_geom(n, upper):
    """centrul superior al cernelii și vârful (fără zgomotul din margini) pentru plasarea semnelor deasupra"""
    b = bounds(n); pts = points(n)
    mid = (b[0] + b[2]) / 2
    core = [p for p in pts if abs(p[0] - mid) <= 150] or pts
    ytop = max(p[1] for p in core)
    band = [p for p in core if p[1] >= ytop - 150]
    cx = sum(p[0] for p in band) / len(band)
    return cx, ytop, b


def ring(pen, cx, y, w, h, th):
    """inel (două contururi) cu baza în y; exterior în sens orar, interior invers"""
    oy = y + h / 2
    def loop(rx, ry, cw):
        pts = [((cx + rx, oy), (cx + rx, oy - ry), (cx, oy - ry)), ((cx, oy - ry), (cx - rx, oy - ry), (cx - rx, oy)),
               ((cx - rx, oy), (cx - rx, oy + ry), (cx, oy + ry)), ((cx, oy + ry), (cx + rx, oy + ry), (cx + rx, oy))]
        if cw:
            pen.moveTo((cx + rx, oy))
            for st, ct, en in pts: pen.qCurveTo(ct, en)
        else:
            pen.moveTo((cx + rx, oy))
            for st, ct, en in reversed(pts): pen.qCurveTo(ct, st)
        pen.closePath()
    loop(w / 2, h / 2, True); loop(w / 2 - th, h / 2 - th, False)


def breve(pen, cx, y, w):
    h = w * .38; th = w * .09
    pen.moveTo((cx - w / 2, y + h))
    pen.qCurveTo((cx - w * .35, y - h * .35), (cx, y - h * .35), (cx + w * .35, y - h * .35), (cx + w / 2, y + h))
    pen.lineTo((cx + w / 2 - th, y + h + th * .4))
    pen.qCurveTo((cx + w * .3, y + h * .1), (cx, y + h * .1), (cx - w * .3, y + h * .1), (cx - w / 2 + th, y + h + th * .4))
    pen.closePath()


def draw_base(pen, n, drop_dot=False, dx=0):
    if not drop_dot:
        gs[n].draw(TransformPen(pen, (1, 0, 0, 1, dx, 0))); return
    rp = DecomposingRecordingPen(gs); gs[n].draw(rp)
    cur = []; res = []
    for op, args in rp.value:
        cur.append((op, args))
        if op in ('closePath', 'endPath'): res.append(cur); cur = []
    tp = TransformPen(pen, (1, 0, 0, 1, dx, 0))
    for c in res:
        ys = [p[1] for op, a in c for p in a if p]
        if min(ys) >= 430: continue  # punctul
        for op, a in c: getattr(tp, op)(*a)


MARKS = {'\u0300': 'grave', '\u0301': 'acute', '\u0302': 'circ', '\u0303': 'tilde', '\u0304': 'macron', '\u0306': 'breve', '\u0307': 'dot',
         '\u0308': 'diaer', '\u030a': 'ring', '\u030b': 'dacute', '\u030c': 'caron', '\u0327': 'cedil', '\u0328': 'ogonek'}


def mark(pen, kind, bn, upper, cx, ytop, b):
    """desenează semnul 'kind' deasupra/dedesubtul glifei de bază"""
    # alungire în sus pentru majuscule și literele cu ascendente; litere mici fără ascendentă: după înălțimea reală a cernelii
    gap = 34
    y = ytop + gap
    s = 1.0 if upper else .92
    slant = 0 if upper else 8
    x = cx + slant
    if kind == 'acute': put(pen, 'quotesingle', x + 6, y, 1.85 * s)
    elif kind == 'grave': put(pen, 'quotesingle', x - 10, y, 1.85 * s, flipx=True)
    elif kind == 'circ': put(pen, 'asciicircum', x, y + 6, .8 * s)
    elif kind == 'caron': put(pen, 'asciicircum', x, y + 6, .8 * s, flipy=True, anchor='topcenter')
    elif kind == 'tilde': put(pen, 'asciitilde', x, y + 4, .95 * s)
    elif kind == 'diaer': put(pen, 'period', x - 58, y + 8, 1.5 * s); put(pen, 'period', x + 50, y + 8, 1.5 * s)
    elif kind == 'dot': put(pen, 'period', x, y + 10, 1.7 * s)
    elif kind == 'macron': put(pen, 'hyphen', x, y + 4, 1.0 * s, sy=1.1 * s)
    elif kind == 'breve': breve(pen, x + 2, y + 4, 290 * s)
    elif kind == 'ring': ring(pen, x, y + 6, 140 * s, 140 * s, 34 * s)
    elif kind == 'dacute': put(pen, 'quotesingle', x - 36, y, 1.65 * s); put(pen, 'quotesingle', x + 58, y, 1.65 * s)
    elif kind == 'cedil': put(pen, 'comma', b[0] + (b[2] - b[0]) * .52 + 8, b[1] - 8, 1.25, anchor='topcenter')
    elif kind == 'ogonek': put(pen, 'comma', b[2] - (b[2] - b[0]) * .3, b[1] - 5, 1.2, flipx=True, anchor='topcenter')


def add(cp, n_name, draw, adv):
    pen = TTGlyphPen(gs); draw(pen)
    g = pen.glyph(); glyf[n_name] = g; order.append(n_name)
    try: g.recalcBounds(glyf); lsb = int(g.xMin)
    except Exception: lsb = 0
    hmtx[n_name] = (int(adv), lsb)
    made[cp] = n_name


def compose_mark(ch, base, kinds, drop_dot=False):
    bn = gname(base); upper = base.isupper(); cx, ytop, b = base_geom(bn, upper)
    # litere mici fără ascendentă: semnele stau la înălțimea literelor „mici”, nu la vârful crestei pensulei
    if not upper and base in 'acemnorsuvwxyz' and ytop > 600: ytop = 600
    if not upper and base in 'acemnorsuvwxyz' and ytop < 500: ytop = 500
    if drop_dot:  # i/j fără punct
        ytop = 470
    nm = 'uni%04X' % ord(ch)
    def draw(pen):
        draw_base(pen, bn, drop_dot)
        for k in kinds: mark(pen, k, bn, upper, cx, ytop, b)
    add(ord(ch), nm, draw, hmtx[bn][0])


def compose_apos(ch, base):
    """ď ť ľ Ľ: apostrof lângă literă"""
    bn = gname(base); b = bounds(bn); nm = 'uni%04X' % ord(ch)
    def draw(pen):
        gs[bn].draw(pen)
        put(pen, 'quotesingle', b[2] + 40, b[3] - 100, 1.3, anchor='topcenter')
    add(ord(ch), nm, draw, hmtx[bn][0] + 50)


def compose_pair(ch, a, b2, overlap):
    na, nb = gname(a), gname(b2); adv = hmtx[na][0]
    nm = 'uni%04X' % ord(ch)
    def draw(pen):
        gs[na].draw(pen); gs[nb].draw(TransformPen(pen, (1, 0, 0, 1, adv - overlap, 0)))
    add(ord(ch), nm, draw, adv - overlap + hmtx[nb][0])


def compose_stroke(ch, base, kind):
    bn = gname(base); b = bounds(bn); nm = 'uni%04X' % ord(ch); upper = base.isupper()
    cx = (b[0] + b[2]) / 2
    def draw(pen):
        gs[bn].draw(pen)
        if kind == 'l':    # ł Ł: bară oblică prin tijă
            hy = (b[1] + b[3]) / 2 + (0 if upper else 20)
            put(pen, 'hyphen', cx + 10, hy, 1.05, sy=1.1, anchor='center')
        elif kind == 'd':  # đ Đ: bară orizontală
            hy = (b[1] + b[3]) * (.62 if not upper else .5)
            put(pen, 'hyphen', cx + (60 if not upper else 5), hy - 60, 1.15 if not upper else 1.45, sy=1.1)
        elif kind == 'o':  # ø Ø: tăietură oblică
            h = b[3] - b[1]; put(pen, 'slash', cx, b[1] - h * .08, (h * 1.16) / bounds('slash')[3] * .9, sy=(h * 1.16) / (bounds('slash')[3] - bounds('slash')[1]) * .9)
    add(ord(ch), nm, draw, hmtx[bn][0])


def compose_glyph(ch, adv, draw): add(ord(ch), 'uni%04X' % ord(ch), draw, adv)


# --- litere cu semne ---------------------------------------------------------------------------------------------------------------
todo = []
for cp in list(range(0xC0, 0x180)) + [0x1CD, 0x1CE, 0x1E6, 0x1E7, 0x1E8, 0x1E9, 0x1EA, 0x1EB]:
    ch = chr(cp)
    if cp in cm: continue
    d = unicodedata.normalize('NFD', ch)
    if len(d) >= 2 and d[0].isascii() and d[0].isalpha() and all(c in MARKS for c in d[1:]):
        todo.append((ch, d[0], [MARKS[c] for c in d[1:]]))
SPECIAL_APOS = {'ď': 'd', 'ť': 't', 'ľ': 'l', 'Ľ': 'L', 'Ď': 'D', 'Ť': 'T'}
for ch, base, kinds in todo:
    if ch in SPECIAL_APOS: continue
    compose_mark(ch, base, kinds, drop_dot=(base in 'ij' and 'ogonek' not in kinds))
for ch, base in SPECIAL_APOS.items(): compose_apos(ch, base)
# i fără punct și İ
if 0x131 not in made: compose_mark('ı', 'i', [], drop_dot=True)
if 0x130 not in made: compose_mark('İ', 'I', ['dot'])
# bare, ligaturi
compose_stroke('ł', 'l', 'l'); compose_stroke('Ł', 'L', 'l'); compose_stroke('đ', 'd', 'd'); compose_stroke('Đ', 'D', 'd'); compose_stroke('ø', 'o', 'o'); compose_stroke('Ø', 'O', 'o')
compose_pair('ß', 's', 's', 70); compose_pair('æ', 'a', 'e', 70); compose_pair('Æ', 'A', 'E', 90); compose_pair('œ', 'o', 'e', 60); compose_pair('Œ', 'O', 'E', 50)

# --- punctuație ----------------------------------------------------------------------------------------------------------------------
def inv(ch, base):
    bn = gname(base); b = bounds(bn); nm = 'uni%04X' % ord(ch)
    def draw(pen):
        gs[bn].draw(TransformPen(pen, (-1, 0, 0, -1, b[0] + b[2], b[1] + b[3] - 150)))
    add(ord(ch), nm, draw, hmtx[bn][0])
inv('¿', '?'); inv('¡', '!')


def dash(ch, k):
    b = bounds('hyphen'); w = (b[2] - b[0]) * k
    def draw(pen): put(pen, 'hyphen', b[0] + w / 2, b[1], k, sy=1.15, anchor='center')
    compose_glyph(ch, int(w + 70), draw)
dash('–', 2.1); dash('—', 3.3); dash('−', 1.5)


def guill(ch, n):
    b = bounds(n)
    def draw(pen):
        put(pen, n, 0, 150, 1.1, anchor='left'); put(pen, n, 140, 150, 1.1, anchor='left')
    compose_glyph(ch, 420, draw)
guill('«', 'less'); guill('»', 'greater')


def single(ch, n):
    def draw(pen): put(pen, n, 0, 150, 1.1, anchor='left')
    compose_glyph(ch, 290, draw)
single('‹', 'less'); single('›', 'greater')


def lowquote(ch, k):
    def draw(pen):
        for i in range(k): put(pen, 'comma', 20 + i * 100, -90, 1.5, anchor='left')
    compose_glyph(ch, 120 + 100 * k, draw)
lowquote('‚', 1); lowquote('„', 2)


def dots(ch, n, y, s, step):
    def draw(pen):
        for i in range(n): put(pen, 'period', 20 + i * step, y, s, anchor='left')
    compose_glyph(ch, 60 + n * step, draw)
dots('…', 3, 10, 1.15, 150); dots('·', 1, 230, 1.2, 100); dots('•', 1, 180, 2.6, 100)

# --- înregistrare --------------------------------------------------------------------------------------------------------------------------
f.setGlyphOrder(order); glyf.glyphOrder = order; f['maxp'].numGlyphs = len(order)
for t in f['cmap'].tables:
    if t.isUnicode(): t.cmap.update(made)
if 'post' in f: f['post'].formatType = 3.0
if 'hdmx' in f: del f['hdmx']
if 'LTSH' in f: del f['LTSH']
f.save(dst)
print('glife adăugate:', len(made))
if woff:
    g = TTFont(dst); g.flavor = 'woff2'; g.save(woff)
    print('woff2:', woff)
