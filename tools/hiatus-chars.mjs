// Colectează caracterele din titlurile care folosesc fontul Hiatus (main h1/h2 cu fontul pensulat + sigla „artED” din antet), în toate rutele aplicației,
// ca să se verifice (sau să se refacă) „miezul” fontului din tools/hiatus_subset.py (constanta CORE).
// Folosire (site-ul construit și servit local):  BASE=http://127.0.0.1:8812 node tools/hiatus-chars.mjs [ro,en]
// Ieșire: pentru fiecare limbă, caracterele găsite și cele care NU sunt în miez (acestea ar cere și fontul întreg, Hiatus.woff2).
import fs from 'node:fs';
import { chromium } from './pw.mjs';
const base = process.env.BASE || 'http://127.0.0.1:8812';
const langs = (process.argv[2] || 'ro,en').split(',');
const core = (/^CORE = "([^"]*)"/m.exec(fs.readFileSync(new URL('./hiatus_subset.py', import.meta.url), 'utf8')) || [])[1] || '';
const routes = ['', 'portofoliu', 'portofoliu/limitata', 'portofoliu/deschisa', 'portofoliu/foto', 'portofoliu/calendare', 'expozitii', 'cursuri', 'blog', 'blog/fotografii-simple', 'blog/making-of-fire-punk', 'blog/prelucrata-sau-nu', 'social', 'despre', 'contact', 'cerere', 'legal', 'calitate', 'zzz'];
const b = await chromium.launch({ args: ['--no-sandbox'] });
for (const lang of langs) {
  const ctx = await b.newContext({ viewport: { width: 1280, height: 800 } });
  await ctx.addInitScript(l => { try { localStorage.setItem('edart.lang', JSON.stringify(l)); } catch (e) { } }, lang);
  const p = await ctx.newPage(), set = new Set();
  for (const r of routes) {
    await p.goto(base + '/#/' + r, { waitUntil: 'load' });
    await p.waitForTimeout(r === 'calitate' ? 2500 : 900);
    const txt = await p.evaluate(() => [...document.querySelectorAll('main h1, main h2, .brand b')].filter(h => /Hiatus/.test(getComputedStyle(h).fontFamily)).map(h => (h.hasAttribute('data-hb') && h.getAttribute('aria-label')) || h.textContent));
    for (const t of txt) for (const ch of t) if (ch.trim()) set.add(ch);
  }
  const all = [...set].sort().join(''), out = [...set].filter(ch => !core.includes(ch)).sort().join('');
  console.log(`${lang}: ${set.size} caractere: ${all}\n    în afara miezului (cer Hiatus.woff2): ${out || '—'}`);
  await ctx.close();
}
await b.close();
