#!/usr/bin/env node
/* Verificări în browser ale paginii de start prerandate („/” în română): fără JavaScript, preluarea de către aplicație fără salturi (CLS) și cazurile speciale.
   Folosire:  node tools/seo-nojs.mjs [http://127.0.0.1:8813/] [--shots=/tmp/director]
   (în mediul de lucru comun, ca orice comandă cu browser: /home/claude/qa/pwrun.sh node tools/seo-nojs.mjs …)
   Serverul: orice server static peste un director construit cu tools/build-site.sh (ex.: python3 -m http.server 8813 -d /tmp/seo-site).
   Ce verifică (cod de ieșire 1 la prima eroare):
    1. fără JS: exact un <h1>, ≥1500 de caractere de text vizibil în <main> (fără <noscript>), legături și imagini cu alt, fără depășire pe orizontală; la fel în en/zh/yi;
    2. cu JS, pe desktop și pe mobil încetinit (CPU×4, 1,6 Mbps): același hero înainte și după (poziții în max. 1 px), hero-ul rămâne același element DOM (animațiile nu repornesc),
       CLS ≤ 0,02, fără erori în consolă, butoanele din hero duc la rutele aplicației (#/…), secțiunea „Portofoliu” interactivă ia locul celei statice, imaginile secțiunilor statice nu se descarcă degeaba;
    3. cazuri în care conținutul static NU are voie să licărească: limbă salvată ≠ ro, temă salvată ≠ atelier, legătură directă /#/portofoliu (main rămâne ascuns până la randare);
    4. <html lang> la /zh/ și /sr/ rămâne zh-Hans / sr-Cyrl după pornirea aplicației. */
import fs from 'node:fs';
import { chromium } from './pw.mjs';

const argv = process.argv.slice(2);
const BASE = (argv.find(a => /^https?:/.test(a)) || 'http://127.0.0.1:8813/').replace(/\/?$/, '/');
const SHOTS = (argv.find(a => a.startsWith('--shots=')) || '').slice(8);
if (SHOTS) fs.mkdirSync(SHOTS, { recursive: true });
let bad = 0, total = 0;
const ok = (c, m, d) => { total++; if (!c) bad++; console.log((c ? '  ✓ ' : '  ✗ ') + m + (d !== undefined ? '  [' + d + ']' : '')); };

const STATIC_HTML = await (await fetch(BASE)).text();
const b = await chromium.launch({ args: ['--no-sandbox'] });

/* ---------- 1. fără JavaScript ---------- */
console.log('1. fără JavaScript');
{
  const ctx = await b.newContext({ javaScriptEnabled: false, viewport: { width: 1366, height: 800 } });
  const p = await ctx.newPage();
  for (const [u, min] of [['', 1500], ['en/', 1200], ['zh/', 350], ['yi/', 1200]]) {
    const r = await (async () => { await p.goto(BASE + u, { waitUntil: 'load' }); return p.evaluate(() => {
      const m = document.querySelector('main'), ns = [...m.querySelectorAll('noscript')].reduce((n, e) => n + (e.textContent || '').trim().length, 0);
      return { h1: document.querySelectorAll('h1').length, text: m.innerText.length - ns, ns, h2: m.querySelectorAll('h2').length, links: m.querySelectorAll('a[href]').length,
        imgNoAlt: [...m.querySelectorAll('img')].filter(i => !i.hasAttribute('alt')).length, overflow: document.documentElement.scrollWidth - innerWidth, pre: m.hasAttribute('data-pre') };
    }); })();
    ok(r.h1 === 1, `/${u}: exact un <h1>`, r.h1);
    ok(r.text >= min, `/${u}: ≥${min} caractere de text vizibil în <main> (fără <noscript>)`, r.text + (r.ns ? ' + ' + r.ns + ' în noscript' : ''));
    ok(r.h2 >= 4 && r.links >= 20, `/${u}: secțiuni și legături (≥4 h2, ≥20 legături)`, r.h2 + ' h2, ' + r.links + ' legături');
    ok(r.imgNoAlt === 0, `/${u}: imagini fără alt`, r.imgNoAlt);
    ok(r.overflow <= 0, `/${u}: fără depășire pe orizontală la 1366 px`, r.overflow);
    if (u === '') ok(r.ns > 100 && r.pre, '/: <noscript> util (>100 caractere) și main[data-pre]', r.ns);
  }
  await ctx.close();
}

