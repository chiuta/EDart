#!/usr/bin/env node
/* Compilează i18n/work/<cod>.tsv în i18n/<cod>.js, cu validare.
   Format TSV: „N<TAB>traducere” (N = numărul liniei din i18n/work/src.tsv); „=” = rămâne textul sursă (nume proprii).
   Liniile invalide (etichete/{n} diferite, scriere greșită, rămășițe românești, raport de lungime absurd) sunt DROPATE și raportate:
   în site cade pe textul românesc, nu pe un text stricat.
   Folosire:  node tools/i18n-build.mjs [cod …]      (fără argumente: toate limbile cu fișier .tsv)
              node tools/i18n-build.mjs --ready      (actualizează și lista READY din js/i18n.js, prag de acoperire din INTERFATA_MIN)  */
import fs from 'node:fs'; import path from 'node:path'; import { createRequire } from 'node:module'; import { fileURLToPath } from 'node:url';
const require = createRequire(import.meta.url);
const I = require('../js/i18n.js');
const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const W = path.join(root, 'i18n', 'work');
const src = JSON.parse(fs.readFileSync(path.join(W, 'src.json'), 'utf8'));
const srcTsv = fs.readFileSync(path.join(W, 'src.tsv'), 'utf8').split('\n').filter(Boolean).map(l => l.slice(l.indexOf('\t') + 1));
const args = process.argv.slice(2), wantReady = args.includes('--ready'), only = args.filter(a => !a.startsWith('--'));
const MIN = +(process.env.INTERFATA_MIN || 0.97);

const SCRIPT = { uk: 'Cyrillic', ru: 'Cyrillic', sr: 'Cyrillic', bg: 'Cyrillic', mk: 'Cyrillic', rue: 'Cyrillic', el: 'Greek', hy: 'Armenian', yi: 'Hebrew',
  ja: '[\\p{Script=Han}\\p{Script=Hiragana}\\p{Script=Katakana}\\u30FC]', ko: '[\\p{Script=Hangul}\\p{Script=Han}]', zh: '[\\p{Script=Han}]' };
const CJK = new Set(['ja', 'ko', 'zh']); /* scriere compactă: raportul de lungime față de română e mult mai mic */
const STRIPR = /strict-origin-when-cross-origin|rel=noopener|base-uri|form-action|nocookie|aboutcookies\.org|facebook\.com|twitter\.com|[\w.+-]+@[\w-]+(?:\.[\w-]+)+|https?:\/\/\S+|artED|Eugen\p{L}* Demeterc\p{L}*|Facebook|Instagram|YouTube|WhatsApp|Telegram|Pinterest|LinkedIn|Threads|Bluesky|Mastodon|Messenger|edart\.ro|fediverse\.ro|Lighthouse|Apache|Verdana|SpaceFest|National Geographic|Reddit|Photoshop|WebP|HTTPS?|CSP|LCP|FCP|CLS|TTFB|KiB|MB|ms|cm|mm|px|RON|XL|AI|IA|UNATC|Timișoa\p{L}*|Capidav\p{L}*|Atlantykron|Focșan\p{L}*|fenWOMENall|transFIGURES|Collage Festival|Revista Cultura|Formula AS|Profit Point|Donos\p{L}*|Dumb\p{L}*r\p{L}*|V\p{L}*c\p{L}*rescu|Tamcocsonhanoitour|Phototraveler|Veni,Vivi, Amo|Be Free, Be Zen|Tango Photography|That Traveling Heart|DreamCome2Life|Munay Life|Tra Son|Andrei Iliescu|Carmen Roxana Canceu|Izabella Miklós|Lucian Botez|Ana Dumb\p{L}*r\p{L}*|Elena Scutaru|Charged Coupled Devices|Complementary Metal-Oxide Semiconductor|[A-Za-z0-9.\-/_]+\.(?:ro|org|com|txt)\b/gu;
const SYM = ['•', '✓', 'ℹ', '🔊', '🔇', '⏹', '▶', '🗣', '🛒', '✕', '▦', '⛶', '←', '→', '↗', '·'];
const tagsOf = s => (s.match(/<\/?\d+\/?>/g) || []).slice().sort().join();
const phOf = s => (s.match(/\{\d+\}/g) || []).slice().sort().join();

