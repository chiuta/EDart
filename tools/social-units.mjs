#!/usr/bin/env node
/* Extrage unitățile traductibile (fraze) din textele postărilor sociale (js/social.js) în i18n/work/social-units.json.
   Segmentarea este cea din js/soctr.js (aceeași ca la rulare în browser), deci cheile coincid cu cele căutate de site.
   Folosire:  node tools/social-units.mjs            */
import fs from 'node:fs'; import path from 'node:path'; import vm from 'node:vm'; import { createRequire } from 'node:module'; import { fileURLToPath } from 'node:url';
const require = createRequire(import.meta.url);
const S = require('../js/soctr.js');
const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const sandbox = { window: {} }; vm.createContext(sandbox); vm.runInContext(fs.readFileSync(path.join(root, 'js', 'social.js'), 'utf8'), sandbox);
const items = sandbox.window.EDART_SOCIAL.items;

const roW = new Set('și este pentru care din într sunt mai foarte lucrare lucrări expoziție mulțumesc vă va fost cu de la în pe nu un o ce se sau dar mi ne am ai au fi cum acum aici toate tot toți anul zi zile imagine pictură culori'.split(' '));
const enW = new Set('the and of to in is for with that this you your are was be on at by from or as it we our not have has more about new art one all can when what where who how will if my me his her their they us out up so but an'.split(' '));
function guess(t) { const w = t.toLowerCase().match(/[a-zăâîșțéèêàùôç']+/g) || []; let r = 0, e = 0; for (const x of w) { if (roW.has(x)) r++; if (enW.has(x)) e++; } const dia = (t.match(/[ăâîșțĂÂÎȘȚ]/g) || []).length; if (!w.length) return '?'; if (dia >= 3 || r > e * 1.2) return 'ro'; if (e > r * 1.2) return 'en'; return '?'; }

const U = new Map(); const byKey = new Map(); let posts = 0;
for (const x of items) {
  const t = (x.text || '').trim(); if (!t || S.SKIP.test(t)) continue; posts++;
  const pl = guess(t);
  for (const u of S.units(t)) {
    const k = S.key(u);
    if (byKey.has(k) && byKey.get(k) !== u) { console.error('COLIZIUNE de cheie', k, JSON.stringify(u), JSON.stringify(byKey.get(k))); process.exit(1); }
    byKey.set(k, u);
    const e = U.get(k) || { k, s: u, n: 0, pl: {} }; e.n++; e.pl[pl] = (e.pl[pl] || 0) + 1; U.set(k, e);
  }
}
const list = [...U.values()].map(e => ({ k: e.k, s: e.s, n: e.n, pl: Object.entries(e.pl).sort((a, b) => b[1] - a[1])[0][0] }));
list.sort((a, b) => a.k < b.k ? -1 : 1);
fs.writeFileSync(path.join(root, 'i18n', 'work', 'social-units.json'), JSON.stringify({ posts, units: list }));
const chars = list.reduce((s, e) => s + e.s.length, 0), by = {}; for (const e of list) by[e.pl] = (by[e.pl] || 0) + 1;
console.log(`postări cu text: ${posts}; unități unice: ${list.length}; caractere: ${chars}; după limba postării:`, by);
