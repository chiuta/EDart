// Funcții comune pentru uneltele i18n din tools/ (i18n-new-units, i18n-check, i18n-rekey, i18n-collect-code, i18n-append, i18n-build):
// căi, încărcarea izolată a js/i18n.js, citirea inventarului / dicționarelor / TSV-urilor, clasificarea unităților în grupe,
// extragerea literalelor T()/TX() din cod (AST) și regulile de comparare a traducerilor cu sursa.
// Nu are efecte la import (nu citește și nu scrie nimic până nu e apelată o funcție). Toate căile sunt față de rădăcina depozitului
// (calculată din locul acestui fișier), deci uneltele merg din orice director curent — și dintr-o copie a depozitului.
import fs from 'node:fs'; import os from 'node:os'; import path from 'node:path'; import vm from 'node:vm'; import crypto from 'node:crypto'; import { execFileSync } from 'node:child_process';
import { createRequire } from 'node:module'; import { fileURLToPath } from 'node:url';

export const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
export const W = path.join(ROOT, 'i18n', 'work');
export const rel = p => { const r = path.relative(ROOT, p); return r.startsWith('..') ? p : r.split(path.sep).join('/'); };

/* linii din inventar care rămân identice în orice limbă (titluri englezești de lucrări, nume proprii): pot lipsi din fișierele TSV.
   Singura definiție: o folosesc și tools/i18n-build.mjs, și tools/i18n-check.mjs. Numerotarea inventarului nu se schimbă niciodată. */
export const UNIVERSAL_SAME = new Set([...Array.from({ length: 18 }, (_, i) => 63 + i), 108, 109, 110, 111, 113, 119, 164, 165, 180, 432, 433, 434]);

/* js/i18n.js într-un context izolat (nu atinge globalThis și nu depinde de cache-ul require):
   rec=true → modul de înregistrare a unităților (ca __I18N_REC în colectoare): I.state.rec acumulează cheile întâlnite. */
export function loadI18n({ rec = false } = {}) {
  const sb = { console }; sb.self = sb; if (rec) sb.__I18N_REC = true;
  vm.runInNewContext(fs.readFileSync(path.join(ROOT, 'js', 'i18n.js'), 'utf8'), sb, { filename: 'js/i18n.js' });
  return sb.I18N;
}

/* ---------- inventar (i18n/work/src.json + src.tsv) ---------- */
export function readSrc() {
  const src = JSON.parse(fs.readFileSync(path.join(W, 'src.json'), 'utf8'));
  const tsv = fs.readFileSync(path.join(W, 'src.tsv'), 'utf8').split('\n').filter(Boolean).map(l => l.slice(l.indexOf('\t') + 1));
  return { src, tsv };
}
/* scrie inventarul în exact formatul folosit de i18n-append.mjs / i18n-merge.mjs (json compact, tsv cu „N<TAB>text”) */
export function writeSrc(src) {
  /* întâi fișiere temporare, apoi redenumire: o întrerupere la mijloc nu lasă src.json și src.tsv nepotrivite */
  const out = [['src.json', JSON.stringify(src)], ['src.tsv', src.map((u, i) => (i + 1) + '\t' + u.k.replace(/\t/g, ' ')).join('\n') + '\n']];
  for (const [f, txt] of out) fs.writeFileSync(path.join(W, f + '.tmp'), txt);
  for (const [f] of out) fs.renameSync(path.join(W, f + '.tmp'), path.join(W, f));
}

/* cheia unei intrări din append.json: „k” (cheie normalizată, cu {n} / <n>) are prioritate; altfel „t” se normalizează ca text afișat
   (numerele devin {n}). „t” cu marcaje {n}/<n> fără „k” este o greșeală (normText le-ar dubla: {{0}}), deci se refuză. */
export function keyOfEntry(I, a) {
  if (a.k != null) return String(a.k).replace(/[ \t\r\n\f]+/g, ' ');
  if (/\{\d+\}|<\/?\d+\/?>/.test(a.t)) throw new Error('„t” conține marcaje {n} sau etichete <n>; scrie numerele ca cifre în „t” sau dă cheia normalizată în „k”: ' + String(a.t).slice(0, 60));
  return I.normText(a.t).key;
}
/* text de pus în „t” (convenția din append.json: numerele apar ca cifre) pentru o cheie dată; dacă nu se poate reconstitui
   (etichete <n>, marcaje în altă ordine, cifre lipite de litere) întoarce și „k”, cheia exactă. */