function check(code, i, s, t) {
  const L = I.BY[code];
  if (tagsOf(s) !== tagsOf(t)) return 'etichete <n> diferite';
  if (phOf(s) !== phOf(t)) return 'marcaje {n} diferite';
  if (/[\t\n]/.test(t)) return 'tab/linie nouă în traducere';
  const bare = t.replace(/<\/?\d+\/?>|\{\d+\}/g, ' ');
  if (/[<>]/.test(bare)) return 'conține < sau >';
  const lt = bare.replace(STRIPR, ' ');
  const letters = (lt.match(/\p{L}/gu) || []).length;
  if (SCRIPT[code]) {
    const re = new RegExp(SCRIPT[code].startsWith('[') ? SCRIPT[code] : '\\p{Script=' + SCRIPT[code] + '}', 'gu'), n = (lt.match(re) || []).length;
    if (letters >= 4 && n === 0) return 'scriere greșită (nu e ' + SCRIPT[code] + ')';
    if (letters >= 30 && n / letters < (CJK.has(code) ? 0.2 : 0.6)) return 'scriere amestecată (' + Math.round(100 * n / letters) + '% ' + SCRIPT[code] + ')';
  } else if (/[\p{Script=Cyrillic}\p{Script=Greek}\p{Script=Armenian}\p{Script=Hebrew}\p{Script=Arabic}]/u.test(lt)) return 'scriere străină într-o limbă latină';
  if (code !== 'ro' && /[ăĂțȚșȘ]/.test(lt) && !['la'].includes(code)) return 'rămășițe românești (ă/ț/ș)';
  const sl = s.replace(/<\/?\d+\/?>|\{\d+\}/g, '').replace(STRIPR, '').length;
  if (sl >= 14) { const r = t.length / s.length; if (r < (CJK.has(code) ? 0.05 : 0.22) || r > 5.5) return 'raport de lungime ' + r.toFixed(2) + ' (posibilă nealiniere)'; }
  const st = s.trim(), tt = t.trim();
  for (const y of SYM) { if (st.startsWith(y) !== tt.startsWith(y)) return 'simbol de început „' + y + '” nepăstrat'; if (st.endsWith(y) !== tt.endsWith(y)) return 'simbol de sfârșit „' + y + '” nepăstrat'; }
  return null;
}

/* linii care rămân identice în orice limbă (titluri englezești de lucrări, nume proprii): pot lipsi din fișiere */
const UNIVERSAL_SAME = new Set([...Array.from({ length: 18 }, (_, i) => 63 + i), 108, 109, 110, 111, 113, 119, 164, 165, 180, 432, 433, 434]);
const chunkOf = f => /^([a-z]{2,3})(?:\.[a-z0-9]+)?\.tsv$/.exec(f);
const files = [...new Set(fs.readdirSync(W).filter(f => chunkOf(f) && f !== 'src.tsv').map(f => chunkOf(f)[1]))].filter(c => !only.length || only.includes(c));
const report = {}; let anyDrop = 0;
for (const code of files) {
  if (!I.BY[code]) { console.error('limbă necunoscută:', code); continue; }
  const lines = fs.readdirSync(W).filter(f => { const m = chunkOf(f); return m && m[1] === code; }).sort().flatMap(f => fs.readFileSync(path.join(W, f), 'utf8').split('\n')).filter(l => l.trim());
  const dict = {}, seen = new Set(), st = { n: 0, same: 0, drop: 0, dup: 0, bad: [] };
  for (const l of lines) {
    const j = l.indexOf('\t'); const N = +l.slice(0, j), t = j < 0 ? '' : l.slice(j + 1);
    if (!(N >= 1 && N <= src.length) || j < 0) { st.bad.push(`${l.slice(0, 30)} → linie fără număr valid`); st.drop++; continue; }
    if (seen.has(N)) { st.dup++; } seen.add(N);
    const e = src[N - 1], s = e.k;
    if (t === '=' || t === s) { st.same++; delete dict[e.id]; continue; }
    const why = check(code, N, s, t);
    if (why) { st.drop++; st.bad.push(`${N}: ${why} — «${t.slice(0, 70)}» ⟵ «${s.slice(0, 50)}»`); continue; }
    dict[e.id] = t; st.n++;
  }
  /* acoperire pe grupe: tradus sau „=” explicit */
  const sameSet = new Set(); for (const l of lines) { const j = l.indexOf('\t'); const N = +l.slice(0, j), t = l.slice(j + 1); if (N >= 1 && N <= src.length && (t === '=' || t === src[N - 1].k)) sameSet.add(N); }
  UNIVERSAL_SAME.forEach(N => { if (!lines.some(l => l.startsWith(N + '\t')) ) sameSet.add(N); });
  const cov = {}; src.forEach((e, idx) => { const g = cov[e.G] = cov[e.G] || { total: 0, done: 0, miss: [] }; g.total++; if (dict[e.id] != null || sameSet.has(idx + 1)) g.done++; else g.miss.push(idx + 1); });
  st.cov = Object.fromEntries(Object.entries(cov).map(([g, v]) => [g, { total: v.total, done: v.done, miss: v.miss.length }]));
  const out = '/* artED — traduceri ' + code + ' (' + I.BY[code].n + '), generat de tools/i18n-build.mjs din i18n/work/' + code + '.tsv — nu edita aici. */\n(window.EDART_I18N=window.EDART_I18N||{})[' + JSON.stringify(code) + ']=' + JSON.stringify(dict) + ';\n';
  fs.writeFileSync(path.join(root, 'i18n', code + '.js'), out);
  report[code] = st; anyDrop += st.drop;
  const nonArt = ['interfata', 'catalog', 'pagini', 'legal'].reduce((a, g) => ({ total: a.total + (cov[g]?.total || 0), done: a.done + (cov[g]?.done || 0) }), { total: 0, done: 0 });
  st.nonArt = nonArt;
  console.log(`${code}: ${st.n} traduse, ${st.same} „=”, ${st.drop} dropate${st.dup ? ', ' + st.dup + ' duplicate' : ''}; neartic. ${nonArt.done}/${nonArt.total} (${Math.round(100 * nonArt.done / nonArt.total)}%); articole ${cov.articol ? cov.articol.done + '/' + cov.articol.total : '-'}; ${(out.length / 1024).toFixed(1)} KiB`);
  st.bad.slice(0, 25).forEach(b => console.log('   ✗ ' + b));
  if (st.bad.length > 25) console.log('   … încă ' + (st.bad.length - 25));
  const miss = ['interfata', 'catalog', 'pagini', 'legal'].flatMap(g => cov[g]?.miss || []);
  if (miss.length) console.log('   lipsesc (neartic.): ' + miss.slice(0, 40).join(',') + (miss.length > 40 ? ' … (' + miss.length + ')' : ''));
}
fs.writeFileSync(path.join(W, 'status.json'), JSON.stringify(Object.assign(fs.existsSync(path.join(W, 'status.json')) ? JSON.parse(fs.readFileSync(path.join(W, 'status.json'), 'utf8')) : {}, report), null, 1));

