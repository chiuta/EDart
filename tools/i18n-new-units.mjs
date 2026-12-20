#!/usr/bin/env node
/* Detectează TOATE textele românești traductibile din cod și pagini care NU sunt încă în inventarul i18n/work/src.json și, invers,
   unitățile din inventar al căror text a dispărut din surse (orfane: de obicei un text modificat — chiar și o virgulă schimbă cheia
   și face să se piardă cele 29 de traduceri). Combină trei surse:
     (a) literalele T()/TX() din js/ (AST, fără browser; include ramurile unui ?: și ale lui ||),
     (b) toate șirurile din js/data.js și js/articles.js (fără browser) și pagina prerandată în modul de înregistrare (EDART_REC=1),
     (c) aplicația (SPA) rulată în Playwright, sub încuietoarea de browser (șabloanele HTML din js/app.js, ferestrele, formularul de cerere, coșul etc.).
   Folosire:
     node tools/i18n-new-units.mjs                      raport (surse regenerate dacă s-a schimbat ceva; SPA sub încuietoare, ≈2–3 min)
     node tools/i18n-new-units.mjs --write              scrie i18n/work/append.json (formatul cerut de tools/i18n-append.mjs)
     node tools/i18n-new-units.mjs http://127.0.0.1:8816/   folosește un server deja pornit (altfel pornește unul local, pe rădăcina depozitului)
   Opțiuni: --write [--out fișier] [--skip-pairs]  scrie append.json (fără unitățile care par corecturi ale unor unități orfane)
            --no-spa | --no-static | --no-data | --no-code   sare peste o sursă (cu --no-spa, șabloanele din app.js NU sunt verificate)
            --fresh                                  regenerează și colectarea SPA salvată (i18n/work/rec-spa.json)
            --reuse                                  folosește rec-*.json existente, fără regenerare (depanare)
            --check                                  cod de ieșire 1 dacă există unități noi      --json   rezultatul ca JSON      -v   mai multe detalii
            --no-lock                                nu folosește nicio încuietoare pentru browser (altfel: PW_RUN, /home/claude/qa/pwrun.sh, flock pe PW_LOCK; dacă comanda
                                                     rulează deja sub pwrun.sh, nu se ia a doua încuietoare)
   Rezultat: unități NOI (în surse, nu în inventar → fără traduceri), ORFANE (în inventar, textul nu mai e în nicio sursă), PERECHI probabile
   (text nou ≈ text orfan → corectură: folosește tools/i18n-rekey.mjs ca să păstrezi traducerile, în loc să le retraduci). */
import fs from 'node:fs'; import path from 'node:path'; import http from 'node:http';
import { spawn, execFileSync } from 'node:child_process';
import { ROOT, W, rel, loadI18n, readSrc, collectCode, collectData, collectStatic, collectTemplates, makeClassifier, makeOffMatcher, sourceHaystack, goneFromSource, similarity, shq, sh,
  keyOfEntry, entryForKey, hashFiles, phOf, tagsOf } from './i18n-lib.mjs';

