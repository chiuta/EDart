#!/usr/bin/env python3
"""Asociază miniaturile Facebook (rezoluție mică, 206 px, decupate pătrat) cu originalele de mare rezoluție.

Utilizare:
  python3 tools/associate_hires.py <folder_cu_originale> [--apply] [--max 1800]
Folderul poate fi exportul oficial Facebook (your_facebook_activity/posts/media/…) sau orice folder cu
fotografii originale (se caută recursiv). Potrivirea se face după conținut (hash perceptual DCT pe
decupajul pătrat central + corelație pe miniatura 16x16), deci nu depinde de nume sau ID-uri.
Fără --apply doar raportează. Cu --apply: scrie media/fb/<id>.webp (mare), media/fb/t/<id>.webp (420 px),
actualizează js/social.js (full/img, scoate lo) și EDART_DIM.
"""
import sys, os, re, json, glob
import numpy as np
from PIL import Image, ImageOps
import cv2
ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
EXT = ('.jpg', '.jpeg', '.png', '.webp', '.heic')

def sq(im):
    w, h = im.size; s = min(w, h)
    return im.crop(((w - s) // 2, (h - s) // 2, (w - s) // 2 + s, (h - s) // 2 + s))

def feat(im, crop):
    im = ImageOps.exif_transpose(im).convert('L')
    if crop: im = sq(im)
    a = np.asarray(im.resize((32, 32), Image.LANCZOS), dtype=np.float32)
    d = cv2.dct(a)[:8, :8].flatten()[1:]
    return d > np.median(d), np.asarray(im.resize((16, 16), Image.LANCZOS), dtype=np.float32).flatten()

def load_social():
    p = os.path.join(ROOT, 'js/social.js'); s = open(p, encoding='utf-8').read()
    m = re.match(r'(.*?JSON\.parse\()("(?:[^"\\]|\\.)*")(\);.*)', s, re.S)
    return p, m.group(1), json.loads(json.loads(m.group(2))), m.group(3)

def match(small_paths, big_paths, hd=8, corr=.9):
    keys, H, P = [], [], []
    for p in big_paths:
        try: h, t = feat(Image.open(p), True)
        except Exception: continue
        keys.append(p); H.append(h); P.append(t)
    H = np.array(H); P = np.array(P); out = {}
    for sid, sp in small_paths.items():
        h, t = feat(Image.open(sp), False)
        d = (H != h).sum(1); i = int(d.argmin())
        if d[i] <= hd and np.corrcoef(t, P[i])[0, 1] > corr: out[sid] = (keys[i], int(d[i]))
    return out

def main():
    a = [x for x in sys.argv[1:] if not x.startswith('--')]
    if not a: print(__doc__); return
    apply = '--apply' in sys.argv; mx = int(sys.argv[sys.argv.index('--max') + 1]) if '--max' in sys.argv else 1800
    big = [p for p in glob.glob(os.path.join(a[0], '**', '*'), recursive=True) if p.lower().endswith(EXT)]
    small = {os.path.basename(p)[:-5]: p for p in glob.glob(os.path.join(ROOT, 'media/fb/*.webp'))}
    small = {k: v for k, v in small.items() if Image.open(v).size[0] <= 500}
    print(len(big), 'originale;', len(small), 'miniaturi mici')
    r = match(small, big); print('potriviri:', len(r))
    if not apply: 
        for k, (p, d) in list(r.items())[:20]: print(k, '←', p, d)
        return
    sp, head, D, tail = load_social(); dims = {}
    os.makedirs(os.path.join(ROOT, 'media/fb/t'), exist_ok=True)
    for sid, (bp, d) in r.items():
        im = ImageOps.exif_transpose(Image.open(bp)).convert('RGB'); im.thumbnail((mx, mx))
        im.save(os.path.join(ROOT, f'media/fb/{sid}.webp'), 'WEBP', quality=78, method=6)
        t = im.copy(); t.thumbnail((420, 420)); t.save(os.path.join(ROOT, f'media/fb/t/{sid}.webp'), 'WEBP', quality=62, method=6)
        dims[f'media/fb/{sid}.webp'] = list(im.size); dims[f'media/fb/t/{sid}.webp'] = list(t.size)
        for it in D['items']:
            if it.get('src') == 'facebook' and ('fbid=' + sid) in it.get('url', ''):
                it['full'] = f'media/fb/{sid}.webp'; it['img'] = f'media/fb/t/{sid}.webp'; it.pop('lo', None)
    open(sp, 'w', encoding='utf-8').write(head + json.dumps(json.dumps(D, ensure_ascii=False, separators=(',', ':')), ensure_ascii=False) + tail +
        '\nwindow.EDART_DIM=Object.assign(window.EDART_DIM||{},' + json.dumps(dims) + ');\n')
    print('aplicat:', len(r))
if __name__ == '__main__': main()