export function entryForKey(I, k) {
  if (I.normText(k).key === k) return { t: k };
  let i = 0; const t = k.replace(/\{(\d+)\}/g, () => String(++i));
  if (!/<\/?\d+\/?>/.test(k) && I.normText(t).key === k) return { t };
  return { t: k, k };
}

/* ---------- dicționare și traduceri (i18n/<cod>.js, i18n/work/<cod>*.tsv) ---------- */
export function readDict(code) {
  const f = path.join(ROOT, 'i18n', code + '.js'); if (!fs.existsSync(f)) return null;
  const m = /=(\{[\s\S]*\});\s*$/.exec(fs.readFileSync(f, 'utf8')); return m ? JSON.parse(m[1]) : null;
}
export const chunkOf = f => /^([a-z]{2,3})(?:\.[a-z0-9]+)?\.tsv$/.exec(f);
/* fișierele TSV ale unei limbi, în ordinea în care le citește i18n-build.mjs (cele de la sfârșitul listei le suprascriu pe cele dinainte) */
export function tsvFiles(code) { return fs.readdirSync(W).filter(f => { const m = chunkOf(f); return m && m[1] === code && f !== 'src.tsv'; }).sort(); }
export function tsvLines(code) { return tsvFiles(code).flatMap(f => fs.readFileSync(path.join(W, f), 'utf8').split('\n').filter(l => l.trim())); }
/* numerele liniilor pe care traducerea este „=” sau identică cu sursa (la fel ca în i18n-build.mjs), plus cele din UNIVERSAL_SAME fără linie */
export function sameLines(code, src) {
  const same = new Set(), has = new Set();
  for (const l of tsvLines(code)) {
    const j = l.indexOf('\t'), N = +l.slice(0, j), t = l.slice(j + 1);
    if (j < 0 || !(N >= 1 && N <= src.length)) continue; has.add(N);
    if (t === '=' || t === src[N - 1].k) same.add(N);
  }
  UNIVERSAL_SAME.forEach(N => { if (!has.has(N)) same.add(N); });
  return same;
}

