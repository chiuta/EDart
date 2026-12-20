"""Reduce fontul Hiatus (extins cu tools/hiatus_extend.py) la ce se folosește în titluri, FĂRĂ nicio modificare a contururilor, și scrie două fișiere woff2:

  fonts/Hiatus.woff2       fontul întreg pentru titluri: toate literele (cu toate diacriticele limbilor cu alfabet latin), cifrele și semnele de punctuație
  fonts/Hiatus-core.woff2  „miezul” pentru română și engleză: doar caracterele care apar în titlurile h1/h2 din aceste două limbi (aplicația și paginile statice)

Paginile în română și engleză cer miezul (≈ 90 KB, față de 130 KB înainte); orice alt caracter din titlu (de ex. o literă rară) cade automat pe fontul întreg,
care se descarcă doar atunci (`unicode-range` pe miez + familia de rezervă „Hiatus” în css/style.css), deci nu apare niciodată o literă de rezervă (serif) în locul uneia din Hiatus.
Celelalte limbi cer doar fontul întreg (≈ 118 KB față de 130 KB). Nu se împarte fontul întreg în două fișiere complementare: literele accentuate repetă conturul literei de bază,
iar compresia (brotli) le deduplică doar în același fișier — împărțit, ar cere împreună ≈ 175 KB.

Se elimină doar ce nu poate apărea în titluri: indicațiile de hinting (fontul practic nu are), tabela VDMX și simbolurile (# $ * < = > @ [ \\ ] ^ _ ` { | } ~ ¢ £ ¥ × ÷).
Se păstrează kern/GPOS (kerning), numele și licența.

Rulare (de la rădăcina depozitului):
  python3 tools/hiatus_extend.py fonts/Hiatus-ro.ttf /tmp/Hiatus-latin.ttf
  python3 tools/hiatus_subset.py /tmp/Hiatus-latin.ttf fonts
Scriptul tipărește și regula @font-face a miezului (unicode-range), de lipit în css/style.css. Dacă titlurile site-ului capătă litere noi, miezul se reface
cu lista actualizată din CORE (tools/hiatus-chars.mjs colectează caracterele din titluri; vezi docs/performance.md).
"""
import os, sys
from fontTools import subset
from fontTools.ttLib import TTFont

KEEP_PUNCT = " !\"'%&()+,-./:;?·«»¿¡–—‘’‚“”„‹›•…−"
# miezul = caracterele din titlurile (main h1/h2 cu fontul Hiatus + sigla „artED”) din română și engleză, colectate din toate rutele aplicației și din paginile statice
# (tools/hiatus-chars.mjs), plus toate cifrele și majusculele cu diacritice românești (ca un titlu nou să nu ceară fontul întreg)
CORE = " !'(),-0123456789:?ABCDEFGHIKLMNOPQRSTUVWYabcdefghijklmnopqrstuvwxyzÂÎĂȘȚâîășț—“”„"


def keep(cm):
    return [c for c in sorted(cm) if c >= 0x20 and (chr(c).isalpha() or chr(c).isdigit() or chr(c) in KEEP_PUNCT)]


def ranges(cps):
    cps = sorted(set(cps)); out = []; s = p = None
    for c in cps:
        if s is None: s = p = c
        elif c == p + 1: p = c
        else: out.append((s, p)); s = p = c
    if s is not None: out.append((s, p))
    return ','.join('U+%04X' % a if a == b else 'U+%04X-%04X' % (a, b) for a, b in out)


def make(src, cps, dst):
    opts = subset.Options()
    opts.flavor = 'woff2'; opts.layout_features = ['*']; opts.name_IDs = ['*']; opts.notdef_outline = True
    opts.hinting = False; opts.legacy_kern = True; opts.glyph_names = False; opts.drop_tables += ['VDMX']
    f = subset.load_font(src, opts); s = subset.Subsetter(opts); s.populate(unicodes=cps); s.subset(f)
    subset.save_font(f, dst, opts)
    return sorted(TTFont(dst).getBestCmap())


def main():
    if len(sys.argv) < 3: sys.exit(__doc__)
    src, outdir = sys.argv[1], sys.argv[2]
    cm = TTFont(src).getBestCmap(); allk = keep(cm)
    miss = [ch for ch in CORE if ord(ch) not in cm]
    if miss: print('ATENȚIE: caractere din miez care lipsesc din font:', ''.join(miss))
    core = [c for c in map(ord, CORE) if c in cm]
    for name, cps in (('Hiatus.woff2', allk), ('Hiatus-core.woff2', core)):
        dst = os.path.join(outdir, name); got = make(src, cps, dst)
        print('%-18s %3d glife  %6d B' % (name, len(got), os.path.getsize(dst)))
        if name == 'Hiatus-core.woff2':
            print('@font-face{font-family:"Hiatus Core";src:url(../fonts/%s) format("woff2");font-display:swap;unicode-range:%s}' % (name, ranges(got)))


if __name__ == '__main__':
    main()