/* ---------- 2. aceeași pagină înainte și după JavaScript + CLS ---------- */
const SEL = ['.hero.ath', '.ath-tx .kick', 'h1', '.ath-tx .lead', '.ath-tx .mut', '.cta a:nth-child(1)', '.cta a:nth-child(2)', '.cta a:nth-child(3)', '.ath-pic', '.blob', '.hero-logo', '.marq', '.ath-soc h2', '.ath-soc .row'];
const rects = (p) => p.evaluate(sel => sel.map(s => { const e = document.querySelector(s); if (!e) return null; const r = e.getBoundingClientRect(); return [r.x, r.y, r.width, r.height].map(v => Math.round(v * 10) / 10); }), SEL);
const OBS = () => {
  window.__cls = 0; window.__sh = []; window.__vis = []; window.__err = [];
  new PerformanceObserver(l => { for (const e of l.getEntries()) if (!e.hadRecentInput) { window.__cls += e.value; window.__sh.push(e.value.toFixed(4) + ' ' + (e.sources || []).map(s => s.node && ((s.node.nodeName || '') + '.' + (s.node.className && s.node.className.baseVal === undefined ? s.node.className : '')).slice(0, 40)).join(',')); } }).observe({ type: 'layout-shift', buffered: true });
  document.addEventListener('readystatechange', () => { if (document.readyState === 'interactive' && !window.__h) { window.__h = document.querySelector('.hero.ath'); window.__cv = document.querySelector('#hero'); window.__lt = document.querySelectorAll('.lt').length; } });
  (function tick() { const m = document.querySelector('main[data-pre]'); if (m) window.__vis.push(m.firstElementChild && getComputedStyle(m.firstElementChild).display === 'none' ? 'ascuns' : getComputedStyle(m).visibility === 'hidden' ? 'ascuns' : 'vizibil'); if (m || document.readyState === 'loading') requestAnimationFrame(tick); })();
  addEventListener('error', e => window.__err.push(String(e.message)));
};
async function load(ctxOpts, throttle, init, path = '', wait = 3500) {
  const ctx = await b.newContext(ctxOpts);
  if (init) await ctx.addInitScript(init.fn, init.arg);
  const p = await ctx.newPage(); const logs = [], imgs = [];
  p.on('request', r => { if (r.resourceType() === 'image') { try { imgs.push(decodeURIComponent(new URL(r.url()).pathname)); } catch (e) { } } });
  p.on('console', m => { if (m.type() === 'error') logs.push('console: ' + m.text().slice(0, 140)); });
  p.on('pageerror', e => logs.push('pageerror: ' + String(e).slice(0, 140)));
  await p.addInitScript(OBS);
  if (throttle) { const cdp = await ctx.newCDPSession(p); await cdp.send('Network.enable'); await cdp.send('Network.emulateNetworkConditions', { offline: false, latency: 150, downloadThroughput: 1.6 * 1024 * 1024 / 8, uploadThroughput: 750 * 1024 / 8 }); await cdp.send('Emulation.setCPUThrottlingRate', { rate: 4 }); }
  await p.goto(BASE + path, { waitUntil: 'load', timeout: 90000 });
  await p.waitForTimeout(wait);
  return { ctx, p, logs, imgs };
}
/* imaginile cerute cât timp js/app.js este reținut (pagina statică + pre.js + CSS, fără aplicație): modelează „înainte de hidratare”.
   Nu se poate folosi lista din load(): după hidratare aplicația cere legitim aceleași miniaturi (adrese identice cu cele din HTML-ul static) */
