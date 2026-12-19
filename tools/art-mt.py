#!/usr/bin/env python3
"""Traducere automată (NLLB-200, local, pe CPU) a articolelor lungi (unitățile 472–926 din i18n/work/src.tsv).

Folosit doar pentru limbile fără traducere scrisă manual. Titlurile din cuprins se compun din titlurile traduse ale secțiunilor,
ca linkurile din cuprins să se potrivească exact cu titlurile din text.

  python3 tools/art-mt.py --model /tmp/mt/nllb13 --langs yi,crh [--beam 4]     # traduce → i18n/work/art/<cod>.json
  python3 tools/art-mt.py --apply yi,crh                                        # scrie i18n/work/<cod>.a1..a5.tsv

Unitățile cu propoziții a căror traducere a fost respinsă (marcaje {n} pierdute, scriere greșită, repetiții, copiat netradus) nu se
scriu: sunt listate în i18n/work/art/<cod>.fail.json și se completează manual în i18n/work/art/<cod>.fix.tsv (număr TAB text)."""
import argparse, importlib.util, json, os, re, sys, time

ROOT = os.path.abspath(os.path.join(os.path.dirname(__file__), '..'))
W = os.path.join(ROOT, 'i18n', 'work')
A = os.path.join(W, 'art')
CH = {1: (472, 560), 2: (561, 660), 3: (661, 770), 4: (771, 870), 5: (871, 926)}
HEADS = {475: [481, 493, 503, 509, 519, 524, 547, 556, 570, 585, 607, 623, 634, 652, 656, 667],
         676: [689, 701, 715, 721, 743, 764, 779, 791, 821, 828, 833]}
EMOJI = re.compile(r'(?:\s*[\U0001F300-\U0001FAFF\u2600-\u27BF\u2B50\uFE0F\u200d]+)+\s*$')
sp_ = importlib.util.spec_from_file_location('smt', os.path.join(ROOT, 'tools', 'social-mt.py'))
smt = importlib.util.module_from_spec(sp_); sp_.loader.exec_module(smt)
NL, ok = smt.NL, smt.ok


def load_src():
    src = {}
    for l in open(os.path.join(W, 'src.tsv'), encoding='utf-8'):
        l = l.rstrip('\n')
        if '\t' in l:
            n, t = l.split('\t', 1)
            if n.isdigit(): src[int(n)] = t
    return src


def split_sent(t):
    out = []; i = 0
    for m in re.finditer(r'[.!?…]+["”“»)\]]*(\s+)(?=["„“«(•A-ZĂÂÎȘȚ0-9{])', t):
        out.append(t[i:m.start(1)]); i = m.end(1)
    out.append(t[i:])
    out = [x.strip() for x in out if x.strip()]
    res = []
    for x in out:  # bucăți minuscule (numerotare „{0}.”) se lipesc de următoarea
        if res and len(re.findall(r'[^\W\d_]', res[-1])) < 3 and not res[-1].endswith(('?', '!')): res[-1] += ' ' + x
        else: res.append(x)
    return res


def prep(unit):
    """-> (prefix_bullet, [(propoziție_fără_emoji, emoji_final)])"""
    b = ''
    if unit.startswith('• '): b, unit = '• ', unit[2:]
    parts = []
    for s in split_sent(unit):
        m = EMOJI.search(s); e = ''
        if m and len(s) > len(m.group(0)): e = m.group(0).strip(); s = s[:m.start()].rstrip()
        parts.append((s, e))
    return b, parts


