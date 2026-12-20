#!/usr/bin/env node
// Corectează un text românesc existent FĂRĂ să pierzi cele 29 de traduceri.
//
// De ce există: cheia unei traduceri este un hash al textului românesc normalizat, deci orice schimbare a textului (chiar și o virgulă)
// rupe legătura cu traducerile, iar site-ul arată silențios româna în toate limbile. Traducerile din i18n/work/<cod>*.tsv sunt însă legate
// de NUMĂRUL LINIEI din inventar, iar numerotarea e înghețată. Unealta mută unitatea pe textul nou PĂSTRÂND numărul liniei:
// actualizează i18n/work/src.json (id, k) și i18n/work/src.tsv (linia respectivă), apoi `node tools/i18n-build.mjs` reface dicționarele
// cu aceleași traduceri atașate de textul nou.
//
// Folosire (din rădăcina depozitului):
//   node tools/i18n-rekey.mjs "<text vechi>" "<text nou>" [--dry-run]
//   „text vechi / nou” = textul așa cum se afișează (cu numerele ca cifre) SAU cheia din inventar (cu {0}, <1>…</1>), exact ca în
//   propunerile din `node tools/i18n-new-units.mjs`. Spațiile multiple se strâng. --dry-run (-n) = face toate verificările, nu scrie nimic.
//
// Verificări (la eșec: mesaj, cod de ieșire 1, nimic scris): textul vechi există în inventar exact o dată; textul nou NU există deja;
// marcajele {n} și etichetele <n> sunt aceleași (altfel traducerile existente nu s-ar mai potrivi); textul nou este „de tradus”.
// Avertismente (nu opresc): s-au schimbat cuvinte (traducerile descriu textul vechi), traduceri care conțin încă fragmente vechi
// (adrese, nume, cifre), textul vechi mai apare în cod (poate e folosit și în altă parte), textul nou nu apare încă în cod.
// Cod de ieșire: 0 = reușit (sau simulare reușită), 1 = verificare eșuată, 2 = folosire greșită.
import { loadI18n, readSrc, writeSrc, tsvLines, phOf, tagsOf, similarity, sh, sourceHaystack, goneFromSource, minusMulti, rel, W } from './i18n-lib.mjs';

const HELP = `Folosire: node tools/i18n-rekey.mjs "<text vechi>" "<text nou>" [--dry-run]
  Mută unitatea cu textul vechi pe textul nou, păstrând numărul liniei (deci și cele 29 de traduceri), în i18n/work/src.json + src.tsv.
  --dry-run, -n   doar verifică și arată ce s-ar schimba
  --              după el, argumentele sunt texte (pentru texte care încep cu „-”)
După rulare: node tools/i18n-build.mjs   (reface i18n/*.js);  apoi node tools/i18n-check.mjs`;

const pos = []; let dry = false, help = false, rest = false;
for (const a of process.argv.slice(2)) {
  if (rest) pos.push(a);
  else if (a === '--') rest = true;
  else if (a === '--dry-run' || a === '-n') dry = true;
  else if (a === '--help' || a === '-h') help = true;
  else if (/^--[a-z]/i.test(a)) { console.error('opțiune necunoscută: ' + a + '\n' + HELP); process.exit(2); }
  else pos.push(a);
}
if (help) { console.log(HELP); process.exit(0); }
if (pos.length !== 2) { console.error('trebuie exact două texte: cel vechi și cel nou\n' + HELP); process.exit(2); }

const out = [], say = s => out.push(s);
const fail = (msg, more = []) => { console.error('✗ ' + msg); more.forEach(l => console.error('  ' + l)); process.exit(1); };

const I = loadI18n(), { src, tsv } = readSrc();
const norm = s => s.replace(/[ \t\r\n\f]+/g, ' ').trim();
/* cheile posibile ale unui argument: cu {n}/<n> este deja cheie (normText ar dubla marcajele: {{0}}); altfel se normalizează ca text afișat */
const keysOf = arg => { const r = norm(arg); return /\{\d+\}|<\/?\d+\/?>/.test(r) ? [r] : [...new Set([I.normText(r).key, r])]; };
const byK = new Map(); src.forEach((u, i) => { if (!byK.has(u.k)) byK.set(u.k, []); byK.get(u.k).push(i); });

