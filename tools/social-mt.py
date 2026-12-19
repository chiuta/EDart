#!/usr/bin/env python3
"""Traduce automat unitățile postărilor sociale (i18n/work/social-units.json) cu NLLB-200 (CTranslate2, rulează local pe CPU).

Folosire:
  python3 tools/social-mt.py --model /tmp/mt/nllb13 --langs pl,tr,cs [--limit 300] [--beam 3]

Rezultat: i18n/work/social/<cod>.json  (cheie unitate -> traducere cu aceleași {n}); reia de unde a rămas.
Unitățile cu marcaje {n} (hashtag, @mențiune, adresă, emoji) pe care modelul le strică primesc a treia încercare, cu marcajele
înlocuite temporar prin nume proprii inventate (se aplică automat; --rescue o rulează și pe unitățile deja marcate ca eșuate).
Limbile fără model NLLB (romani, rusină, latină) nu se traduc: postările rămân în original.
Unitățile cu rezultat suspect (marcaje {n} pierdute, scriere greșită, repetiții, copiat fără traducere) se omit, nu se afișează."""
import argparse, json, os, re, sys, time
import ctranslate2, sentencepiece as spm

NL = {'en': 'eng_Latn', 'fr': 'fra_Latn', 'it': 'ita_Latn', 'es': 'spa_Latn', 'pt': 'por_Latn', 'de': 'deu_Latn', 'hu': 'hun_Latn',
      'uk': 'ukr_Cyrl', 'ru': 'rus_Cyrl', 'tr': 'tur_Latn', 'crh': 'crh_Latn', 'sr': 'srp_Cyrl', 'sk': 'slk_Latn', 'bg': 'bul_Cyrl',
      'hr': 'hrv_Latn', 'el': 'ell_Grek', 'yi': 'ydd_Hebr', 'cs': 'ces_Latn', 'pl': 'pol_Latn', 'hy': 'hye_Armn', 'sq': 'als_Latn',
      'mk': 'mkd_Cyrl', 'eo': 'epo_Latn', 'ro': 'ron_Latn', 'ja': 'jpn_Jpan', 'ko': 'kor_Hang', 'zh': 'zho_Hans'}
SCRIPT = {'uk': r'\u0400-\u04FF', 'ru': r'\u0400-\u04FF', 'sr': r'\u0400-\u04FF', 'bg': r'\u0400-\u04FF', 'mk': r'\u0400-\u04FF',
          'el': r'\u0370-\u03FF\u1F00-\u1FFF', 'hy': r'\u0530-\u058F', 'yi': r'\u0590-\u05FF\uFB1D-\uFB4F',
          'ja': r'\u3040-\u30FF\u4E00-\u9FFF\u3400-\u4DBF', 'ko': r'\uAC00-\uD7AF\u1100-\u11FF\u3130-\u318F', 'zh': r'\u4E00-\u9FFF\u3400-\u4DBF'}
CJK = {'ja', 'ko', 'zh'}
LANGID_OK = {'ro', 'en', 'es', 'fr', 'it', 'de', 'pt', 'hu', 'ru', 'uk', 'pl', 'tr', 'cs', 'sk', 'hr', 'bg', 'el', 'sq', 'mk', 'eo', 'sr'}
PH = re.compile(r'\{\s*(\d+)\s*\}')
ROOT = os.path.abspath(os.path.join(os.path.dirname(__file__), '..'))
W = os.path.join(ROOT, 'i18n', 'work')


def phs(s): return sorted(re.findall(r'\{\d+\}', s))


def detect_sources(units):
    """limba sursă pentru fiecare unitate: py3langid pentru frazele lungi, altfel limba postării"""
    cache_p = os.path.join(W, 'social-units.lang.json')
    cache = json.load(open(cache_p, encoding='utf-8')) if os.path.exists(cache_p) else {}
    import py3langid
    ident = py3langid.langid.LanguageIdentifier.from_modelpath(os.path.join(str(py3langid.langid.MODEL_DIR), str(py3langid.langid.MODEL_FILE)), norm_probs=True)
    ident.set_languages(sorted(LANGID_OK))
    for u in units:
        if u['k'] in cache: continue
        s = re.sub(r'\{\d+\}', ' ', u['s']); pl = u.get('pl', '?'); pl = pl if pl in ('ro', 'en') else 'en'
        lang = pl
        letters = len(re.findall(r'[^\W\d_]', s))
        if letters >= 25:
            l, p = ident.classify(s)
            if p >= 0.85: lang = l
        elif re.search(r'[ăâîșțĂÂÎȘȚ]', s): lang = 'ro'
        cache[u['k']] = lang
    json.dump(cache, open(cache_p, 'w', encoding='utf-8'), ensure_ascii=False)
    return cache


