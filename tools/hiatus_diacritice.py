import sys
from fontTools.ttLib import TTFont
from fontTools.pens.ttGlyphPen import TTGlyphPen
from fontTools.pens.transformPen import TransformPen
from fontTools.pens.boundsPen import BoundsPen
from fontTools.pens.recordingPen import RecordingPen
src,dst=sys.argv[1:3]
f=TTFont(src);gs=f.getGlyphSet();cm=f.getBestCmap();glyf=f['glyf'];hmtx=f['hmtx']
def bounds(n):
    bp=BoundsPen(gs);gs[n].draw(bp);return bp.bounds
def draw_base(pen,n,drop_top=False):
    if not drop_top:
        gs[n].draw(pen);return
    rp=RecordingPen();gs[n].draw(rp);cur=[];res=[]
    for op,args in rp.value:
        cur.append((op,args))
        if op in('closePath','endPath'):res.append(cur);cur=[]
    for c in res:
        ys=[p[1] for op,a in c for p in a if p]
        if min(ys)>=430:continue
        for op,a in c:getattr(pen,op)(*a)
def mark_circ(pen,cx,ybase,scale):
    b=bounds('asciicircum');mx=(b[0]+b[2])/2
    gs['asciicircum'].draw(TransformPen(pen,(scale,0,0,scale,cx-mx*scale,ybase-b[1]*scale)))
def mark_comma(pen,cx,ybase,scale):
    b=bounds('comma');mx=(b[0]+b[2])/2
    gs['comma'].draw(TransformPen(pen,(scale,0,0,scale,cx-mx*scale,ybase-b[3]*scale)))
def mark_breve(pen,cx,y,w):
    h = w * .40; tm = w * .15; te = w * .05
    L = (cx - w / 2, y + h); R = (cx + w / 2, y + h)
    co = y - h * .95
    pen.moveTo(L); pen.qCurveTo((cx, co), R)
    pen.lineTo((R[0] - te * 1.2, R[1] + te * .5))
    pen.qCurveTo((cx, co + 2 * tm), (L[0] + te * 1.2, L[1] + te * .5))
    pen.closePath()
spec={'ă':('a','breve'),'â':('a','circ'),'î':('i','circ'),'Ă':('A','breve'),'Â':('A','circ'),'Î':('I','circ'),
 'ș':('s','comma'),'ț':('t','comma'),'Ș':('S','comma'),'Ț':('T','comma')}
names={'ă':'abreve','â':'acircumflex','î':'icircumflex','Ă':'Abreve','Â':'Acircumflex','Î':'Icircumflex','ș':'scommaaccent','ț':'tcommaaccent','Ș':'Scommaaccent','Ț':'Tcommaaccent'}
order=f.getGlyphOrder()[:];new={}
for ch,(bc,kind) in spec.items():
    bn=cm[ord(bc)];b=bounds(bn);cx=(b[0]+b[2])/2
    if bc in 'tT':cx=hmtx[bn][0]*0.55
    up=ch.isupper();pen=TTGlyphPen(gs)
    draw_base(pen,bn,drop_top=(ch=='î'))
    top=b[3] if up else (500 if bc=='t' else 485 if bc!='i' else 440)
    if kind=='circ':mark_circ(pen,cx+(0 if up else 10),top+(40 if up else 55),.7 if up else .62)
    elif kind=='breve':mark_breve(pen,cx+5,top+(45 if up else 60),270 if up else 230)
    else:mark_comma(pen,cx+20,-20,1.15)
    nm=names[ch];glyf[nm]=pen.glyph();order.append(nm);hmtx[nm]=hmtx[bn];new[ord(ch)]=nm
f.setGlyphOrder(order);glyf.glyphOrder=order;f['maxp'].numGlyphs=len(order)
extra={0x15F:'ș',0x163:'ț',0x15E:'Ș',0x162:'Ț'}
for t in f['cmap'].tables:
    if t.isUnicode():
        t.cmap.update(new)
        for k,v in extra.items():t.cmap[k]=new[ord(v)]
f['post'].formatType=3.0
f.save(dst)