/* ---------- textul vechi: exact o dată în inventar ---------- */
const oldKeys = keysOf(pos[0]), kNew = keysOf(pos[1])[0];
const hit = oldKeys.map(k => ({ k, at: byK.get(k) || [] })).find(x => x.at.length);
if (!hit) {
  const q = oldKeys[0], again = byK.get(kNew);
  const near = src.map((u, i) => ({ i, s: similarity(q, u.k) + (u.k.includes(q) || q.includes(u.k) ? 0.2 : 0) })).filter(x => x.s >= 0.5).sort((a, b) => b.s - a.s).slice(0, 4);
  fail('textul vechi nu există în inventar (după normalizare: ' + sh(q, 120) + ').', [
    ...(again ? [`Textul nou există deja la linia ${again[0] + 1} — probabil mutarea a fost făcută deja.`] : []),
    ...(near.length ? ['Cele mai apropiate unități:', ...near.map(x => `  #${x.i + 1} ${sh(src[x.i].k, 110)}`)] : ['Nicio unitate asemănătoare; verifică diacriticele și ghilimelele sau caută în i18n/work/src.tsv.'])]);
}
if (hit.at.length > 1) fail(`textul vechi apare de ${hit.at.length} ori în inventar (liniile ${hit.at.map(i => i + 1).join(', ')}); cheile trebuie să fie unice — corectează inventarul manual.`);
const idx = hit.at[0], N = idx + 1, kOld = hit.k, uOld = src[idx];

/* ---------- textul nou ---------- */
if (kNew === kOld) fail('textul nou este identic cu cel vechi după normalizare (spații colapsate, numerele devin {n}); nu e nimic de schimbat.');
if (byK.has(kNew)) fail(`textul nou există deja în inventar, la linia ${byK.get(kNew)[0] + 1}: ${sh(kNew, 100)}`,
  ['Două unități nu pot avea același text. Dacă în cod ai pus textul unei unități existente, nu mai e nevoie de rekey (vechea unitate rămâne neutilizată și nu strică nimic).']);
if (!I.worth(kNew)) fail('textul nou nu conține text de tradus (fără litere/cuvinte): ' + sh(kNew, 100));
if (phOf(kOld) !== phOf(kNew)) fail(`marcajele {n} diferă: vechi [${phOf(kOld)}] ≠ nou [${phOf(kNew)}]. Traducerile existente conțin marcajele vechi; ` +
  'adaugă textul ca unitate nouă (node tools/i18n-new-units.mjs --write) și retradu-l.');
if (tagsOf(kOld) !== tagsOf(kNew)) fail(`etichetele <n> diferă: vechi [${tagsOf(kOld)}] ≠ nou [${tagsOf(kNew)}]. Traducerile existente conțin etichetele vechi; ` +
  'adaugă textul ca unitate nouă (node tools/i18n-new-units.mjs --write) și retradu-l.');
const idNew = I.hk(kNew);
if (src.some((u, i) => i !== idx && u.id === idNew)) fail('coliziune de hash cu altă unitate (id ' + idNew + ') — foarte puțin probabil; modifică ușor textul nou.');

/* ---------- ce s-a schimbat ---------- */
/* fereastră de ~40 de caractere în jurul zonei schimbate, cu zona dintre ⟦ ⟧ */
function window2(a, b, ctx = 40) {
  let i = 0; const n = Math.min(a.length, b.length); while (i < n && a[i] === b[i]) i++;
  let j = 0; while (j < n - i && a[a.length - 1 - j] === b[b.length - 1 - j]) j++;
  const win = (s, from, to) => {
    let lo = Math.max(0, from - ctx), hi = Math.min(s.length, to + ctx);
    if (lo > 0) { const k = s.indexOf(' ', lo); if (k >= 0 && k < from) lo = k + 1; }
    if (hi < s.length) { const k = s.lastIndexOf(' ', hi); if (k > to) hi = k; }
    return (lo > 0 ? '…' : '') + s.slice(lo, from) + '⟦' + s.slice(from, to) + '⟧' + s.slice(to, hi) + (hi < s.length ? '…' : '');
  };
  return [win(a, i, a.length - j), win(b, i, b.length - j)];
}
/* „doar formă”: aceleași litere și cifre, ignorând majusculele, diacriticele, punctuația și spațiile */
const fold = s => s.replace(/\{(\d+)\}|<\/?(\d+)\/?>/g, ' M$1$2 ').normalize('NFKD').replace(/\p{M}/gu, '').toLowerCase().replace(/[^\p{L}\p{N}]+/gu, '');
const minor = fold(kOld) === fold(kNew);
const [wOld, wNew] = window2(kOld, kNew);
say(`i18n-rekey — linia ${N} (grupa ${uOld.g} / ${uOld.G}): id ${uOld.id} → ${idNew}${dry ? '   [SIMULARE: --dry-run, nu se scrie nimic]' : ''}`);
say('  vechi: «' + wOld + '»'); say('  nou  : «' + wNew + '»  (⟦…⟧ = partea schimbată)');
const warn = [];
if (minor) say('  schimbare: doar formă (punctuație, majuscule, diacritice, spații) — traducerile rămân valabile.');
else warn.push('s-au schimbat cuvinte: cele 29 de traduceri rămân atașate de linia ' + N + ', dar descriu textul VECHI. Dacă sensul s-a schimbat, actualizează-le în i18n/work/<cod>*.tsv (linia ' + N + ') — altfel apar cu sensul vechi.');