async function imgsBeforeApp(ctxOpts) {
  const ctx = await b.newContext(ctxOpts), p = await ctx.newPage(), imgs = []; let open; const gate = new Promise(r => { open = r; });
  p.on('request', r => { if (r.resourceType() === 'image') { try { imgs.push(decodeURIComponent(new URL(r.url()).pathname)); } catch (e) { } } });
  await p.route(/\/js\/app\.js/, async r => { await gate; try { await r.continue(); } catch (e) { } });
  await p.goto(BASE, { waitUntil: 'commit', timeout: 90000 }); await p.waitForTimeout(3000);
  const out = imgs.slice(); open(); await ctx.close(); return out;
}
const state = p => p.evaluate(() => ({ cls: window.__cls, sh: window.__sh.slice(0, 4), vis: window.__vis, same: !!window.__h && window.__h === document.querySelector('.hero.ath'), sameCv: !!window.__cv && window.__cv === document.querySelector('#hero'), lt: window.__lt, lt2: document.querySelectorAll('.lt').length,
  pre: document.querySelector('main').hasAttribute('data-pre'), gal: !!document.querySelector('.ath-gal'), cta: [...document.querySelectorAll('.cta a')].map(a => a.getAttribute('href')), lang: document.documentElement.lang, nopre: document.documentElement.hasAttribute('data-nopre'),
  h1: document.querySelectorAll('h1').length, err: window.__err }));

