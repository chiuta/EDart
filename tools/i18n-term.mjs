// Caută cum a fost tradus un termen într-o limbă: afișează unitățile din inventar a căror sursă românească se potrivește cu o expresie regulată,
// împreună cu traducerea lor deja existentă în i18n/work/<cod>*.tsv (cea mai recentă are prioritate, ca în i18n-build.mjs).
// Folosit de traducători ca să păstreze aceeași terminologie în toate textele unei limbi.
// Rulare: node tools/i18n-term.mjs <cod> '<regex pe textul românesc>' [maxim=12]
//   ex.:  node tools/i18n-term.mjs fr 'Cerere de ofert' 6      node tools/i18n-term.mjs ja '^Portofoliu$'
import fs from 'node:fs'; import path from 'node:path';
import { readSrc, tsvFiles } from './i18n-lib.mjs';
const [code, rx, max = '12'] = process.argv.slice(2);
if (!code || !rx) { console.error("Folosire: node tools/i18n-term.mjs <cod> '<regex>' [maxim]"); process.exit(2); }
let re; try { re = new RegExp(rx, 'i'); } catch (e) { console.error('expresie regulată nevalidă:', e.message); process.exit(2); }
const { tsv } = readSrc(), tr = new Map();
for (const f of tsvFiles(code)) for (const l of fs.readFileSync(path.join('i18n/work', f), 'utf8').split('\n')) { const i = l.indexOf('\t'); if (i > 0 && /^\d+$/.test(l.slice(0, i))) tr.set(+l.slice(0, i), l.slice(i + 1)); }
let shown = 0, total = 0;
tsv.forEach((s, i) => { if (!re.test(s)) return; total++; if (shown >= +max) return; shown++; const t = tr.get(i + 1); console.log((i + 1) + '\t' + s.slice(0, 110) + '\n\t⇒ ' + (t === undefined ? '(netradus încă)' : t === '=' ? '(la fel ca sursa)' : t.slice(0, 160))); });
console.log(total ? `(${shown} din ${total} potriviri)` : 'nicio potrivire');