/* ---------- traduceri care conțin încă ceva din textul vechi ---------- */
/* fragmente care, dacă au fost schimbate, trebuie schimbate și în traduceri: adrese/numere (conțin @, /, cifră sau punct în interior) și nume proprii (Majusculă + minuscule) */
const bare = s => s.replace(/\{\d+\}|<\/?\d+\/?>/g, ' ').split(/\s+/).map(w => w.replace(/^[^\p{L}\p{N}@/]+|[^\p{L}\p{N}/]+$/gu, '')).filter(w => /[@/\d]|\w\.\w/.test(w) || /^\p{Lu}\p{Ll}{4,}$/u.test(w));
const gone = minor ? [] : minusMulti(bare(kOld), bare(kNew));
const stale = [];
for (const code of I.READY) {
  if (code === 'ro') continue;
  let t = null; for (const l of tsvLines(code)) { const j = l.indexOf('\t'); if (+l.slice(0, j) === N) t = l.slice(j + 1); }   /* ultimul fișier câștigă, ca în build */
  if (t == null || t === '=') continue;
  if (t === kOld) stale.push(code + ' (identică cu textul românesc vechi: scrie „=” sau textul nou în TSV)');
  else { const w = gone.find(x => t.includes(x)); if (w) stale.push(code + ' (conține încă «' + w + '»)'); }
}
if (stale.length) warn.push(`${stale.length} traduceri conțin încă un fragment din textul vechi (nume, adrese, cifre?): ${stale.slice(0, 8).join('; ')}${stale.length > 8 ? '; …' : ''}`);

/* ---------- starea din cod ---------- */
const hay = sourceHaystack(I), oldIn = !goneFromSource(hay, kOld), newIn = !goneFromSource(hay, kNew);
if (oldIn && newIn) warn.push('ATENȚIE: și textul vechi, și cel nou apar în cod. Dacă vechiul text e folosit încă în alt loc, NU muta unitatea (acel loc și-ar pierde traducerea): adaugă textul nou ca unitate nouă cu `node tools/i18n-new-units.mjs --write`.');
else if (oldIn) warn.push('textul vechi încă apare în cod (index.html, js/*.js sau tools/prerender.mjs): schimbă-l și acolo, altfel site-ul continuă să afișeze textul vechi (netradus).');
else if (!newIn) warn.push('nu am găsit textul nou în cod (poate fi compus la rulare): schimbă-l în sursă ca modificarea să ajungă în site.');
if (!oldIn && newIn) say('  în cod: textul vechi nu mai apare, textul nou apare ✓');
warn.forEach(w => say('  ⚠ ' + w));

/* ---------- scriere + verificare ---------- */
if (dry) { say('\n(simulare) Nu s-a scris nimic. Rulează din nou fără --dry-run ca să aplici.'); console.log(out.join('\n')); process.exit(0); }
src[idx] = Object.assign({}, uOld, { id: idNew, k: kNew });   /* aceleași câmpuri, în aceeași ordine; doar id și k se schimbă */
writeSrc(src);
const back = readSrc(), ids = new Set(back.src.map(u => u.id));
if (back.src.length !== src.length || back.src[idx].k !== kNew || back.src[idx].id !== idNew || back.tsv[idx] !== kNew || ids.size !== back.src.length || back.src.some(u => I.hk(u.k) !== u.id))
  fail('verificarea după scriere a eșuat: inventarul din ' + rel(W) + ' nu e consistent — restaurează-l cu `git checkout -- i18n/work/src.json i18n/work/src.tsv`.');
say(`\n✓ Gata: ${rel(W)}/src.json și src.tsv — linia ${N} are acum textul nou (id ${idNew}); numărul liniei, grupa și cele 29 de traduceri rămân.`);
say('Pasul următor (obligatoriu):  node tools/i18n-build.mjs      # atașează traducerile liniei ' + N + ' de textul nou și reface i18n/*.js');
say('Apoi verifică:                node tools/i18n-check.mjs        # (cu --code după ce textul e schimbat și în cod)');
console.log(out.join('\n'));
