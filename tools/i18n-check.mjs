#!/usr/bin/env node
/* Poarta deterministă pentru CI a sistemului de traducere (fără browser, câteva secunde).
   Cheia unei traduceri este hash-ul textului românesc normalizat: dacă un text din cod se schimbă (chiar și o virgulă), TOATE cele 29 de
   traduceri ale lui se pierd tăcut (în celelalte limbi apare textul în română). Această unealtă face pierderea zgomotoasă.
   Verifică:
     [S] inventarul (i18n/work/src.json ↔ src.tsv: ids unice, id = hash(text), numerotare coerentă)
     [A] acoperirea: fiecare unitate din inventar are traducere în fiecare limbă „gata” (READY din js/i18n.js), cu excepția celor „=” /
         identice cu sursa și a celor din UNIVERSAL_SAME (articolele, în limbile care nu sunt în ARTL)       → EȘEC dacă lipsește vreuna
     [B] chei orfane în dicționare (i18n/<cod>.js) care nu mai au unitate în inventar (dicționar învechit)    → doar raport (avertisment)
     [C] concordanța dintre sursă și traducere: marcaje {n}, etichete <n>, numere, adrese URL și e-mail, traduceri goale
         → EȘEC pentru marcaje/etichete/adrese/numere pierdute; avertisment pentru cifre în plus (în ja/ko/zh sunt normale: scriu cifre în loc de cuvinte)
     [D] --code    literalele T()/TX() din js/ (AST; cere acorn: npm i --no-save acorn acorn-walk) există în inventar     → EȘEC dacă nu
         --data    toate șirurile din js/data.js și js/articles.js (fără browser; inclusiv ce nu apare pe paginile statice:
                   mărturii, descrierile categoriilor-pagină, prima pagină) există în inventar                          → EȘEC dacă nu
         --static  tot textul paginilor prerandate (rulează tools/prerender.mjs în modul de înregistrare) există în inventar → EȘEC dacă nu
         Pentru fiecare text lipsă, dacă seamănă cu o unitate din inventar al cărei text a dispărut din cod, se propune comanda
         tools/i18n-rekey.mjs (corectură de scriere: păstrează traducerile).
     [E] --build   dicționarele i18n/<cod>.js sunt exact cele care rezultă din TSV-uri (rebuild într-un director temporar, fără a scrie în depozit);
                   liniile respinse de validarea din i18n-build.mjs sunt raportate
   NU verifică (are nevoie de browser): textele din șabloanele HTML ale js/app.js — pentru ele, la integrare, rulează tools/i18n-new-units.mjs.
   Folosire:  node tools/i18n-check.mjs [--code] [--data] [--static] [--build] [--ci] [--warn] [--lang=en,fr] [--max-missing=N] [--max-orphans=N] [--json] [-v]
     --ci            = --code --data --static --build (varianta recomandată în CI)
     --warn          raport fără eșec: cod de ieșire 0 și când sunt probleme
     --max-missing=N câte unități pot lipsi dintr-o limbă „gata” (implicit 0 — pragul de eșec pentru [A]; util doar în perioade de tranziție)
     --max-orphans=N câte chei orfane se tolerează în dicționare (implicit: nelimitat — [B] e doar avertisment)
     --lang=…        limitează [A]–[C] la limbile date          -v   detalii (lista completă a problemelor, tabel pe limbi)
   Cod de ieșire: 0 = fără probleme (sau --warn), 1 = probleme, 2 = eroare de unealtă (acorn lipsă la --code, fișiere lipsă). */
import fs from 'node:fs'; import os from 'node:os'; import path from 'node:path';
import { execFileSync } from 'node:child_process';
import { ROOT, W, CJK, loadI18n, readSrc, readDict, sameLines, tagsOf, phOf, numsOf, urlsOf, minusMulti, collectCode, collectData, collectStatic,
  sourceHaystack, goneFromSource, makeOffMatcher, similarity, shq, sh, chunkOf, collectTemplates } from './i18n-lib.mjs';