/* ---------- reguli de comparare sursă ↔ traducere (marcaje, etichete, numere, adrese) ---------- */
export const CJK = new Set(['ja', 'ko', 'zh']); /* scriu cifre acolo unde româna scrie cuvinte („două” → 2) */
export const tagsOf = s => (s.match(/<\/?\d+\/?>/g) || []).slice().sort().join();
export const phOf = s => (s.match(/\{\d+\}/g) || []).slice().sort().join();
/* numerele rămase în text (cele din text sunt deja {n}; rămân cifrele lipite de litere: „A3”, „3D”…), fără separatori de mii/zecimale */
export const numsOf = s => (s.normalize('NFKC').replace(/\{\d+\}|<\/?\d+\/?>/g, ' ').match(/\d+(?:[.,]\d+)*/g) || []).map(x => x.replace(/[.,]/g, '')).sort();
export const urlsOf = s => (s.match(/https?:\/\/[^\s"<>)]+|[\w.+-]+@[\w-]+(?:\.[\w-]+)+/g) || []).map(x => x.replace(/[.,;:]+$/, '')).sort();
/* a \ b ca multiseturi (ambele sortate) */
export function minusMulti(a, b) { const m = new Map(); for (const x of b) m.set(x, (m.get(x) || 0) + 1); const out = []; for (const x of a) { const n = m.get(x) || 0; if (n) m.set(x, n - 1); else out.push(x); } return out; }

/* ---------- clasificare în grupe (aceeași logică ca în tools/i18n-merge.mjs) ---------- */
/* g = ruta/pagina unde a fost întâlnită unitatea („#/despre”, „static:articol/x/”, „code”); G = grupa largă: interfata|catalog|pagini|legal|articol.
   Articolele se recunosc după conținutul din js/articles.js (un text de articol care nu e titlu/rezumat/dată). */
export function makeClassifier(I) {
  const cx = { window: {} }; cx.window.window = cx.window; vm.createContext(cx);
  for (const f of ['js/data.js', 'js/articles.js']) vm.runInContext(fs.readFileSync(path.join(ROOT, f), 'utf8'), cx, { filename: f });
  const ART = new Set(), LIST = new Set(), nk = t => I.normText(String(t)).key;
  const walkS = (o, f, k) => { if (typeof o === 'string') f(o, k); else if (Array.isArray(o)) o.forEach(x => walkS(x, f, k)); else if (o && typeof o === 'object') for (const kk in o) walkS(o[kk], f, kk); };
  const parts = t => String(t).split(/ · | — | \/ /);
  for (const p of (cx.window.EDART && cx.window.EDART.posts) || []) {
    walkS(p, (s, k) => { if (!/^(id|img|orig|title|excerpt|date|u|src|url|href)$/.test(k || '') && /\p{L}{3}/u.test(s) && !/^(media\/|https?:)/.test(s)) { ART.add(nk(s)); if (s.length <= 110) parts(s).forEach(x => ART.add(nk(x.trim()))); } });
    [p.title, p.excerpt, p.date].forEach(t => t && LIST.add(nk(t)));
    const addA = t => { ART.add(nk(t)); if (String(t).length <= 110) parts(t).forEach(x => ART.add(nk(x.trim()))); String(t).split(/\n+/).forEach(x => x.trim() && ART.add(nk(x.trim()))); };
    (p.body || []).forEach(addA);
    (p.full || []).forEach(b => { if (b.h) addA(b.h); if (b.t) { addA(b.t); if (b.li) addA('• ' + b.t); } });
  }
  return (g, k) => {
    g = g || '?';
    if (/^#\/blog\/./.test(g) || /^static:articol\//.test(g)) return (ART.has(k) && !LIST.has(k)) ? 'articol' : 'interfata';
    if (/legal/.test(g)) return 'legal';
    if (/^#\/portofoliu\/./.test(g) || /^static:(portofoliu|lucrare)/.test(g)) return 'catalog';
    if (/despre|cursuri|contact/.test(g)) return 'pagini';
    return 'interfata';
  };
}

/* ---------- „textul mai există în sursă?” (heuristică pentru unități orfane) ---------- */
/* Textul tuturor surselor care pot produce texte traductibile (fără js/social.js: conține postările, nu interfața), cu escape-urile JS și
   entitățile HTML decodate și spațiile colapsate, ca să poată fi căutate fragmentele cheilor din inventar. */
export function sourceHaystack(I) {
  const files = ['index.html', 'tools/prerender.mjs', ...fs.readdirSync(path.join(ROOT, 'js')).filter(f => f.endsWith('.js') && f !== 'social.js').map(f => 'js/' + f)];
  let all = files.filter(f => fs.existsSync(path.join(ROOT, f))).map(f => fs.readFileSync(path.join(ROOT, f), 'utf8')).join('\n');
  all = all.replace(/(["'`])\s*\+\s*\1/g, '')                                 /* 'a' + 'b' → 'ab' */
    .replace(/\\u([0-9a-fA-F]{4})/g, (m, h) => String.fromCharCode(parseInt(h, 16)))
    .replace(/\\(['"`\\])/g, '$1').replace(/\\[nrt]/g, ' ');
  return I.dec(all).replace(/[ \t\r\n\f]+/g, ' ');
}
/* Un fragment al cheii (text între marcaje {n} / etichete <n>) „există în sursă” dacă apare ÎNTREG, nu doar ca început sau sfârșit al unui text mai lung:
   la stânga trebuie să fie o ghilimea/un apostrof/„>”/„}”/o cifră (locul unui {n}) sau un separator ` · ` ` — ` ` / `, la dreapta o ghilimea, „<”, „$”, o cifră sau un separator.
   Așa „Niciun rezultat.” nu mai e considerat prezent dacă în cod a rămas „Niciun rezultat găsit.”. Se încearcă și varianta fără simbolurile/semnele
   puse de cod la randare („✓ ”, „• ”, „ℹ ”, „:” de la sfârșit). */
const LEAD = /^(?:[^\p{L}\p{N}]|ℹ)+/u, TRAIL = /(?:[^\p{L}\p{N}]|ℹ)+$/u;
function boundedIn(hay, f) {
  for (let i = hay.indexOf(f); i >= 0; i = hay.indexOf(f, i + 1)) {
    const before = hay.slice(Math.max(0, i - 4), i), after = hay.slice(i + f.length, i + f.length + 4);
    if ((i === 0 || /['"`>}·—\/\d]\s*$/.test(before)) && (!after.length || /^\s*(?:['"`<$·—\/\d]|$)/.test(after))) return true;
  }
  return false;
}
function inSource(hay, f) {
  for (const a of new Set([f, f.replace(LEAD, ''), f.replace(TRAIL, ''), f.replace(LEAD, '').replace(TRAIL, '')]))
    if (a && /\p{L}/u.test(a) && boundedIn(hay, a)) return true;
  return false;
}
/* true dacă măcar un fragment cu litere al cheii nu se mai găsește în sursă — adică textul a fost schimbat sau șters */
export function goneFromSource(hay, k) {
  const frags = k.split(/<\/?\d+\/?>|\{\d+\}/).map(x => x.trim()).filter(x => /\p{L}/u.test(x));
  return frags.length > 0 && !frags.every(f => inSource(hay, f));
}
/* grupele (g) care țin de secțiunile dezactivate cu EDART_OFF din js/data.js (în aplicație lipsesc, dar datele rămân): unitățile lor nu sunt orfane.
   Datele se încarcă cu filtrul neutralizat, ca să se poată afla categoria fiecărei lucrări (slug-ul paginii statice se termină cu id-ul ei). */
export function makeOffMatcher() {
  const txt = fs.readFileSync(path.join(ROOT, 'js', 'data.js'), 'utf8'), m = /OFF\s*=\s*(\[[^\]]*\])/.exec(txt);
  if (!m) return () => false;
  let off; try { off = JSON.parse(m[1].replace(/'/g, '"')); } catch (e) { return () => false; }
  const cx = { window: {} }; cx.window.window = cx.window; vm.createContext(cx);
  vm.runInContext(txt.replace(m[0], 'OFF = []'), cx, { filename: 'js/data.js' });
  const catOf = new Map(((cx.window.EDART && cx.window.EDART.items) || []).map(i => [String(i.id), i.cat]));
  return g => {
    let x;
    if ((x = /^#\/portofoliu\/([^/]+)/.exec(g)) || (x = /^static:portofoliu\/([^/]+)\//.exec(g))) return off.includes(x[1]);
    if ((x = /^static:lucrare\/.*-(i\d+)\/$/.exec(g))) return off.includes(catOf.get(x[1]));
    return false;
  };
}
/* asemănare 0..1 între două texte (coeficient Dice pe bigrame de caractere): prinde corecturile de scriere (virgulă, diacritică, o literă) */
export function similarity(a, b) {
  if (a === b) return 1; if (a.length < 2 || b.length < 2) return 0;
  const bg = s => { const m = new Map(); for (let i = 0; i < s.length - 1; i++) { const g = s.slice(i, i + 2); m.set(g, (m.get(g) || 0) + 1); } return m; };
  const A = bg(a), B = bg(b); let inter = 0; for (const [g, n] of A) inter += Math.min(n, B.get(g) || 0);
  return 2 * inter / (a.length + b.length - 2);
}
export const shq = s => "'" + String(s).replace(/'/g, "'\\''") + "'";
export const sh = (s, n = 110) => '«' + (s.length > n ? s.slice(0, n - 1) + '…' : s) + '»';

/* ---------- literale T()/TX() din cod (AST, fără browser) ---------- */
/* acorn din node_modules al depozitului (npm i --no-save acorn acorn-walk), cu rezervă pe /tmp/ax (mediul de dezvoltare); mesaj clar dacă lipsește */
export function loadAcorn() {
  const err = [];
  for (const base of [import.meta.url, '/tmp/ax/package.json']) {
    try { return createRequire(base)('acorn'); } catch (e) { err.push(String(e.message).split('\n')[0]); }
  }
  const e = new Error('acorn nu este instalat (căutat în node_modules al depozitului și în /tmp/ax). Instalează-l în rădăcina depozitului: npm i --no-save acorn acorn-walk');
  e.code = 'NO_ACORN'; e.details = err; throw e;
}
const walkAst = (n, f) => { if (!n || typeof n.type !== 'string') return; f(n); for (const k in n) { const v = n[k]; if (Array.isArray(v)) { for (const c of v) if (c && typeof c.type === 'string') walkAst(c, f); } else if (v && typeof v.type === 'string') walkAst(v, f); } };
/* șirurile constante pe care le poate lua o expresie: literal, șablon fără ${}, concatenări de constante, ramurile unui ?:, || / && / ??;
   dyn=true dacă o parte nu e constantă (apelul are și un text dinamic, care nu se poate verifica static) */
function constStrings(n) {
  if (n.type === 'Literal') return typeof n.value === 'string' ? { s: [n.value], dyn: false } : { s: [], dyn: true };
  if (n.type === 'TemplateLiteral') return n.expressions.length ? { s: [], dyn: true } : { s: [n.quasis[0].value.cooked], dyn: false };
  if (n.type === 'ConditionalExpression') { const a = constStrings(n.consequent), b = constStrings(n.alternate); return { s: [...a.s, ...b.s], dyn: a.dyn || b.dyn }; }
  if (n.type === 'LogicalExpression') { const a = constStrings(n.left), b = constStrings(n.right); return { s: [...a.s, ...b.s], dyn: a.dyn || b.dyn }; }
  if (n.type === 'SequenceExpression') return constStrings(n.expressions[n.expressions.length - 1]);
  if (n.type === 'BinaryExpression' && n.operator === '+') {
    const a = constStrings(n.left), b = constStrings(n.right);
    if (a.dyn || b.dyn || !a.s.length || !b.s.length || a.s.length * b.s.length > 16) return { s: [], dyn: true };
    return { s: a.s.flatMap(x => b.s.map(y => x + y)), dyn: false };
  }
  return { s: [], dyn: true };
}
/* fișierele din js/ în care se apelează T()/TX() (se exclud i18n.js — definiția, social.js — date) */
export function codeFiles() {
  return fs.readdirSync(path.join(ROOT, 'js')).filter(f => f.endsWith('.js') && !['i18n.js', 'social.js'].includes(f)).map(f => 'js/' + f)
    .filter(f => /\bTX?\s*\(/.test(fs.readFileSync(path.join(ROOT, f), 'utf8')));
}
/* Funcții din js/app.js care trec un argument prin TX() înainte de a-l afișa: apelul lor primește deci tot text traductibil, ca un apel T().
   { nume: [pozițiile argumentelor traduse] } — toast(mesaj, text-buton), xlMake(după, indiciu, fel). Dacă adaugi o astfel de funcție, trece-o aici,
   altfel literalele de la apelurile ei nu sunt prinse nici de verificarea statică (au fost, pentru „Ești la zi.”, în română în toate limbile). */
export const T_WRAPPERS = { toast: [0, 1], xlMake: [1] };
/* apelurile T(...) / TX(...) / x.T(...) (și cele către T_WRAPPERS) din fișiere: [{ file, line, name, nargs, strings:[…], dyn }] */
export function scanCalls(acorn, files = codeFiles()) {
  const calls = [];
  for (const file of files) {
    const text = fs.readFileSync(path.join(ROOT, file), 'utf8'); let ast;
    try { ast = acorn.parse(text, { ecmaVersion: 'latest', sourceType: 'script', locations: true, allowHashBang: true }); }
    catch (e) { throw new Error('nu pot analiza ' + file + ': ' + e.message); }
    walkAst(ast, n => {
      if (n.type !== 'CallExpression' || !n.arguments.length) return;
      const c = n.callee, name = c.type === 'Identifier' ? c.name : (c.type === 'MemberExpression' && !c.computed && c.property.name) || '';
      const snippet = text.slice(n.start, Math.min(n.end, n.start + 90)).replace(/\s+/g, ' '), line = n.loc.start.line;
      if (Object.prototype.hasOwnProperty.call(T_WRAPPERS, name) && c.type === 'Identifier') {
        for (const i of T_WRAPPERS[name]) {
          const a = n.arguments[i]; if (!a) continue;
          const r = constStrings(a); if (!r.dyn && r.s.every(x => !x.trim())) continue;   /* '' / lipsă: nimic de tradus */
          calls.push({ file, line, name, nargs: 0, strings: r.s.filter(x => x.trim()), dyn: r.dyn, snippet });
        }
        return;
      }
      if (name !== 'TX' && name !== 'T') return;
      const r = constStrings(n.arguments[0]);
      calls.push({ file, line, name, nargs: n.arguments.length - 1, strings: r.s, dyn: r.dyn, snippet });
    });
  }
  return calls;
}
/* unitățile pe care le înregistrează literalele din cod, exact cum le-ar înregistra rularea (I.T în modul de înregistrare):
   { rec: {id: {k, n, f}}, grp: {id: 'code'}, sites: {id: ['js/app.js:123', …]}, calls, dyn: [apeluri cu text dinamic] } */
export function collectCode() {
  const acorn = loadAcorn(), I = loadI18n({ rec: true }), calls = scanCalls(acorn), sites = {}, rec = I.state.rec;
  for (const c of calls) for (const s of c.strings) {
    const before = {}; for (const id in rec) before[id] = rec[id].n;
    if (c.nargs) I.T(s, ...Array(c.nargs).fill(0)); else I.T(s);
    for (const id in rec) if (rec[id].n !== (before[id] || 0)) (sites[id] = sites[id] || []).push(c.file + ':' + c.line);
  }
  const grp = {}; for (const id in rec) grp[id] = 'code';
  return { rec: JSON.parse(JSON.stringify(rec)), grp, sites, calls, dyn: calls.filter(c => c.dyn) };
}

/* ---------- texte din date (js/data.js, js/articles.js), fără browser ---------- */
/* Câmpuri din date care nu se afișează ca atare: sunt compuse cu alt text la randare (cheia lor e a textului compus, prinsă de colectarea din aplicație)
   sau nu se afișează deloc. Dacă aplicația începe să le afișeze direct, scoate-le de aici. */
export const DATA_SKIP = [/^EDART\.site\.tagline$/, /\.note$/, /^EDART\.pastEvents/];
const DATA_SKIP_KEY = /^(id|img|cover|orig|u|src|url|href|cat|kind|slug|thumb)$/;
/* Unitățile pe care le-ar înregistra randarea fiecărui șir din window.EDART (datele rămân filtrate de EDART_OFF, ca în aplicație): același drum ca în
   aplicație (esc + I.H, deci și împărțirea după ` · ` / ` — ` / ` / `), dar fără browser. Prinde textele din date pe care paginile statice nu le arată
   (descrieri de categorii-pagină, mărturii, texte din prima pagină) → { rec, grp, sites, strings }. */
export function collectData() {
  const I = loadI18n({ rec: true }), cx = { window: {} }; cx.window.window = cx.window; vm.createContext(cx);
  for (const f of ['js/data.js', 'js/articles.js']) vm.runInContext(fs.readFileSync(path.join(ROOT, f), 'utf8'), cx, { filename: f });
  const D = cx.window.EDART || {}, rec = I.state.rec, grp = {}, sites = {}; let strings = 0;
  const esc = t => t.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');
  const route = (p, post) => /^EDART\.posts/.test(p) ? '#/blog/' + (post || '') : /^EDART\.about/.test(p) ? '#/despre' : /^EDART\.legal/.test(p) ? '#/legal' : /^EDART\.(courses|coursesPage)/.test(p) ? '#/cursuri' : /^EDART\.(categories|items|gallery)/.test(p) ? '#/portofoliu' : '#/';
  const walk = (o, p, k, post) => {
    if (typeof o === 'string') {
      if (DATA_SKIP_KEY.test(k) || /^(media\/|https?:|#\/|mailto:)/.test(o) || !/\p{L}{3}/u.test(o) || DATA_SKIP.some(r => r.test(p))) return;
      const before = {}; for (const id in rec) before[id] = rec[id].n; strings++;
      I.H('<p>' + esc(o) + '</p>');
      for (const id in rec) if (rec[id].n !== (before[id] || 0)) { if (!grp[id]) grp[id] = route(p, post); (sites[id] = sites[id] || []).push('date: ' + p); }
    } else if (Array.isArray(o)) o.forEach((x, i) => walk(x, p + '[' + i + ']', k, post));
    else if (o && typeof o === 'object') for (const kk in o) walk(o[kk], p + '.' + kk, kk, /^EDART\.posts\[\d+\]$/.test(p) ? o.id : post);
  };
  walk(D, 'EDART', '', '');
  return { rec: JSON.parse(JSON.stringify(rec)), grp, sites, strings };
}

/* ---------- texte din șabloanele HTML din cod (euristică, fără browser) ---------- */
/* Texte „întregi” din șirurile/șabloanele HTML ale codului: text aflat între două etichete de bloc din același literal (nu depinde de ce se lipește la rulare,
   deci cheia lui e sigură) sau valoarea unui atribut traductibil (aria-label, title, placeholder, alt) dintr-o etichetă completă. Nu se știe dacă codul
   respectiv se și execută (cod mort, stări rare), de aceea rezultatul se folosește doar ca avertisment → [{ k, id, file, line }]. */
export function collectTemplates() {
  const acorn = loadAcorn(), I = loadI18n(), Ir = loadI18n({ rec: true }), rec = Ir.state.rec, out = [];
  const TOK = new RegExp(I.TOK.source, 'g'), ATTR = /\s(?:aria-label|title|placeholder|alt|aria-description)\s*=\s*(?:"([^"]*)"|'([^']*)')/gi;
  const tagName = t => { const m = /^<\/?([A-Za-z][A-Za-z0-9:-]*)/.exec(t); return m ? m[1].toLowerCase() : null; };
  const take = (txt, file, line) => {
    const before = {}; for (const id in rec) before[id] = rec[id].n; Ir.T(I.dec(txt));
    for (const id in rec) if (rec[id].n !== (before[id] || 0) && I.worth(rec[id].k) && !out.some(o => o.id === id)) out.push({ k: rec[id].k, id, file, line });
  };
  for (const file of new Set(['js/app.js', ...codeFiles()])) {
    const ast = acorn.parse(fs.readFileSync(path.join(ROOT, file), 'utf8'), { ecmaVersion: 'latest', sourceType: 'script', locations: true, allowHashBang: true }), pieces = [];
    walkAst(ast, n => { if (n.type === 'Literal' && typeof n.value === 'string') pieces.push({ s: n.value, line: n.loc.start.line }); else if (n.type === 'TemplateLiteral') n.quasis.forEach(q => pieces.push({ s: q.value.cooked || '', line: q.loc.start.line })); });
    for (const p of pieces) {
      /* fragment-continuare: literalul care continuă un tag deschis în literalul anterior ('<div data-x="' + v + '" aria-label="Text">Text'); nu conține „<”, dar atributele și textul de după „>” sunt la fel de vizibile */
      if (!/<[A-Za-z/]/.test(p.s) && /^["'][^<>]*>/.test(p.s)) {
        let m; ATTR.lastIndex = 0; while ((m = ATTR.exec(p.s))) { const v = m[1] != null ? m[1] : m[2]; if (/\p{L}{3}/u.test(v)) take(v, file, p.line); }
        const tail = p.s.slice(p.s.indexOf('>') + 1); if (/\p{L}{3}/u.test(tail) && !/[<>]/.test(tail)) take(tail.trim(), file, p.line);
        continue;
      }
      if (!/<[A-Za-z/]/.test(p.s) || p.s.indexOf('>') < 0) continue;
      const toks = p.s.match(TOK) || [];
      toks.forEach((t, i) => {
        const isTag = t.length > 1 && t[0] === '<' && /^<\/?[A-Za-z]/.test(t);
        if (isTag) { let m; ATTR.lastIndex = 0; while ((m = ATTR.exec(t))) { const v = m[1] != null ? m[1] : m[2]; if (/\p{L}{3}/u.test(v)) take(v, file, p.line); } return; }
        if (t[0] === '<' || i === 0 || i === toks.length - 1 || !/\p{L}/u.test(t)) return;
        const a = toks[i - 1], b = toks[i + 1];
        if (!/^<\/?[A-Za-z]/.test(a) || !/^<\/?[A-Za-z]/.test(b) || I.INLINE[tagName(a)] || I.INLINE[tagName(b)]) return;
        take(t.trim(), file, p.line);
      });
    }
  }
  return out;
}

/* ---------- rulări auxiliare ---------- */
/* unitățile înregistrate de prerandare (EDART_REC=1): tot conținutul din js/data.js, js/articles.js și paginile statice, în română (≈1 s, fără browser) → { rec, grp } */
export function collectStatic() {
  const tmp = fs.mkdtempSync(path.join(os.tmpdir(), 'edart-i18n-')), out = path.join(tmp, 'rec.json');
  try {
    execFileSync(process.execPath, [path.join(ROOT, 'tools', 'prerender.mjs'), path.join(tmp, 'site')], { cwd: ROOT, stdio: ['ignore', 'ignore', 'pipe'], env: { ...process.env, EDART_REC: '1', I18N_REC_OUT: out, EDART_LANGS: 'none' } });
    return JSON.parse(fs.readFileSync(out, 'utf8'));
  } finally { fs.rmSync(tmp, { recursive: true, force: true }); }
}
/* hash al conținutului fișierelor (pentru a ști dacă o colectare salvată mai e valabilă) */
export function hashFiles(files) {
  const h = crypto.createHash('sha1');
  for (const f of files) { const p = path.join(ROOT, f); h.update(f + '\0'); if (fs.existsSync(p)) h.update(fs.readFileSync(p)); h.update('\0'); }
  return h.digest('hex');
}