def ok(code, s, t):
    t = PH.sub(lambda m: '{' + m.group(1) + '}', t).strip()
    if not re.match(r'[-–—•]\s', s): t = re.sub(r'^[-–—•]\s+', '', t)  # liniuță rătăcită la început
    if not t: return None
    if phs(s) != phs(t): return None
    bare_s = re.sub(r'\{\d+\}', ' ', s); bare_t = re.sub(r'\{\d+\}', ' ', t)
    if len(bare_s.strip()) >= 12:
        r = len(t) / max(1, len(s))
        if r < (0.08 if code in CJK else 0.3) or r > 3.8: return None
        if bare_t.strip().lower() == bare_s.strip().lower(): return None
    if re.search(r'(.{4,}?)\1{3,}', t): return None
    if re.search(r'\b(\w+)(\s+\1){3,}', t, re.I): return None
    sc = SCRIPT.get(code)
    if sc:
        letters = re.findall(r'[^\W\d_]', bare_t)
        if len(letters) >= 12:
            good = len(re.findall('[' + sc + ']', bare_t))
            if good / len(letters) < 0.6: return None
    if '\n' in t or '\t' in t: return None
    return t


SURR = ['Zorvak', 'Mirlan', 'Tobiax', 'Quelnor', 'Vandrix', 'Jorvin', 'Kelmar', 'Pyrnok']  # nume proprii inventate, copiate de obicei neschimbate de model


def with_surrogates(s):
    ids = sorted(set(int(x) for x in re.findall(r'\{(\d+)\}', s)))
    if not ids or ids[-1] >= len(SURR): return None
    return PH.sub(lambda m: SURR[int(m.group(1))], s)


def from_surrogates(s, t):
    """pune {n} la loc; None dacă vreun nume inventat lipsește, e repetat sau a fost transcris"""
    for i in sorted(set(int(x) for x in re.findall(r'\{(\d+)\}', s))):
        if t.count(SURR[i]) != s.count('{%d}' % i): return None
        t = t.replace(SURR[i], '{%d}' % i)
    return None if any(n in t for n in SURR) else t


def rescue(tr, sp, code, cand, src, done, fail):
    """a treia încercare, pentru unitățile cu {n}: marcajele devin nume proprii inventate; reușitele intră în done și ies din fail"""
    work = [(u, z) for u in cand for z in [with_surrogates(u['s'])] if z]
    got = 0
    for i in range(0, len(work), 64):
        part = work[i:i + 64]
        toks = [[NL.get(src[u['k']], 'eng_Latn')] + sp.encode(z, out_type=str) + ['</s>'] for u, z in part]
        res = tr.translate_batch(toks, target_prefix=[[NL[code]]] * len(toks), beam_size=5, max_decoding_length=256,
                                 repetition_penalty=1.2, max_batch_size=1024, batch_type='tokens')
        for (u, z), r in zip(part, res):
            t = from_surrogates(u['s'], sp.decode(r.hypotheses[0][1:]))
            t = ok(code, u['s'], t) if t is not None else None
            if t: done[u['k']] = t; fail.discard(u['k']); got += 1
    return got


