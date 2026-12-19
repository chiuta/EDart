#!/usr/bin/env node
/* Construiește dicționarele postărilor sociale pe care le citește site-ul: i18n/social/<cod>.json (cheie unitate → traducere cu aceleași {n}).
   Sursa: ieșirile traducerii automate (i18n/work/social/<cod>.json, scrise de tools/social-mt.py cu NLLB-200).
   Se includ doar limbile terminate (nicio unitate rămasă de tradus); fiecare intrare se validează din nou (cheia există, aceleași {n}).
   După rulare: node tools/i18n-build.mjs --ready   (actualizează SOCL din js/i18n.js).
   Folosire:  node tools/social-build.mjs [coduri,separate,prin,virgulă] [--partial]   */
import fs from 'node:fs'; import path from 'node:path'; import { createRequire } from 'node:module'; import { fileURLToPath } from 'node:url';
const require = createRequire(import.meta.url);
const S = require('../js/soctr.js');
const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..'), W = path.join(root, 'i18n', 'work'), OUT = path.join(root, 'i18n', 'social');
const args = process.argv.slice(2).filter(a => !a.startsWith('--')), partial = process.argv.includes('--partial');
const units = JSON.parse(fs.readFileSync(path.join(W, 'social-units.json'), 'utf8')).units;
const lang = JSON.parse(fs.readFileSync(path.join(W, 'social-units.lang.json'), 'utf8'));
const byK = new Map(units.map(u => [u.k, u]));
const have = fs.existsSync(path.join(W, 'social')) ? fs.readdirSync(path.join(W, 'social')).filter(f => /^[a-z]+\.json$/.test(f) && !f.endsWith('.fail.json')).map(f => f.slice(0, -5)) : [];
const codes = args[0] ? args[0].split(',') : have;
fs.mkdirSync(OUT, { recursive: true });
const BAD = /[\u0000-\u0008\u000B-\u001F\uFFFD]/;
let built = 0;
for (const c of codes.sort()) {
  const fp = path.join(W, 'social', c + '.json'), ff = path.join(W, 'social', c + '.fail.json');
  if (!fs.existsSync(fp)) { console.log(c.padEnd(4), 'nu există ieșire de traducere'); continue; }
  const d = JSON.parse(fs.readFileSync(fp, 'utf8')), fail = new Set(fs.existsSync(ff) ? JSON.parse(fs.readFileSync(ff, 'utf8')) : []);
  const need = units.filter(u => lang[u.k] !== c);
  const todo = need.filter(u => !(u.k in d) && !fail.has(u.k)).length;
  if (todo && !partial) { console.log(c.padEnd(4), `incomplet: încă ${todo} de tradus din ${need.length} — omis (folosește --partial ca să-l incluzi)`); continue; }
  const out = {}; let bad = 0, n = 0;
  for (const k of Object.keys(d).sort()) {
    const u = byK.get(k), t = d[k];
    if (!u || typeof t !== 'string' || !t.trim() || BAD.test(t) || S.phs(t.replace(/\{\s*(\d+)\s*\}/g, '{$1}')) !== S.phs(u.s)) { bad++; continue; }
    out[k] = t.replace(/\{\s*(\d+)\s*\}/g, '{$1}').trim(); n++;
  }
  fs.writeFileSync(path.join(OUT, c + '.json'), JSON.stringify(out));
  const kb = (fs.statSync(path.join(OUT, c + '.json')).size / 1024).toFixed(0);
  console.log(c.padEnd(4), `${n} unități traduse din ${need.length} (${(100 * n / need.length).toFixed(1)}%), ${fail.size} omise la traducere, ${bad} respinse la validare; ${kb} KiB${todo ? ' [PARȚIAL]' : ''}`);
  built++;
}
console.log('limbi scrise:', built, '→ i18n/social/');
