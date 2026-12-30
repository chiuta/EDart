#!/usr/bin/env python3
"""Mărește corpul lui «ă» (abreve) din fonts/Hiatus-ro.ttf: «a» din Hiatus e mai mic decât restul literelor, iar «ă» părea mic în «Demetercă».
Corpul se scalează cu S față de marginea stângă și linia de bază; semiluna (breve) își păstrează mărimea și urcă odată cu corpul.
Folosire: python3 tools/hiatus_abreve_size.py fonts/Hiatus-ro.ttf  (pornește din fișierul curent; rulează o singură dată pe o copie curată)"""
import sys
from fontTools.ttLib import TTFont
from fontTools.pens.ttGlyphPen import TTGlyphPen
from fontTools.pens.recordingPen import RecordingPen
from fontTools.pens.transformPen import TransformPen
f = sys.argv[1]; S = 1.16
t = TTFont(f); gs = t.getGlyphSet(); name = t.getBestCmap()[0x103]
rp = RecordingPen(); gs[name].draw(rp)
cs, cur = [], []
for op, a in rp.value:
    cur.append((op, a))
    if op in ('closePath', 'endPath'): cs.append(cur); cur = []
def ymin(c): return min(p[1] for op, a in c for p in a)
body = [c for c in cs if ymin(c) < 500]; breve = [c for c in cs if ymin(c) >= 500]
top = max(p[1] for c in body for op, a in c for p in a)
x0 = min(p[0] for c in body for op, a in c for p in a)
dy = top * (S - 1) + 8
pen = TTGlyphPen(gs)
def put(cont, m):
    tp = TransformPen(pen, m)
    for c in cont:
        for op, a in c: getattr(tp, op)(*a)
put(body, (S, 0, 0, S, x0 * (1 - S), 0))
put(breve, (1.04, 0, 0, 1.04, -0.04 * (x0 + 190) + (S - 1) * 190 * 0.9, dy))
t['glyf'][name] = pen.glyph()
adv, lsb = t['hmtx'][name]; t['hmtx'][name] = (round(adv + (S - 1) * 380), t['glyf'][name].xMin if False else lsb)
t.save(f); print('ă mărit ×', S)