if (wantReady) {
  const st = JSON.parse(fs.readFileSync(path.join(W, 'status.json'), 'utf8'));
  const ok = I.LANGS.map(l => l.c).filter(c => c === 'ro' || (st[c] && fs.existsSync(path.join(root, 'i18n', c + '.js')) && st[c].nonArt.done / st[c].nonArt.total >= MIN));
  const f = path.join(root, 'js', 'i18n.js'); let j = fs.readFileSync(f, 'utf8');
  j = j.replace(/var READY = \[[^\]]*\];/, 'var READY = [' + ok.map(c => "'" + c + "'").join(', ') + '];');
  const ar = ok.filter(c => c === 'ro' || (st[c] && st[c].cov && st[c].cov.articol && st[c].cov.articol.done / st[c].cov.articol.total >= MIN));
  j = j.replace(/var ARTL = \[[^\]]*\];/, 'var ARTL = [' + ar.map(c => "'" + c + "'").join(', ') + '];');
  /* ARTM: limbile ale căror articole au fost traduse automat (tools/art-mt.py lasă i18n/work/art/<cod>.json) — site-ul afișează o notă vizibilă */
  const am = ar.filter(c => c !== 'ro' && fs.existsSync(path.join(W, 'art', c + '.json')));
  j = j.replace(/var ARTM = \[[^\]]*\];/, 'var ARTM = [' + am.map(c => "'" + c + "'").join(', ') + '];');
  /* SOCL: limbile în care postările sociale au dicționar tradus automat (tools/social-build.mjs scrie i18n/social/<cod>.json) */
  const sl = ok.filter(c => fs.existsSync(path.join(root, 'i18n', 'social', c + '.json')));
  j = j.replace(/var SOCL = \[[^\]]*\];/, 'var SOCL = [' + sl.map(c => "'" + c + "'").join(', ') + '];');
  /* SUG: traducerea unității „Vezi site-ul în limba ta” în fiecare limbă gata (banda de sugestie e scrisă în limba țintă) */
  const SUGSRC = 'Vezi site-ul în limba ta', sug = { ro: SUGSRC };
  for (const c of ok) if (c !== 'ro') { const t = fs.readFileSync(path.join(root, 'i18n', c + '.js'), 'utf8'), m = /=(\{[\s\S]*\});\s*$/.exec(t); const v = m && JSON.parse(m[1])[I.hk(SUGSRC)]; if (v) sug[c] = v; else console.log('   ! lipsește SUG pentru ' + c); }
  j = j.replace(/var SUG = \{.*\};\n/, () => 'var SUG = ' + JSON.stringify(sug) + ';\n');
  fs.writeFileSync(f, j); console.log('READY =', ok.join(',')); console.log('ARTL  =', ar.join(',')); console.log('ARTM  =', am.join(',')); console.log('SOCL  =', sl.join(',')); console.log('SUG   =', Object.keys(sug).length, 'limbi');
}
process.exit(0);
