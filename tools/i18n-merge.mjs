// Unește inventarul SPA + static în i18n/work/src.json și src.tsv: node tools/i18n-merge.mjs
import fs from 'node:fs'; import { createRequire } from 'node:module'; globalThis.self = globalThis;
const require = createRequire(import.meta.url); const I = require('../js/i18n.js');
const a = JSON.parse(fs.readFileSync('i18n/work/rec-spa.json', 'utf8')), b = JSON.parse(fs.readFileSync('i18n/work/rec-static.json', 'utf8')), c = JSON.parse(fs.readFileSync('i18n/work/rec-code.json', 'utf8'));
const U = {}; const put = (rec, grp, kind) => { for (const id in rec) { const r = rec[id]; const u = U[id] || (U[id] = { id, k: r.k, g: grp[id] || '?', spa: 0, st: 0 }); if (u.k !== r.k) throw new Error('coliziune hash ' + id + ' ' + u.k + ' | ' + r.k); u[kind] += r.n; if (kind === 'spa' || u.g === '?') u.g = (kind === 'spa' ? grp[id] : u.g) || u.g; } };
put(a.rec, a.grp || {}, 'spa'); put(b.rec, b.grp || {}, 'st'); put(c.rec, c.grp || {}, 'st');
import vm from 'node:vm';
const cx = { window: {} }; cx.window.window = cx.window; vm.createContext(cx);
for (const f of ['js/data.js', 'js/articles.js']) vm.runInContext(fs.readFileSync(f, 'utf8'), cx);
const ART = new Set(), LIST = new Set(); const nk = t => I.normText(String(t)).key;
const walkS = (o, f, k) => { if (typeof o === 'string') f(o, k); else if (Array.isArray(o)) o.forEach(x => walkS(x, f, k)); else if (o && typeof o === 'object') for (const kk in o) walkS(o[kk], f, kk); };
for (const p of cx.window.EDART.posts) { walkS(p, (s, k) => { if (!/^(id|img|orig|title|excerpt|date|u|src|url|href)$/.test(k || '') && /\p{L}{3}/u.test(s) && !/^(media\/|https?:)/.test(s)) { ART.add(nk(s)); if (s.length <= 110) s.split(/ · | — | \/ /).forEach(x => ART.add(nk(x.trim()))); } }); [p.title, p.excerpt, p.date].forEach(t => t && LIST.add(nk(t))); const addA = t => { ART.add(nk(t)); if (String(t).length <= 110) String(t).split(/ · | — | \/ /).forEach(x => ART.add(nk(x.trim()))); String(t).split(/\n+/).forEach(x => x.trim() && ART.add(nk(x.trim()))); }; (p.body || []).forEach(addA); (p.full || []).forEach(b => { if (b.h) addA(b.h); if (b.t) { addA(b.t); if (b.li) addA('• ' + b.t); } }); }
const all = Object.values(U);
// grup larg
const grpOf = u => { const g = u.g || '?'; if (/^#\/blog\/./.test(g) || /^static:articol\//.test(g)) return (ART.has(u.k) && !LIST.has(u.k)) ? 'articol' : 'interfata'; if (/legal/.test(g)) return 'legal'; if (/^#\/portofoliu\/./.test(g) || /^static:(portofoliu|lucrare)/.test(g)) return 'catalog'; if (/despre|cursuri|contact/.test(g)) return 'pagini'; return 'interfata'; };
all.forEach(u => u.G = grpOf(u));
const order = { interfata: 0, catalog: 1, pagini: 2, legal: 3, articol: 4 };
const all0 = all.filter(u => I.worth(u.k)); all.length = 0; all0.forEach(u => all.push(u));
all.forEach((u, i) => u.i = i); all.sort((x, y) => order[x.G] - order[y.G] || x.i - y.i);
if (fs.existsSync('i18n/work/src.json') && !process.argv.includes('--fresh')) { /* numerotarea existentă nu se schimbă niciodată */
  const old = JSON.parse(fs.readFileSync('i18n/work/src.json', 'utf8')), seen = new Set(old.map(u => u.id));
  const nw = all.filter(u => !seen.has(u.id)); all.length = 0; old.forEach(o => all.push(Object.assign({}, o, { keep: true }))); nw.forEach(u => all.push(u));
  console.log('unități noi adăugate la sfârșit:', nw.length);
}
const sum = {}; all.forEach(u => { const s = sum[u.G] || (sum[u.G] = { n: 0, ch: 0 }); s.n++; s.ch += u.k.length; });
console.log(sum, 'total', all.length, all.reduce((x, u) => x + u.k.length, 0));
fs.writeFileSync('i18n/work/src.json', JSON.stringify(all.map(u => ({ id: u.id, k: u.k, g: u.g, G: u.G }))));
fs.writeFileSync('i18n/work/src.tsv', all.map((u, i) => (i + 1) + '\t' + u.k.replace(/\t/g, ' ')).join('\n') + '\n');