def main():
    ap = argparse.ArgumentParser()
    ap.add_argument('--model'); ap.add_argument('--langs', required=True); ap.add_argument('--beam', type=int, default=4)
    ap.add_argument('--chunk', type=int, default=64); ap.add_argument('--apply', action='store_true')
    a = ap.parse_args()
    os.makedirs(A, exist_ok=True)
    src = load_src()
    for toc, hs in HEADS.items():  # titlurile din cuprins = titlurile secțiunilor
        titles = src[toc].split(': ', 1)[1].split(' · ')
        assert len(titles) == len(hs), (toc, titles)  # (unitatea 656 are în cuprins „Nouă recomandări pe repede înainte”; se folosește titlul secțiunii)
    if a.apply: return apply(a.langs.split(','), src)
    import ctranslate2, sentencepiece as spm
    sp = spm.SentencePieceProcessor(); sp.load(os.path.join(a.model, 'sentencepiece.bpe.model'))
    tr = ctranslate2.Translator(a.model, device='cpu', compute_type='int8', intra_threads=2, inter_threads=1)
    units = {n: src[n] for c in CH.values() for n in range(c[0], c[1] + 1) if n not in HEADS}
    for toc in HEADS: units[toc] = src[toc].split(': ', 1)[0]  # doar partea de introducere
    for code in a.langs.split(','):
        if code not in NL: print('limbă fără model:', code); continue
        t0 = time.time()
        prepd = {n: prep(u) for n, u in units.items()}
        pieces = sorted({s for _, ps in prepd.values() for s, _ in ps}, key=len)
        cache = {}

        def run(batch, beam, rp, nr=0):
            toks = [['ron_Latn'] + sp.encode(s, out_type=str) + ['</s>'] for s in batch]
            kw = dict(target_prefix=[[NL[code]]] * len(toks), beam_size=beam, max_decoding_length=256, repetition_penalty=rp,
                      max_batch_size=1024, batch_type='tokens')
            if nr: kw['no_repeat_ngram_size'] = nr
            return [sp.decode(r.hypotheses[0][1:]) for r in tr.translate_batch(toks, **kw)]

        bad = []
        for i in range(0, len(pieces), a.chunk):
            part = pieces[i:i + a.chunk]
            for s, t in zip(part, run(part, a.beam, 1.1)):
                t = ok(code, s, t)
                if t is None: bad.append(s)
                else: cache[s] = t
            print(f'[{code}] {min(i + a.chunk, len(pieces))}/{len(pieces)}  {time.time() - t0:.0f}s  de reluat: {len(bad)}', flush=True)
        still = []
        for i in range(0, len(bad), a.chunk):  # a doua încercare: fascicul mai larg, penalizare mai mare
            part = bad[i:i + a.chunk]
            for s, t in zip(part, run(part, 6, 1.3, 4)):
                t = ok(code, s, t)
                if t is None: still.append(s)
                else: cache[s] = t
        last = []
        for s in still:  # a treia: pe fraze scurte (la virgulă / punct și virgulă)
            cl = [c for c in re.split(r'(?<=[,;:])\s+', s) if c.strip()]
            if len(cl) < 2: last.append(s); continue
            outs = run(cl, 5, 1.2, 4); res = []
            for c, t in zip(cl, outs):
                t = ok(code, c, t); res.append(t)
            if all(res): cache[s] = ' '.join(res)
            else: last.append(s)
        done = {}; fail = {}
        for n, (b, ps) in prepd.items():
            miss = [s for s, _ in ps if s not in cache]
            if miss: fail[n] = miss; continue
            done[n] = b + ' '.join((cache[s] + ((' ' + e) if e else '')) for s, e in ps)
        json.dump(done, open(os.path.join(A, code + '.json'), 'w', encoding='utf-8'), ensure_ascii=False)
        json.dump(fail, open(os.path.join(A, code + '.fail.json'), 'w', encoding='utf-8'), ensure_ascii=False, indent=1)
        print(f'[{code}] gata: {len(done)} unități, {len(fail)} cu propoziții respinse, {time.time() - t0:.0f}s', flush=True)


def apply(langs, src):
    for code in langs:
        done = json.load(open(os.path.join(A, code + '.json'), encoding='utf-8')); done = {int(k): v for k, v in done.items()}
        fp = os.path.join(A, code + '.fix.tsv'); fix = {}
        if os.path.exists(fp):
            for l in open(fp, encoding='utf-8'):
                l = l.rstrip('\n')
                if '\t' in l: n, t = l.split('\t', 1); fix[int(n)] = t
        done.update(fix)
        for toc, hs in HEADS.items():  # cuprins = introducere + titlurile traduse
            if toc in fix: continue
            if toc in done and all(h in done for h in hs): done[toc] = done[toc] + ': ' + ' · '.join(done[h] for h in hs)
            else: done.pop(toc, None)
        miss = []
        for k, (a, b) in CH.items():
            lines = []
            for n in range(a, b + 1):
                if n in done: lines.append(f'{n}\t{done[n]}')
                else: miss.append(n)
            open(os.path.join(W, f'{code}.a{k}.tsv'), 'w', encoding='utf-8').write('\n'.join(lines) + '\n')
        print(f'{code}: {455 - len(miss)}/455 unități scrise; lipsesc: {miss}')


if __name__ == '__main__':
    main()