def main():
    ap = argparse.ArgumentParser()
    ap.add_argument('--model', required=True); ap.add_argument('--langs', required=True)
    ap.add_argument('--limit', type=int, default=0); ap.add_argument('--beam', type=int, default=3)
    ap.add_argument('--chunk', type=int, default=160); ap.add_argument('--out', default=os.path.join(W, 'social'))
    ap.add_argument('--rescue', action='store_true', help='doar a treia încercare (nume inventate în loc de {n}) pentru unitățile deja eșuate')
    a = ap.parse_args()
    os.makedirs(a.out, exist_ok=True)
    units = json.load(open(os.path.join(W, 'social-units.json'), encoding='utf-8'))['units']
    if a.limit: units = units[:a.limit]
    src = detect_sources(units)
    sp = spm.SentencePieceProcessor(); sp.load(os.path.join(a.model, 'sentencepiece.bpe.model'))
    tr = ctranslate2.Translator(a.model, device='cpu', compute_type='int8', intra_threads=2, inter_threads=1)
    for code in a.langs.split(','):
        if code not in NL: print('limbă fără model:', code); continue
        fp = os.path.join(a.out, code + '.json'); ff = os.path.join(a.out, code + '.fail.json')
        done = json.load(open(fp, encoding='utf-8')) if os.path.exists(fp) else {}
        fail = set(json.load(open(ff, encoding='utf-8'))) if os.path.exists(ff) else set()
        if a.rescue:
            cand = [u for u in units if u['k'] in fail and src[u['k']] != code]; t0 = time.time()
            got = rescue(tr, sp, code, cand, src, done, fail)
            json.dump(done, open(fp + '.tmp', 'w', encoding='utf-8'), ensure_ascii=False); os.replace(fp + '.tmp', fp)
            json.dump(sorted(fail), open(ff, 'w', encoding='utf-8'))
            print(f'[{code}] recuperate {got} din {len(cand)} unități eșuate ({time.time() - t0:.0f}s); rămase eșuate: {len(fail)}', flush=True); continue
        todo = [u for u in units if u['k'] not in done and u['k'] not in fail and src[u['k']] != code]
        t0 = time.time(); ntok = 0; nfail = 0
        # lungime în subcuvinte, pentru loturi eficiente
        enc = {u['k']: sp.encode(u['s'], out_type=str) for u in todo}
        todo.sort(key=lambda u: len(enc[u['k']]))
        print(f'[{code}] de tradus: {len(todo)} (gata: {len(done)}, eșuate: {len(fail)})', flush=True)
        for i in range(0, len(todo), a.chunk):
            part = todo[i:i + a.chunk]
            toks = [[NL.get(src[u['k']], 'eng_Latn')] + enc[u['k']] + ['</s>'] for u in part]
            res = tr.translate_batch(toks, target_prefix=[[NL[code]]] * len(toks), beam_size=a.beam, max_decoding_length=256,
                                     repetition_penalty=1.1, max_batch_size=2048, batch_type='tokens')
            retry = []
            for u, r in zip(part, res):
                h = r.hypotheses[0]; ntok += len(h)
                t = ok(code, u['s'], sp.decode(h[1:]))
                if t is None: retry.append(u)
                else: done[u['k']] = t
            if retry:  # a doua încercare: fascicul mai larg + penalizare mai mare pentru repetiții
                toks = [[NL.get(src[u['k']], 'eng_Latn')] + enc[u['k']] + ['</s>'] for u in retry]
                res = tr.translate_batch(toks, target_prefix=[[NL[code]]] * len(toks), beam_size=5, max_decoding_length=256,
                                         repetition_penalty=1.3, no_repeat_ngram_size=4, max_batch_size=1024, batch_type='tokens')
                bad = []
                for u, r in zip(retry, res):
                    t = ok(code, u['s'], sp.decode(r.hypotheses[0][1:]))
                    if t is None: bad.append(u)
                    else: done[u['k']] = t
                if bad:  # a treia încercare, doar pentru unitățile cu {n}
                    left = set(u['k'] for u in bad); rescue(tr, sp, code, bad, src, done, left)
                    fail |= left; nfail += len(left)
            json.dump(done, open(fp + '.tmp', 'w', encoding='utf-8'), ensure_ascii=False); os.replace(fp + '.tmp', fp)
            json.dump(sorted(fail), open(ff, 'w', encoding='utf-8'))
            el = time.time() - t0
            print(f'[{code}] {min(i + a.chunk, len(todo))}/{len(todo)}  {ntok / max(el, 1e-9):.0f} tok/s  {el:.0f}s  eșuate: {nfail}', flush=True)
        print(f'[{code}] gata: {len(done)} traduse, {len(fail)} omise, {time.time() - t0:.0f}s', flush=True)


if __name__ == '__main__':
    main()
