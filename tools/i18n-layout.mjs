// Verifică aspectul în limbile traduse: depășiri orizontale, antet, erori în consolă.
// Rulare: node tools/i18n-layout.mjs fr,de 320,360,390,768,1024,1280 [http://localhost:8790/]   (+ LAYOUT_SHOTS=1 pentru capturi în /tmp/i18n-shots)
import fs from 'node:fs'; import { chromium } from './pw.mjs';
const langs = (process.argv[2] || 'en').split(','), widths = (process.argv[3] || '320,360,390,768,1024,1280').split(',').map(Number);
const base = process.argv[4] || 'http://localhost:8790/';
const routes = ['#/', '#/portofoliu', '#/portofoliu/limitata', '#/portofoliu/calendare', '#/expozitii', '#/cursuri', '#/despre', '#/contact', '#/cerere', '#/calitate', '#/legal', '#/blog', '#/social', '#/social/facebook'];
const shots = !!process.env.LAYOUT_SHOTS; if (shots) fs.mkdirSync('/tmp/i18n-shots', { recursive: true });
const b = await chromium.launch({ args: ['--no-sandbox'] }); const bad = []; const errs = [];
for (const L of langs) for (const w of widths) {
  const ctx = await b.newContext({ viewport: { width: w, height: 800 }, isMobile: w < 800, hasTouch: w < 800 });
  await ctx.addInitScript(l => { try { localStorage.setItem('edart.lang', JSON.stringify(l)); } catch (e) { } }, L);
  const p = await ctx.newPage(); p.setDefaultTimeout(3000);
  p.on('pageerror', e => errs.push(`${L}@${w} pageerror ${e.message}`)); p.on('console', m => { if (m.type() === 'error') errs.push(`${L}@${w} console ${m.text().slice(0, 120)}`); });
  for (const r of routes) {
    await p.goto(base + r); await p.waitForTimeout(/social/.test(r) ? 2200 : 450); // postările sociale: js/social.js (2 MB) + dicționarul limbii se încarcă leneș
    const res = await p.evaluate(() => {
      const W = document.documentElement.clientWidth, out = [];
      if (document.documentElement.scrollWidth > W + 1) out.push('scrollWidth ' + document.documentElement.scrollWidth + ' > ' + W);
      const seen = new Set();
      for (const e of document.querySelectorAll('body *')) {
        const cs = getComputedStyle(e); if (cs.position === 'fixed' || cs.visibility === 'hidden' || cs.display === 'none') continue;
        const rc = e.getBoundingClientRect(); if (!rc.width || !rc.height) continue;
        if (e.closest('.langdlg,dialog,[hidden],.vh,.skip,svg,#nav:not(.open),.marq,.marq-in') ) continue;
        if (rc.right > W + 2 || rc.left < -2) { const k = (e.id ? '#' + e.id : e.tagName.toLowerCase() + (e.className && typeof e.className === 'string' ? '.' + e.className.split(' ')[0] : '')); if (!seen.has(k) && !e.closest('.scrollx,.tbl,pre,.ssbar')) { seen.add(k); out.push(k + ' ' + Math.round(rc.left) + '..' + Math.round(rc.right)); } }
      }
      const hd = document.querySelector('header'); if (hd) { const r2 = hd.getBoundingClientRect(); if (r2.height > 130) out.push('header alt ' + Math.round(r2.height)); }
      return out.slice(0, 6);
    });
    if (res.length) bad.push(`${L}@${w} ${r}: ${res.join(' | ')}`);
    if (shots && (r === '#/' || r === '#/portofoliu/limitata' || r === '#/cerere' || r === '#/social')) await p.screenshot({ path: `/tmp/i18n-shots/${L}-${w}-${r.replace(/[#/]/g, '_')}.png` });
  }
  await ctx.close();
}
await b.close();
console.log(bad.length ? 'PROBLEME (' + bad.length + '):\n' + bad.join('\n') : 'fără depășiri', '\nERORI:', errs.length, errs.slice(0, 8));