const argv = process.argv.slice(2), flag = n => argv.includes(n);
const optv = n => { const a = argv.find(x => x.startsWith(n + '=')); return a ? a.slice(n.length + 1) : null; };
if (flag('-h') || flag('--help')) { console.log(fs.readFileSync(new URL(import.meta.url), 'utf8').split('*/')[0].replace(/^#!.*\n\/\*/, '')); process.exit(0); }
{ /* opțiuni necunoscute sau valori greșite: eroare (cod 2), nu ignorare tăcută — o greșeală de scriere în CI ar dezactiva o verificare fără să se vadă */
  const KNOWN = new Set(['--code', '--data', '--static', '--build', '--ci', '--warn', '--json', '-v', '--verbose']), KV = ['--lang', '--max-missing', '--max-orphans'];
  const bad = argv.filter(a => !KNOWN.has(a) && !KV.includes(a.split('=')[0]));
  const badNum = ['--max-missing', '--max-orphans'].filter(n => optv(n) != null && !/^\d+$/.test(optv(n)));
  if (bad.length || badNum.length) { console.error('i18n-check: ' + (bad.length ? 'opțiuni necunoscute: ' + bad.join(' ') : '') + (badNum.length ? (bad.length ? '; ' : '') + 'valoare invalidă (trebuie un număr întreg ≥ 0) pentru ' + badNum.join(', ') : '') + '\n  vezi: node tools/i18n-check.mjs --help'); process.exit(2); }
}
const CI = flag('--ci'), CODE = CI || flag('--code'), DATA = CI || flag('--data'), STATIC = CI || flag('--static'), BUILD = CI || flag('--build');
const WARN = flag('--warn'), VERBOSE = flag('-v') || flag('--verbose'), AS_JSON = flag('--json');
const MAX_MISSING = optv('--max-missing') != null ? +optv('--max-missing') : 0;             /* prag [A]: unități lipsă tolerate pe limbă */
const MAX_ORPHANS = optv('--max-orphans') != null ? +optv('--max-orphans') : Infinity;      /* prag [B]: chei orfane tolerate (implicit doar avertisment) */
const PAIR_MIN = 0.75;                                                                      /* asemănarea de la care un text nou e socotit corectură a unei unități vechi */
const LIM = VERBOSE ? 1e9 : 8;                                                              /* câte exemple se tipăresc pe categorie */
const say = (...a) => { if (!AS_JSON) console.log(...a); };
const errs = [], warns = [], secs = [];                /* constatări: { cls, msg, tool } — tool=true: eroare de unealtă (nu a putut verifica), nu o problemă a datelor */
const E = (cls, msg, tool = false) => errs.push({ cls, msg, tool }), Wn = (cls, msg) => warns.push({ cls, msg });

const I = loadI18n(), { src, tsv } = readSrc(), byId = new Map(src.map((u, i) => [u.id, i + 1]));
const only = (optv('--lang') || '').split(',').filter(Boolean);
{ const bad = only.filter(c => c === 'ro' || !I.READY.includes(c)); if (bad.length) { console.error('i18n-check: --lang: limbă necunoscută sau care nu e „gata” (nu e în READY din js/i18n.js, sau e româna): ' + bad.join(', ') + '\n  limbi valide: ' + I.READY.filter(c => c !== 'ro').join(',')); process.exit(2); } }
const ready = I.READY.filter(c => c !== 'ro' && (!only.length || only.includes(c)));
const ARTL = new Set(I.ARTL);
/* o secțiune: detaliile se adună și se tipăresc sub titlul ei, cu starea (✓ / ✗ n probleme) */
function section(id, title) {
  const buf = [];
  return {
    say: l => buf.push(l),
    list: (arr, f, n = LIM) => { arr.slice(0, n).forEach(x => buf.push('      ' + f(x))); if (arr.length > n) buf.push(`      … încă ${arr.length - n} (cu -v le vezi pe toate)`); },
    done(note) {
      const e = errs.filter(x => x.cls === id).length, w = warns.filter(x => x.cls === id).length; secs.push({ id, title, erori: e, avertismente: w });
      say(`[${id}] ${title.padEnd(52, '.')} ${e ? '✗ ' + e + ' probleme' : '✓'}${w ? ' (' + w + ' avertismente)' : ''}${note ? ' — ' + note : ''}`);
      buf.forEach(l => say(l));
    }
  };
}

const ranges = a => { const o = []; for (let i = 0; i < a.length;) { let j = i; while (j + 1 < a.length && a[j + 1] === a[j] + 1) j++; o.push(j > i ? a[i] + '–' + a[j] : '' + a[i]); i = j + 1; } return o.length > 14 && !VERBOSE ? o.slice(0, 14).join(',') + '…' : o.join(','); };
say(`i18n-check — inventar ${src.length} unități | limbi gata: ${ready.length}${only.length ? ' (filtrate: ' + ready.join(', ') + ')' : ''}`);

/* ---------- [S] inventar ---------- */
{
  const s = section('S', 'Inventar: src.json ↔ src.tsv'), bad = [];
  if (tsv.length !== src.length) bad.push(`src.tsv are ${tsv.length} linii, src.json ${src.length} unități`);
  const ids = new Set();
  src.forEach((u, i) => {
    if (ids.has(u.id)) bad.push(`#${i + 1}: id duplicat ${u.id}`); ids.add(u.id);
    if (I.hk(u.k) !== u.id) bad.push(`#${i + 1}: id ${u.id} ≠ hash(text) ${I.hk(u.k)} — textul sau hash-ul s-au schimbat fără ca inventarul să fie actualizat: ${sh(u.k, 60)}`);
    if (tsv[i] !== u.k.replace(/\t/g, ' ')) bad.push(`#${i + 1}: src.tsv diferă de src.json: ${sh(u.k, 60)}`);
    if (!I.worth(u.k)) bad.push(`#${i + 1}: unitate fără text de tradus: ${sh(u.k, 60)}`);
  });
  bad.forEach(b => E('S', b)); s.list(bad, x => x); s.done(`${src.length} unități`);
}

/* ---------- [A] acoperire, [B] orfane, [C] concordanță ---------- */
const stat = {}; /* pe limbă: { traduse, identice, lipsa } */
{
  const sa = section('A', `Acoperire (prag: ≤ ${MAX_MISSING} unități lipsă pe limbă)`);
  const sb = section('B', 'Chei orfane în dicționare');
  const sc = section('C', 'Marcaje {n}, etichete <n>, numere, adrese');
  const miss = {}, orph = {}, cls = { empty: [], tags: [], ph: [], url: [], numLost: [], numExtra: [] };
  for (const code of ready) {
    const dict = readDict(code);
    if (!dict) { E('A', `${code}: lipsește sau nu poate fi citit i18n/${code}.js (limba e în READY)`); continue; }
    const same = sameLines(code, src); let n = 0, sm = 0; const m = [];
    src.forEach((u, i) => {
      const N = i + 1;
      if (dict[u.id] != null) { n++; return; }
      if (same.has(N)) { sm++; return; }
      if (u.G === 'articol' && !ARTL.has(code)) return;       /* articolele rămân în română în limbile fără ARTL (cu notă în pagină) */
      m.push(N);
    });
    miss[code] = m; stat[code] = { traduse: n, identice: sm, lipsa: m.length };
    orph[code] = Object.keys(dict).filter(id => !byId.has(id));
    for (const id in dict) {
      const N = byId.get(id); if (!N) continue; const s = src[N - 1].k, t = dict[id], at = { code, N, s, t };
      if (!String(t).trim()) { cls.empty.push(at); continue; }
      if (tagsOf(s) !== tagsOf(t)) cls.tags.push(at);
      if (phOf(s) !== phOf(t)) cls.ph.push(at);
      if (urlsOf(s).join('\n') !== urlsOf(t).join('\n')) cls.url.push(at);
      const lost = minusMulti(numsOf(s), numsOf(t)), extra = minusMulti(numsOf(t), numsOf(s));
      if (lost.length) cls.numLost.push({ ...at, d: lost }); else if (extra.length && !CJK.has(code)) cls.numExtra.push({ ...at, d: extra });
    }
  }
  /* [A] */
  const bad = Object.entries(miss).filter(([, m]) => m.length > MAX_MISSING), tot = Object.values(miss).reduce((a, m) => a + m.length, 0);
  for (const [code, m] of bad) E('A', `${code}: ${m.length} unități fără traducere (linii ${ranges(m)})`);
  const groups = new Map(); for (const [code, m] of bad) { const sig = m.join(','); if (!groups.has(sig)) groups.set(sig, []); groups.get(sig).push(code); }
  for (const [sig, codes] of groups) { const m = sig.split(',').map(Number); sa.say(`   ${codes.length > 8 && !VERBOSE ? codes.slice(0, 8).join(', ') + ` … (${codes.length} limbi)` : codes.join(', ')}: ${m.length} lipsă — liniile ${ranges(m)}`); }
  if (bad.length) { sa.say(`   exemple (${bad[0][0]}):`); bad[0][1].slice(0, LIM).forEach(N => sa.say(`      #${N} ${sh(src[N - 1].k, 90)}`)); if (bad[0][1].length > LIM) sa.say(`      … încă ${bad[0][1].length - LIM}`); }
  sa.done(bad.length ? `${tot} unități fără traducere în ${bad.length} limbi (în site apar în română)` : `${ready.length} limbi complete`);
  /* [B] */
  const tOrph = Object.values(orph).reduce((a, o) => a + o.length, 0);
  for (const [code, o] of Object.entries(orph)) if (o.length) { (o.length > MAX_ORPHANS ? E : Wn)('B', `${code}: ${o.length} chei fără unitate în inventar (dicționar învechit? rulează node tools/i18n-build.mjs)`); sb.say(`   ${code}: ${o.length} chei orfane`); }
  sb.done(`${tOrph} chei orfane în total`);
  /* [C] */
  const fmt = a => `${a.code} #${a.N}${a.d ? ' [' + a.d + ']' : ''}: ${sh(a.s, 60)} → ${sh(a.t, 60)}`;
  cls.empty.forEach(a => E('C', 'traducere goală — ' + fmt(a)));
  cls.tags.forEach(a => E('C', 'etichete <n> diferite — ' + fmt(a)));
  cls.ph.forEach(a => E('C', 'marcaje {n} diferite — ' + fmt(a)));
  cls.url.forEach(a => E('C', 'adrese URL/e-mail diferite — ' + fmt(a)));
  cls.numLost.forEach(a => E('C', 'număr pierdut sau schimbat — ' + fmt(a)));
  cls.numExtra.forEach(a => Wn('C', 'cifre în plus (în loc de cuvinte?) — ' + fmt(a)));
  for (const [name, arr] of [['traduceri goale', cls.empty], ['etichete <n> diferite', cls.tags], ['marcaje {n} diferite', cls.ph], ['URL/e-mail diferite', cls.url], ['numere pierdute/schimbate', cls.numLost]])
    if (arr.length) { sc.say(`   ${name}: ${arr.length}`); sc.list(arr, fmt); }
  sc.done(`${Object.values(stat).reduce((a, x) => a + x.traduse, 0)} traduceri verificate; ja/ko/zh: cifre în loc de cuvinte tolerate`);
  /* tabelă pe limbi */
  if (VERBOSE) { say('\n   limbă  traduse  identice  lipsă  orfane'); for (const c of ready) if (stat[c]) say('   ' + c.padEnd(5), String(stat[c].traduse).padStart(7), String(stat[c].identice).padStart(9), String(stat[c].lipsa).padStart(6), String((orph[c] || []).length).padStart(7)); say(''); }
}

/* ---------- [D] cod, date și pagini statice → inventar ---------- */
const newFound = []; /* { k, where, kind, pair } */
if (CODE || DATA || STATIC) {
  const sd = section('D', 'Texte din ' + [CODE && 'cod', DATA && 'date', STATIC && 'pagini'].filter(Boolean).join('+') + ' → inventar'), note = [];
  const have = new Set();
  const take = (r, kind, where) => { /* unitățile din r care nu sunt în inventar (o singură dată pe text, chiar dacă apar în mai multe surse) */
    let n = 0;
    for (const id in r.rec) { const k = r.rec[id].k; if (!I.worth(k)) continue; n++; if (!byId.has(id) && !have.has(k)) { have.add(k); newFound.push({ k, kind, where: where(id) }); } }
    return n;
  };
  if (CODE) {
    try {
      const r = collectCode(); note.push(`cod: ${r.calls.length} apeluri, ${take(r, 'cod', id => [...new Set(r.sites[id] || [])].join(', ') || 'cod')} unități` + (r.dyn.length ? `, ${r.dyn.length} apeluri cu text dinamic nu se pot verifica static` : ''));
      /* texte întregi din șabloanele HTML (euristic): doar avertisment — pot fi cod mort sau stări rare; adevărul îl dă colectarea din aplicație */
      const known = new Set([...newFound.map(f => f.k)]);
      for (const t of collectTemplates()) if (!byId.has(t.id) && !known.has(t.k)) Wn('D', `text din șablon HTML fără unitate în inventar (netradus dacă se afișează) — ${t.file}:${t.line}: ${sh(t.k, 100)}`);
    }
    catch (e) { if (e.code === 'NO_ACORN') E('D', 'verificarea --code nu s-a putut face: ' + e.message, true); else throw e; }
  }
  if (DATA) { const r = collectData(); note.push(`date: ${r.strings} șiruri, ${take(r, 'date', id => (r.sites[id] || ['date'])[0])} unități`); }
  if (STATIC) {
    try { const r = collectStatic(); note.push(`pagini: ${take(r, 'static', id => (r.grp && r.grp[id]) || 'pagini statice')} unități`); }
    catch (e) { E('D', 'prerandarea în modul de înregistrare a eșuat: ' + (e.stderr ? String(e.stderr).trim().split('\n').slice(-3).join(' ') : e.message), true); }
  }
  if (newFound.length) {
    /* unitățile din inventar al căror text a dispărut din surse sunt candidate la „corectură” */
    const hay = sourceHaystack(I), isOff = makeOffMatcher();
    const gone = src.map((u, i) => ({ N: i + 1, ...u })).filter(u => goneFromSource(hay, u.k) && !isOff(u.g));
    for (const f of newFound) {
      const best = gone.map(u => ({ u, s: similarity(f.k, u.k) })).sort((a, b) => b.s - a.s)[0];
      f.pair = best && best.s >= PAIR_MIN ? best : null;
      E('D', `text lipsă din inventar, fără traduceri în celelalte limbi — ${f.where}: ${sh(f.k, 120)}`);
    }
    sd.say(`   ${newFound.length} texte nu sunt în inventar (în celelalte limbi ar apărea în română):`);
    sd.list(newFound, f => `+ ${sh(f.k, 110)}  (${f.where})${f.pair ? `\n        pare corectura unității #${f.pair.u.N} (${Math.round(f.pair.s * 100)}%): ${sh(f.pair.u.k, 110)}\n        → dacă e doar o corectură de scriere: node tools/i18n-rekey.mjs ${shq(f.pair.u.k)} ${shq(f.k)}` : ''}`);
    sd.say('   → dacă textul e nou: node tools/i18n-new-units.mjs --write, apoi node tools/i18n-append.mjs, traducerile în i18n/work/<cod>.<chunk>.tsv și node tools/i18n-build.mjs');
  }
  sd.done(note.join('; '));
}

/* ---------- [E] dicționare ↔ TSV (rebuild într-un director temporar) ---------- */
if (BUILD) {
  const se = section('E', 'Dicționare = rezultatul build-ului din TSV'); let note = '';
  const tmp = fs.mkdtempSync(path.join(os.tmpdir(), 'edart-build-'));
  try {
    for (const d of ['tools', 'js', 'i18n/work']) fs.mkdirSync(path.join(tmp, d), { recursive: true });
    for (const f of ['tools/i18n-build.mjs', 'tools/i18n-lib.mjs', 'js/i18n.js']) fs.copyFileSync(path.join(ROOT, f), path.join(tmp, f));
    for (const f of fs.readdirSync(W)) if (f === 'src.json' || chunkOf(f)) fs.copyFileSync(path.join(W, f), path.join(tmp, 'i18n/work', f));
    let log = '';
    try { log = execFileSync(process.execPath, [path.join(tmp, 'tools/i18n-build.mjs'), ...only], { cwd: tmp, encoding: 'utf8', stdio: ['ignore', 'pipe', 'pipe'] }); }
    catch (e) { E('E', 'i18n-build.mjs a eșuat în copia temporară: ' + (e.stderr || e.message), true); }
    const stale = [], dropped = []; let cur = null;
    for (const l of log.split('\n')) {
      const m = /^([a-z]{2,3}): (\d+) traduse, (\d+) „=”, (\d+) dropate/.exec(l); if (m) { cur = m[1]; if (+m[4]) dropped.push({ code: cur, n: +m[4], lines: [] }); continue; }
      if (cur && /^ {3}✗ /.test(l) && dropped.length && dropped[dropped.length - 1].code === cur) dropped[dropped.length - 1].lines.push(l.trim());
    }
    const codes = fs.readdirSync(path.join(tmp, 'i18n')).filter(f => f.endsWith('.js')).map(f => f.slice(0, -3));
    for (const c of codes) { const b = path.join(ROOT, 'i18n', c + '.js'); if (!fs.existsSync(b) || fs.readFileSync(path.join(tmp, 'i18n', c + '.js'), 'utf8') !== fs.readFileSync(b, 'utf8')) stale.push(c); }
    stale.forEach(c => E('E', `i18n/${c}.js diferă de ce rezultă din i18n/work/${c}*.tsv — rulează node tools/i18n-build.mjs și comite dicționarul`));
    dropped.forEach(d => E('E', `${d.code}: ${d.n} linii din TSV respinse de validarea din i18n-build.mjs (în site rămâne textul românesc): ${d.lines.slice(0, 3).join(' | ')}`));
    if (stale.length) se.say('   dicționare învechite: ' + stale.join(', '));
    dropped.forEach(d => { se.say(`   ${d.code}: ${d.n} linii respinse`); d.lines.slice(0, LIM).forEach(x => se.say('      ' + x)); });
    note = `${codes.length} dicționare comparate`;
  } finally { fs.rmSync(tmp, { recursive: true, force: true }); }
  se.done(note);
}

/* ---------- rezultat ---------- */
const problems = errs.filter(e => !e.tool).length, toolErrs = errs.length - problems;
const status = !errs.length ? 'OK' : WARN ? 'AVERTISMENT (--warn: fără eșec)' : 'EȘEC';
if (AS_JSON) console.log(JSON.stringify({ rezultat: !errs.length ? 'ok' : 'esec', probleme: problems, erori_unealta: toolErrs, erori: errs, avertismente: warns, sectiuni: secs, limbi: stat, noi: newFound.map(f => ({ text: f.k, loc: f.where, pereche: f.pair ? f.pair.u.N : null })) }, null, 1));
else {
  if (warns.length) { say('\nAvertismente' + (VERBOSE ? ':' : ' (primele 5; toate cu -v):')); warns.slice(0, VERBOSE ? 1e9 : 5).forEach(w => say(`   [${w.cls}] ${w.msg}`)); }
  if (CODE || DATA || STATIC) say('\nNotă: textele din șabloanele HTML ale js/app.js nu pot fi verificate fără browser; la integrare rulează node tools/i18n-new-units.mjs.');
  say(`\nREZULTAT: ${status} — ${problems} probleme${toolErrs ? ', ' + toolErrs + ' erori de unealtă' : ''}, ${warns.length} avertismente`);
}
process.exit(WARN ? 0 : problems ? 1 : toolErrs ? 2 : 0);