const argv = process.argv.slice(2), flag = n => argv.includes(n);
const optv = n => { const i = argv.findIndex(a => a === n || a.startsWith(n + '=')); return i < 0 ? null : argv[i].includes('=') ? argv[i].slice(n.length + 1) : argv[i + 1]; };
if (flag('-h') || flag('--help')) { console.log(fs.readFileSync(new URL(import.meta.url), 'utf8').split('*/')[0].replace(/^#!.*\n\/\*/, '')); process.exit(0); }
const VERBOSE = flag('-v') || flag('--verbose'), AS_JSON = flag('--json'), WRITE = flag('--write');
const baseArg = optv('--base') || argv.find(a => /^https?:\/\//.test(a)) || null;
const log = (...a) => { if (!AS_JSON) console.log(...a); }, info = (...a) => console.error(...a);
const PAIR_MIN = 0.75; /* prag de asemănare (coeficient Dice pe bigrame) de la care un text nou e considerat corectură a unui text orfan */
const fatal = (m, code = 2) => { info('i18n-new-units: ' + m); process.exit(code); };
const ORDER = ['interfata', 'catalog', 'pagini', 'legal', 'articol'];
{ /* opțiuni necunoscute: eroare, nu ignorare tăcută (o greșeală de scriere la --no-spa ar porni browserul) */
  const KNOWN = new Set(['--write', '--skip-pairs', '--no-spa', '--no-static', '--no-data', '--no-code', '--fresh', '--reuse', '--check', '--json', '-v', '--verbose', '--no-lock']), KV = ['--out', '--base'], bad = [];
  for (let i = 0; i < argv.length; i++) { const a = argv[i]; if (KV.includes(a)) { i++; continue; } if (KV.includes(a.split('=')[0]) && a.includes('=')) continue; if (/^https?:\/\//.test(a)) continue; if (!KNOWN.has(a)) bad.push(a); }
  if (bad.length) fatal('opțiuni necunoscute: ' + bad.join(' ') + ' (vezi node tools/i18n-new-units.mjs --help)');
}

/* ---------- colectarea ---------- */
const MIME = { '.html': 'text/html; charset=utf-8', '.js': 'text/javascript; charset=utf-8', '.mjs': 'text/javascript; charset=utf-8', '.css': 'text/css; charset=utf-8', '.json': 'application/json', '.webmanifest': 'application/manifest+json', '.svg': 'image/svg+xml', '.png': 'image/png', '.jpg': 'image/jpeg', '.jpeg': 'image/jpeg', '.webp': 'image/webp', '.gif': 'image/gif', '.ico': 'image/x-icon', '.woff2': 'font/woff2', '.woff': 'font/woff', '.ttf': 'font/ttf', '.txt': 'text/plain; charset=utf-8', '.xml': 'application/xml' };
function startServer() { /* server static minimal pe rădăcina depozitului (aplicația nu are nevoie de build pentru colectare) */
  const srv = http.createServer((req, res) => {
    let p; try { p = decodeURIComponent(new URL(req.url, 'http://x').pathname); } catch (e) { res.writeHead(400); return res.end(); }
    if (p.endsWith('/')) p += 'index.html';
    const f = path.join(ROOT, p);
    if (!f.startsWith(ROOT + path.sep)) { res.writeHead(403); return res.end(); }
    fs.stat(f, (e, st) => { if (e || !st.isFile()) { res.writeHead(404); return res.end('404'); } res.writeHead(200, { 'content-type': MIME[path.extname(f).toLowerCase()] || 'application/octet-stream' }); fs.createReadStream(f).pipe(res); });
  });
  return new Promise(ok => srv.listen(0, '127.0.0.1', () => ok({ url: 'http://127.0.0.1:' + srv.address().port + '/', close: () => srv.close() })));
}
const have = cmd => { try { execFileSync(cmd, ['--version'], { stdio: 'ignore' }); return true; } catch (e) { return e.code !== 'ENOENT'; } };
/* Cum se rulează colectorul de browser: resursele sunt partajate (2 nuclee), deci doar câteva browsere odată. Ordinea alegerii:
   --no-lock → direct; procesul părinte ține deja o încuietoare de browser (comanda a fost pornită sub pwrun.sh) → direct, să nu se ia a doua;
   PW_RUN="comandă înveliș" (primește comanda de rulat ca argumente); /home/claude/qa/pwrun.sh (mediul de dezvoltare partajat: 2 încuietori, max. 2 browsere);
   flock pe PW_LOCK (implicit /tmp/pw.lock) cu nice; în lipsa lui flock, direct. */
function heldLock() { try { const l = fs.readlinkSync('/proc/self/fd/9'); return /^\/tmp\/pw2?\.lock$/.test(l) ? l : null; } catch (e) { return null; } }
function wrapper() {
  if (flag('--no-lock')) return { argv: [], how: 'fără încuietoare (--no-lock)' };
  const held = heldLock(); if (held) return { argv: [], how: 'încuietoarea ' + held + ' e ținută deja de procesul părinte' };
  if (process.env.PW_RUN) return { argv: process.env.PW_RUN.split(/\s+/).filter(Boolean), how: 'sub ' + process.env.PW_RUN };
  const dev = '/home/claude/qa/pwrun.sh';
  try { fs.accessSync(dev, fs.constants.X_OK); return { argv: [dev], how: 'sub ' + dev }; } catch (e) { /* nu e mediul de dezvoltare partajat */ }
  if (have('flock')) { const lock = process.env.PW_LOCK || '/tmp/pw.lock'; return { argv: ['flock', '-w', '900', lock, 'nice', '-n', '10'], how: 'sub flock ' + lock }; }
  return { argv: [], how: 'fără încuietoare: flock lipsește' };
}
function runCollector(url) {
  return new Promise((ok, ko) => {
    const w = wrapper(), cmd = [...w.argv, process.execPath, 'tools/i18n-collect.mjs', url];
    info('SPA: colectare în aplicația rulată (' + w.how + '; ≈2–3 min)…');
    const ch = spawn(cmd[0], cmd.slice(1), { cwd: ROOT, stdio: ['ignore', 'pipe', 'inherit'] }); let out = '';
    ch.stdout.on('data', d => { out += d; });
    ch.on('error', ko); ch.on('close', c => c === 0 ? ok(out.trim()) : ko(new Error('colectorul SPA a eșuat (cod ' + c + ')\n' + out)));
  });
}
async function collectSpa() {
  const f = path.join(W, 'rec-spa.json');
  const hash = hashFiles(['index.html', 'tools/i18n-collect.mjs', ...fs.readdirSync(path.join(ROOT, 'js')).filter(x => x.endsWith('.js')).map(x => 'js/' + x)]);
  const cached = fs.existsSync(f) ? JSON.parse(fs.readFileSync(f, 'utf8')) : null;
  if (flag('--reuse')) { if (!cached) fatal('--reuse: lipsește ' + rel(f)); return { r: cached, how: 'salvată (--reuse)' }; }
  if (cached && cached.meta && cached.meta.hash === hash && !flag('--fresh')) return { r: cached, how: 'salvată, încă valabilă (codul nu s-a schimbat)' };
  if (!fs.existsSync(path.join(ROOT, 'tools', 'pw.mjs'))) fatal('lipsește tools/pw.mjs (încărcarea Playwright, ignorat de git); fără el nu se poate colecta din aplicația rulată. Folosește --no-spa doar dacă accepți să nu fie verificate șabloanele din js/app.js.');
  const srv = baseArg ? null : await startServer();
  try { const msg = await runCollector(baseArg || srv.url); info('SPA: ' + msg); }
  catch (e) { fatal('colectarea SPA nu a reușit: ' + e.message); }
  finally { if (srv) srv.close(); }
  const r = JSON.parse(fs.readFileSync(f, 'utf8')); r.meta = { hash, when: new Date().toISOString() }; fs.writeFileSync(f, JSON.stringify(r));
  return { r, how: 'colectată acum' };
}

/* ---------- rulare ---------- */
const I = loadI18n();
const { src } = readSrc(), byId = new Map(src.map((u, i) => [u.id, i + 1]));
const classify = makeClassifier(I);
const sources = [], seen = new Map(), notes = [];
const add = (name, r, sites) => { /* uniunea surselor; grupul g = al primei surse în care apare (SPA, apoi static, apoi cod) */
  sources.push({ name, units: Object.keys(r.rec).length });
  for (const id in r.rec) {
    const k = r.rec[id].k; let u = seen.get(id);
    if (!u) seen.set(id, u = { id, k, g: (r.grp && r.grp[id]) || '?', src: [], sites: [] });
    else if (u.k !== k) throw new Error('coliziune de hash ' + id + ': ' + u.k + ' | ' + k);
    if (!u.src.includes(name)) u.src.push(name);
    if (sites && sites[id]) u.sites.push(...sites[id]);
  }
};
let dynCalls = [];
try {
  if (flag('--reuse')) { /* rec-*.json existente, fără nicio regenerare */
    for (const [n, f] of [['spa', 'rec-spa.json'], ['static', 'rec-static.json'], ['code', 'rec-code.json']]) { if (flag('--no-' + n)) continue; const p = path.join(W, f); if (!fs.existsSync(p)) fatal('--reuse: lipsește ' + rel(p)); add(n, JSON.parse(fs.readFileSync(p, 'utf8'))); }
    if (!flag('--no-data')) { const r = collectData(); add('data', r, r.sites); } /* sursa „date” e mereu proaspătă (≈0,1 s) */
  } else {
    if (!flag('--no-spa')) { const { r, how } = await collectSpa(); add('spa', r); notes.push('SPA: ' + how); }
    if (!flag('--no-static')) { const r = collectStatic(); fs.mkdirSync(W, { recursive: true }); fs.writeFileSync(path.join(W, 'rec-static.json'), JSON.stringify(r)); add('static', r); }
    if (!flag('--no-data')) { const r = collectData(); add('data', r, r.sites); }
    if (!flag('--no-code')) { const r = collectCode(); fs.writeFileSync(path.join(W, 'rec-code.json'), JSON.stringify({ rec: r.rec, grp: r.grp })); add('code', r, r.sites); dynCalls = r.dyn; }
  }
} catch (e) { fatal(e.code === 'NO_ACORN' ? e.message + '\n(sau folosește --no-code, dar atunci literalele T()/TX() nu sunt verificate)' : (e.stack || e.message)); }
if (flag('--no-spa')) notes.push('ATENȚIE: cu --no-spa, textele din șabloanele HTML ale js/app.js (formular, ferestre, vizualizator) nu au fost verificate.');

/* texte „întregi” din șabloanele HTML ale codului (între etichete de bloc), neinventariate și neîntâlnite la rulare: cod mort sau stări neatinse de colectare */
let tpl = [];
if (!flag('--no-code')) { try { tpl = collectTemplates().filter(t => !byId.has(t.id) && !seen.has(t.id)); } catch (e) { if (e.code !== 'NO_ACORN') throw e; } }
/* unități noi: în surse (cu text de tradus), dar nu în inventar */
const news = [...seen.values()].filter(u => !byId.has(u.id) && I.worth(u.k)).map(u => ({ ...u, G: classify(u.g, u.k) }));
news.sort((a, b) => ORDER.indexOf(a.G) - ORDER.indexOf(b.G));
/* orfane: în inventar, nevăzute în nicio sursă ȘI cu textul dispărut din cod/date (cele nevăzute dar încă prezente în cod sunt categorii
   dezactivate sau stări condiționale pe care colectarea nu le atinge — nu sunt o problemă) */
const hay = sourceHaystack(I), isOff = makeOffMatcher(), unseen = [];
src.forEach((u, i) => { if (!seen.has(u.id)) unseen.push({ N: i + 1, ...u, off: isOff(u.g), gone: goneFromSource(hay, u.k) }); });
const orphans = unseen.filter(u => u.gone && !u.off), stillThere = unseen.filter(u => !u.gone || u.off);
/* perechi probabile (text nou ≈ text orfan): potrivire greedy, cea mai asemănătoare întâi */
const cand = []; for (const n of news) for (const o of orphans) { const s = similarity(n.k, o.k); if (s >= PAIR_MIN) cand.push({ n, o, s }); }
cand.sort((a, b) => b.s - a.s); const usedN = new Set(), usedO = new Set(), pairs = [];
for (const c of cand) if (!usedN.has(c.n.id) && !usedO.has(c.o.id)) { usedN.add(c.n.id); usedO.add(c.o.id); pairs.push({ ...c, rekeyable: phOf(c.n.k) === phOf(c.o.k) && tagsOf(c.n.k) === tagsOf(c.o.k) }); }

/* ---------- raport ---------- */
const srcLine = sources.map(s => s.name + ' ' + s.units).join(' | ');
if (AS_JSON) console.log(JSON.stringify({ surse: sources, inventar: src.length, noi: news.map(({ id, k, g, G, src: s, sites }) => ({ id, k, g, G, surse: s, locuri: sites })), orfane: orphans.map(({ N, id, k, g, G }) => ({ N, id, k, g, G })), perechi: pairs.map(p => ({ N: byId.get(p.o.id) || p.o.N, vechi: p.o.k, nou: p.n.k, asemanare: +p.s.toFixed(3), rekey: p.rekeyable })), nevazute_dar_in_cod: stillThere.length, sabloane_neinventariate: tpl.map(t => ({ k: t.k, loc: t.file + ':' + t.line })) }, null, 1));
else {
  log(`Inventar: ${src.length} unități | surse (unități înregistrate): ${srcLine} | uniune: ${seen.size}`);
  notes.forEach(n => log('  ' + n));
  if (dynCalls.length) log(`  ${dynCalls.length} apeluri T()/TX() cu text dinamic nu pot fi verificate static (acoperite de colectarea din pagini/SPA)` + (VERBOSE ? ':\n' + dynCalls.map(c => `    ${c.file}:${c.line}  ${c.snippet}`).join('\n') : ' (vezi cu -v)'));
  log(`\nUNITĂȚI NOI: ${news.length}` + (news.length ? ' — apar în cod/pagini, dar nu au nicio traducere (în celelalte limbi ar apărea în română):' : ' — toate textele din surse sunt în inventar.'));
  news.forEach((u, i) => { const pr = pairs.find(p => p.n.id === u.id); log(`  + ${sh(u.k, 150)}\n      g=${u.g}  G=${u.G}  surse: ${u.src.join('+')}${u.sites.length ? '  cod: ' + [...new Set(u.sites)].join(', ') : ''}${pr ? '  ⟵ pare corectura unității #' + (byId.get(pr.o.id) || pr.o.N) : ''}`); });
  log(`\nUNITĂȚI ORFANE: ${orphans.length}` + (orphans.length ? ' — în inventar, dar textul nu mai există în nicio sursă (modificat sau șters); traducerile lor nu se mai folosesc' + (flag('--no-spa') ? ' (fără SPA, lista poate include și texte compuse la rulare sau văzute doar în aplicație):' : ':') : ''));
  orphans.forEach(u => log(`  − #${u.N} ${sh(u.k, 150)}  (g=${u.g})`));
  if (stillThere.length) log(`\n(${stillThere.length} unități din inventar n-au fost întâlnite în această rulare, dar textul lor există în cod: categorii dezactivate (EDART_OFF), stări condiționale — nu sunt orfane${VERBOSE ? ':' : '; vezi cu -v'})`);
  if (VERBOSE) stillThere.forEach(u => log(`    · #${u.N} ${sh(u.k, 100)}  (g=${u.g})`));
  if (tpl.length) {
    log(`\nȘABLOANE: ${tpl.length} texte din șabloanele HTML din cod nu sunt în inventar și n-au fost întâlnite la rulare (cod mort sau stări neatinse de colectare — verifică dacă se afișează vreodată; nu intră în append.json):`);
    tpl.forEach(t => log(`  ? ${sh(t.k, 120)}  (${t.file}:${t.line})`));
  }
  if (pairs.length) {
    log(`\nPERECHI PROBABILE (text modificat, asemănare ≥ ${Math.round(PAIR_MIN * 100)}%): păstrează traducerile cu i18n-rekey în loc să retraduci:`);
    for (const p of pairs) { log(`  #${byId.get(p.o.id) || p.o.N}  ${Math.round(p.s * 100)}%\n      vechi: ${sh(p.o.k, 150)}\n      nou:   ${sh(p.n.k, 150)}`); log(p.rekeyable ? `      node tools/i18n-rekey.mjs ${shq(p.o.k)} ${shq(p.n.k)}` : '      (marcajele {n}/etichetele <n> diferă: rekey nu se poate aplica; retraduce unitatea)'); }
  }
}

/* ---------- append.json ---------- */
if (WRITE) {
  const out = path.resolve(optv('--out') || path.join(W, 'append.json'));
  const skip = flag('--skip-pairs') ? new Set(pairs.map(p => p.n.id)) : new Set();
  let old = []; if (fs.existsSync(out)) { try { old = JSON.parse(fs.readFileSync(out, 'utf8')); } catch (e) { fatal('append.json existent nu e JSON valid: ' + e.message); } }
  const keyed = new Map(); let applied = 0;
  for (const a of old) { /* intrările vechi încă neaplicate (nu sunt în inventar) se păstrează; cele aplicate se elimină */
    let k; try { k = keyOfEntry(I, a); } catch (e) { fatal('intrare invalidă în ' + rel(out) + ': ' + e.message); }
    if (byId.has(I.hk(k))) { applied++; continue; } if (!keyed.has(k)) keyed.set(k, a);
  }
  const kept = keyed.size; let fresh = 0;
  for (const u of news) {
    if (skip.has(u.id) || keyed.has(u.k)) continue;
    const e = entryForKey(I, u.k); const ent = { t: e.t, ...(e.k ? { k: e.k } : {}), g: u.g, G: u.G };
    if (keyOfEntry(I, ent) !== u.k) fatal('intrarea nu se normalizează la cheia dorită: ' + u.k); /* verificare dusă-întors, ca în i18n-append.mjs */
    keyed.set(u.k, ent); fresh++;
  }
  if (!fresh && !kept) log(`\nNimic de scris: nu există unități noi${applied ? ' (' + rel(out) + ' conține doar intrări deja aplicate; rămâne neschimbat)' : ''}.`);
  else {
    fs.writeFileSync(out, JSON.stringify([...keyed.values()], null, 1) + '\n');
    log(`\nScris ${rel(out)}: ${keyed.size} intrări (${fresh} noi${kept ? ', ' + kept + ' păstrate din fișierul vechi, încă neaplicate' : ''}${applied ? '; ' + applied + ' deja aplicate au fost eliminate' : ''}${skip.size ? '; ' + [...skip].length + ' omise ca posibile corecturi (--skip-pairs)' : ''}).`);
    const dflt = path.join(W, 'append.json');
    if (path.resolve(out) !== dflt) log(`Atenție: ai scris în alt fișier decât ${rel(dflt)}; tools/i18n-append.mjs citește numai ${rel(dflt)} (copiază fișierul acolo ca să-l aplici).`);
    log('Pasul următor: node tools/i18n-append.mjs  → apoi traducerile în i18n/work/<cod>.<chunk>.tsv (numerele liniilor noi) → node tools/i18n-build.mjs → node tools/i18n-check.mjs');
  }
} else if (news.length && !AS_JSON) log('\nPentru a scrie i18n/work/append.json: node tools/i18n-new-units.mjs --write' + (pairs.length ? '  (sau --skip-pairs, pentru a lăsa deoparte posibilele corecturi)' : ''));
process.exit(flag('--check') && news.length ? 1 : 0);
