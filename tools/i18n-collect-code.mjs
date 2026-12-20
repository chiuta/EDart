// Scanează codul din js/ (AST) după literale transmise lui TX(...) / T(...) / I18N.T(...) și le înregistrează ca unități.
// node tools/i18n-collect-code.mjs → i18n/work/rec-code.json   (același format ca la ceilalți colectori: { rec, grp })
// Cere `acorn` (npm i --no-save acorn acorn-walk, în rădăcina depozitului); caută întâi în node_modules al depozitului, apoi în /tmp/ax.
// Include și literalele din ramurile unui ?: / || (de ex. TX(on ? 'A' : 'B')); apelurile cu text dinamic (TX(variabilă)) se numără, dar
// nu pot fi verificate static — textele lor sunt prinse de colectorul din pagini statice și de cel din aplicația rulată.
import fs from 'node:fs'; import path from 'node:path';
import { W, collectCode } from './i18n-lib.mjs';
let r;
try { r = collectCode(); } catch (e) { console.error('i18n-collect-code: ' + e.message); process.exit(2); }
fs.mkdirSync(W, { recursive: true });
fs.writeFileSync(path.join(W, 'rec-code.json'), JSON.stringify({ rec: r.rec, grp: r.grp }));
const lits = r.calls.reduce((n, c) => n + c.strings.length, 0);
console.log('apeluri T/TX:', r.calls.length, '| literale:', lits, '| unități:', Object.keys(r.rec).length, '| apeluri cu text dinamic (nu se pot verifica static):', r.dyn.length);
