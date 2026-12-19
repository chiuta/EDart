// Scanează js/app.js (AST) după literale transmise direct lui TX(...) / I18N.T(...) și le înregistrează ca unități.
// node tools/i18n-collect-code.mjs → i18n/work/rec-code.json
import fs from 'node:fs'; import { createRequire } from 'node:module';
globalThis.self = globalThis; globalThis.__I18N_REC = true;
const require = createRequire('/tmp/ax/package.json'); const acorn = require('acorn'), walk = require('acorn-walk');
const I = createRequire(import.meta.url)('../js/i18n.js');
const src = fs.readFileSync('js/app.js', 'utf8'); const ast = acorn.parse(src, { ecmaVersion: 2022, sourceType: 'script' });
const lits = [];
const lit = n => n && n.type === 'Literal' && typeof n.value === 'string' ? n.value : null;
// concatenări de literale: 'a' + 'b'
const cat = n => { const l = lit(n); if (l != null) return l; if (n && n.type === 'BinaryExpression' && n.operator === '+') { const a = cat(n.left), b = cat(n.right); return a != null && b != null ? a + b : null; } return null; };
walk.simple(ast, { CallExpression(n) {
  const c = n.callee, nm = c.type === 'Identifier' ? c.name : (c.type === 'MemberExpression' && c.property.name) || '';
  if (!['TX', 'T'].includes(nm) || !n.arguments.length) return;
  if (nm === 'T' && !(c.type === 'MemberExpression' || c.type === 'Identifier')) return;
  const s = cat(n.arguments[0]); if (s != null) lits.push({ s, nargs: n.arguments.length - 1 });
} });
for (const { s, nargs } of lits) { if (nargs) I.T(s, ...Array(nargs).fill(0)); else I.T(s); }
const rec = I.state.rec, grp = {}; for (const id in rec) grp[id] = 'code';
fs.writeFileSync('i18n/work/rec-code.json', JSON.stringify({ rec, grp })); console.log('literale TX/T:', lits.length, '| unități:', Object.keys(rec).length);