for (const [name, opts, thr] of [['desktop 1366×800', { viewport: { width: 1366, height: 800 } }, false], ['mobil 390×844 (CPU×4, 1,6 Mbps)', { viewport: { width: 390, height: 844 }, deviceScaleFactor: 2, isMobile: true, hasTouch: true }, true]]) {
  console.log('2. ' + name);
  // înainte de JS: scripturile blocate (HTML + CSS statice)
  const ctx0 = await b.newContext(opts); const p0 = await ctx0.newPage(); await p0.route('**/*.js', r => r.abort()); await p0.goto(BASE, { waitUntil: 'load' }); await p0.waitForTimeout(500);
  const before = await rects(p0); if (SHOTS) await p0.screenshot({ path: `${SHOTS}/inainte-${thr ? 'mobil' : 'desktop'}.png` }); await ctx0.close();
  // după JS, cu animațiile oprite (altfel logo-ul plutitor și literele se mișcă și poziția depinde de moment); cazul normal e măsurat mai jos
  const m0 = await load(opts, false, { fn: () => { try { localStorage.setItem('edart.motion', 'false'); } catch (e) { } } }, '', 2500);
  const after = await rects(m0.p); await m0.ctx.close();
  const { ctx, p, logs, imgs } = await load(opts, thr, null, '', thr ? 8000 : 3500);
  const st = await state(p); if (SHOTS) await p.screenshot({ path: `${SHOTS}/dupa-${thr ? 'mobil' : 'desktop'}.png` });
  let worst = 0, wi = '';
  SEL.forEach((s, i) => { if (!before[i] || !after[i]) { worst = 99; wi = s + ' lipsește (' + (before[i] ? 'după' : 'înainte') + ')'; return; } const d = Math.max(...before[i].map((v, k) => Math.abs(v - after[i][k]))); if (d > worst) { worst = d; wi = s; } });
  ok(worst <= 1, 'hero identic înainte/după JS (poziții și dimensiuni, animații oprite, toleranță 1 px)', worst <= 1 ? 'max Δ ' + worst.toFixed(1) + ' px' : 'Δ ' + worst + ' px la ' + wi + ' ' + JSON.stringify([before[SEL.indexOf(wi)], after[SEL.indexOf(wi)]]));
  ok(st.cls <= 0.02, 'CLS ≤ 0,02', st.cls.toFixed(4) + (st.sh.length ? ' ← ' + st.sh.join(' | ') : ''));
  ok(st.same && st.sameCv, 'hero-ul și canvas-ul sunt aceleași elemente DOM (animațiile nu repornesc)');
  ok(st.lt === st.lt2 && st.lt > 0, 'literele animate ale titlului: aceleași, fără dublare', st.lt + '→' + st.lt2);
  ok(!st.pre && st.gal, 'aplicația a preluat pagina (fără data-pre, cu galeria interactivă .ath-gal)');
  ok(st.cta.join() === '#/despre,#/portofoliu,#/cerere', 'butoanele din hero duc la rutele aplicației', st.cta.join(' '));
  ok(st.h1 === 1 && st.lang === 'ro', 'un singur <h1> și <html lang="ro"> după JS', st.h1 + ' / ' + st.lang);
  // imaginile secțiunilor statice de sub rândul social sunt înlocuite de aplicație: să nu se descarce degeaba (display:none pe ele cât timp pagina așteaptă hidratarea)
  const stat = [...(STATIC_HTML.slice(STATIC_HTML.indexOf('class="ath-soc"')).matchAll(/<img\b[^>]*?\ssrc="([^"]+)"/g))].map(m => '/' + m[1].replace(/^\//, '')), early = await imgsBeforeApp(opts), got = stat.filter(u => early.includes(u));
  ok(stat.length >= 10 && got.length <= 4, 'imaginile secțiunilor statice (' + stat.length + ') nu se descarcă înainte de hidratare', got.length + ' descărcate' + (got.length ? ': ' + got.slice(0, 3).join(', ') : ''));
  ok(!logs.length && !st.err.length, 'fără erori în consolă', logs.concat(st.err).join(' | '));
  await ctx.close();
}

/* ---------- 3. cazuri în care conținutul static nu are voie să se vadă ---------- */
console.log('3. cazuri speciale (conținutul static rămâne ascuns până la randarea aplicației)');
for (const [name, init, path] of [
  ['limbă salvată: en', { fn: () => { try { localStorage.setItem('edart.lang', '"en"'); } catch (e) { } } }, ''],
  ['temă salvată: hartie', { fn: () => { try { localStorage.setItem('edart.theme', '"hartie"'); } catch (e) { } } }, ''],
  ['legătură directă /#/portofoliu', null, '#/portofoliu']]) {
  const { ctx, p, logs } = await load({ viewport: { width: 1366, height: 800 } }, false, init, path, 3000);
  const st = await state(p);
  ok(st.nopre && !st.vis.includes('vizibil'), name + ': main[data-pre] ascuns cât timp există', 'cadre ' + st.vis.length + (st.vis.includes('vizibil') ? ' — VIZIBIL' : ''));
  ok(st.cls <= 0.02, name + ': CLS ≤ 0,02', st.cls.toFixed(4) + (st.sh.length ? ' ← ' + st.sh.join(' | ') : ''));
  ok(!st.pre && st.h1 >= 1, name + ': aplicația a randat pagina', 'h1=' + st.h1 + ', lang=' + st.lang);
  ok(!logs.length && !st.err.length, name + ': fără erori în consolă', logs.concat(st.err).join(' | '));
  await ctx.close();
}

/* ---------- 4. <html lang> cu scriptul ---------- */
console.log('4. <html lang> după pornirea aplicației');
for (const [u, want, init] of [['zh/', 'zh-Hans'], ['sr/', 'sr-Cyrl'], ['', 'zh-Hans', { fn: () => { try { localStorage.setItem('edart.lang', '"zh"'); } catch (e) { } } }], ['', 'sr-Cyrl', { fn: () => { try { localStorage.setItem('edart.lang', '"sr"'); } catch (e) { } } }]]) {
  const { ctx, p, logs } = await load({ viewport: { width: 1366, height: 800 } }, false, init || null, u, 1500);
  const l = await p.evaluate(() => document.documentElement.lang); ok(l === want, `/${u}${init ? ' (limbă salvată)' : ''}: lang=${want}`, l); ok(!logs.length, 'fără erori în consolă', logs.join(' | ')); await ctx.close();
}

await b.close();
console.log(`\n${bad ? '✗ ' + bad + ' din ' + total + ' verificări au eșuat' : '✓ ' + total + ' verificări trecute'}`);
process.exit(bad ? 1 : 0);
