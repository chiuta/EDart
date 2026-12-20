"""Elimină din JPEG-uri, FĂRĂ recodificare (pixelii rămân identici bit cu bit), pachetele XMP Adobe/Lightroom (uneori > 1 MB, „Extended XMP”).

Contextul: câteva fotografii exportate din Lightroom (media/2025/01/20250214_*.jpg) aveau 0,2–1,1 MB de setări de dezvoltare în XMP, deși imaginea în sine are 80–150 KB;
siteul le servește ca original (pagini de lucrare, galerie), deci se descărcau degeaba. Se păstrează tot restul: EXIF, profilul de culoare ICC, JFIF, Adobe, comentarii.

Rulare:  python3 tools/strip_jpeg_meta.py [--min-kb 8] [--dry-run] [fișiere sau directoare…]      (implicit: media/2025)
Idempotent. Fiecare fișier rescris este verificat: aceeași dimensiune, aceiași pixeli (comparare după decodare) și structură JPEG validă; altfel rămâne neatins.
"""
import glob, os, struct, sys

XMP = (b'http://ns.adobe.com/xap/1.0/', b'http://ns.adobe.com/xmp/extension/')


def strip(b):
    """returnează (octeți fără XMP, octeți eliminați) sau None dacă structura nu e cea așteptată"""
    if b[:2] != b'\xff\xd8': return None
    out = bytearray(b[:2]); i = 2; removed = 0
    while i + 4 <= len(b):
        if b[i] != 0xff: return None
        m = b[i + 1]
        if m == 0xff: out.append(0xff); i += 1; continue          # umplutură
        if m == 0xda: out += b[i:]; return bytes(out), removed      # începe imaginea: restul se copiază neschimbat
        if m == 0x01 or 0xd0 <= m <= 0xd8: out += b[i:i + 2]; i += 2; continue
        ln = struct.unpack('>H', b[i + 2:i + 4])[0]
        seg = b[i:i + 2 + ln]
        if m == 0xe1 and seg[4:].startswith(XMP): removed += len(seg)
        else: out += seg
        i += 2 + ln
    return None


def same_pixels(a, b):
    from PIL import Image
    import io
    ia, ib = Image.open(io.BytesIO(a)), Image.open(io.BytesIO(b))
    ia.load(); ib.load()
    return ia.size == ib.size and ia.mode == ib.mode and ia.tobytes() == ib.tobytes()


def main():
    args = sys.argv[1:]; mn = 8; dry = False; paths = []
    while args:
        a = args.pop(0)
        if a == '--min-kb': mn = float(args.pop(0))
        elif a == '--dry-run': dry = True
        else: paths.append(a)
    files = []
    for p in paths or ['media/2025']:
        files += sorted(glob.glob(os.path.join(p, '**', '*.jp*g'), recursive=True)) if os.path.isdir(p) else [p]
    tot = 0
    for f in files:
        b = open(f, 'rb').read(); r = strip(b)
        if not r or r[1] < mn * 1024: continue
        nb, rem = r
        if nb[-2:] != b'\xff\xd9' or not same_pixels(b, nb): print('NEATINS (verificare eșuată):', f); continue
        print('%-60s %7d -> %7d B  (-%d KB XMP)' % (f, len(b), len(nb), rem // 1024)); tot += rem
        if not dry: open(f, 'wb').write(nb)
    print('total eliminat:', tot // 1024, 'KB', '(simulare)' if dry else '')


if __name__ == '__main__':
    main()
