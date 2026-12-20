// Verificare de accesibilitate cu axe-core pe câteva pagini reprezentative (SPA + statice, mai multe limbi), în Chromium (Playwright).
// Rulare:  node .github/scripts/axe-ci.mjs http://127.0.0.1:8080/        (după ce site-ul e construit și servit local)
// Cod de ieșire 1 dacă există încălcări „serious”/„critical”; cele „moderate”/„minor” doar se listează.
// În CI jobul e2e este informativ (continue-on-error) până când echipa de accesibilitate stabilizează rezultatele.
import { chromium } from '../../tools/pw.mjs';
import fs from 'node:fs';
import { createRequire } from 'node:module';

const base = (process.argv[2] || 'http://127.0.0.1:8080/').replace(/\/?$/, '/');
const axeSrc = fs.readFileSync(createRequire(import.meta.url).resolve('axe-core/axe.min.js'), 'utf8');
const PAGES = [
  ['SPA /', ''], ['SPA #/portofoliu', '#/portofoliu'], ['SPA #/despre', '#/despre'], ['SPA #/cerere', '#/cerere'], ['SPA #/social', '#/social'],
  ['static /portofoliu/', 'portofoliu/'], ['static /lucrare/…/', 'lucrare/melting-ballerina-i1/'], ['static /despre/', 'despre/'], ['static /404.html', '404.html'],
  ['static /en/', 'en/'], ['static /ja/', 'ja/'], ['static /yi/ (dreapta-stânga)', 'yi/'], ['SPA / (temă întunecată)', '', 'dark']
];
const TAGS = ['wcag2a', 'wcag2aa', 'wcag21a', 'wcag21aa', 'wcag22aa', 'best-practice'];
const browser = await chromium.launch({ args: ['--no-sandbox'] });
let blocking = 0, total = 0;
for (const [label, path, scheme] of PAGES) {
  // bypassCSP: axe se injectează ca <script> inline, pe care CSP-ul site-ului (script-src 'self') îl blochează în mod corect;
  // încălcările CSP sunt verificate separat de security-e2e.mjs, aici contează doar accesibilitatea.
  const ctx = await browser.newContext({ viewport: { width: 1280, height: 900 }, colorScheme: scheme || 'light', bypassCSP: true });
  const p = await ctx.newPage();
  await p.goto(base + path, { waitUntil: 'load', timeout: 60000 });
  await p.waitForTimeout(1500);
  await p.evaluate(async () => { for (let y = 0; y < document.body.scrollHeight; y += 700) { scrollTo(0, y); await new Promise(r => setTimeout(r, 50)); } scrollTo(0, 0); });
  await p.waitForTimeout(500);
  await p.addScriptTag({ content: axeSrc });
  const res = await p.evaluate(async tags => await window.axe.run(document, { runOnly: { type: 'tag', values: tags }, resultTypes: ['violations'] }), TAGS);
  const bad = res.violations.filter(v => v.impact === 'serious' || v.impact === 'critical');
  blocking += bad.length; total += res.violations.length;
  console.log(`${bad.length ? 'FAIL' : 'ok  '} ${label}: ${res.violations.length} reguli încălcate (${bad.length} serious/critical)`);
  for (const v of res.violations) {
    const n = v.nodes[0], tgt = (n.target || []).join(' ').slice(0, 80);
    console.log(`     - ${v.impact} ${v.id} ×${v.nodes.length}: ${v.help} (ex.: ${tgt})`);
  }
  await ctx.close();
}
await browser.close();
console.log(`\n${PAGES.length} pagini; ${total} reguli încălcate în total, din care ${blocking} serious/critical`);
process.exit(blocking ? 1 : 0);
