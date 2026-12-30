#!/usr/bin/env python3
"""Scurtează bara lui «ț» din fonts/Hiatus-ro.ttf (bara lungă a lui «t» se suprapunea cu litera dinaintea ei și «ț» părea un «i» cu virgulă).
Folosire: python3 tools/hiatus_tcomma.py fonts/Hiatus-ro.ttf   (apoi regenerează woff2: vezi tools/hiatus_extend.py și tools/hiatus_subset.py)"""
import sys, pathops
from fontTools.ttLib import TTFont
from fontTools.pens.ttGlyphPen import TTGlyphPen
from fontTools.pens.recordingPen import RecordingPen
f = sys.argv[1]; XMIN, XMAX, YMIN, YMAX = 40, 560, 590, 790   # fereastra păstrată pentru bară
t = TTFont(f); gs = t.getGlyphSet(); name = t.getBestCmap()[0x163]
def path_of(n):
    p = pathops.Path(); gs[n].draw(p.getPen()); return p
g = path_of(name)
# regiune de tăiat: banda barei, în afara ferestrei [XMIN, XMAX]
cut = pathops.Path(); pen = cut.getPen()
for x0, x1 in ((-400, XMIN), (XMAX, 1100)):
    pen.moveTo((x0, YMIN)); pen.lineTo((x1, YMIN)); pen.lineTo((x1, YMAX)); pen.lineTo((x0, YMAX)); pen.closePath()
res = pathops.op(g, cut, pathops.PathOp.DIFFERENCE)
tp = TTGlyphPen(gs); res.draw(tp)
t['glyf'][name] = tp.glyph()
t['hmtx'][name] = (t['hmtx'][name][0], t['glyf'][name].xMin if hasattr(t['glyf'][name], 'xMin') else 0)
t.save(f); print('ț: bară scurtată în', f)
