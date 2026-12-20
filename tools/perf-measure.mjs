#!/usr/bin/env node
// Măsurători de performanță în Chromium (Playwright): cereri, transfer, FCP, LCP, CLS — mediana din N rulări.
// Folosire:  node tools/perf-measure.mjs <URL_de_bază> <desktop|mobil> <cale[=limba]> [<cale[=limba]> …]
//   ex.:     node tools/perf-measure.mjs http://127.0.0.1:8812 mobil / /ja/portofoliu/=ja /de/lucrare/melting-ballerina-i1/=de
//   N=5 …    numărul de rulări pentru mediană (implicit 3);  DETAIL=1 …  afișează și cele mai mari 5 cereri
// „mobil”: 390×844, DPR 2, procesor încetinit de 4×, 1,6 Mbps și 150 ms latență (ca „4G lent” din Lighthouse).
// „desktop”: 1366×800, fără limitări. „=limba” scrie limba în localStorage înainte de încărcare (altfel aplicația pornește în română).
// Transferul = octeții primiți pe rețea (cu antete, după compresia serverului), deci serverul contează: folosiți tools/serve-gzip.mjs
// (python3 -m http.server nu comprimă și ar umfla cifrele). Pentru „înainte/după” construiți și serviți ambele variante cu același server.
import { chromium } from './pw.mjs';

const [baza, profil, ...specs] = process.argv.slice(2);
if (!baza || !/^(desktop|mobil)$/.test(profil || '') || !specs.length) {
  console.error('Folosire: node tools/perf-measure.mjs <URL_de_bază> <desktop|mobil> <cale[=limba]> […]');
  process.exit(2);
}
const base = baza.replace(/\/$/, ''), mobil = profil === 'mobil', N = Math.max(1, +(process.env.N || 3)), DETAIL = !!process.env.DETAIL;
const med = a => { a = [...a].sort((x, y) => x - y); return a[a.length >> 1]; };
const kb = x => (x / 1024).toFixed(0);

const b = await chromium.launch({ args: ['--no-sandbox'] });
console.log(`# ${profil}, ${N} rulări (mediană) — ${base}`);
for (const spec of specs) {
  const [cale, limba] = spec.split('=');
  const rulari = [];
  for (let r = 0; r < N; r++) {
    const ctx = await b.newContext(mobil
      ? { viewport: { width: 390, height: 844 }, deviceScaleFactor: 2, isMobile: true, hasTouch: true }
      : { viewport: { width: 1366, height: 800 } });
    if (limba) await ctx.addInitScript(l => { try { localStorage.setItem('edart.lang', JSON.stringify(l)); } catch (e) {} }, limba);
    const p = await ctx.newPage(), cdp = await ctx.newCDPSession(p);
    await cdp.send('Network.enable');
    if (mobil) {
      await cdp.send('Network.emulateNetworkConditions', { offline: false, latency: 150, downloadThroughput: 1.6 * 1024 * 1024 / 8, uploadThroughput: 750 * 1024 / 8 });
      await cdp.send('Emulation.setCPUThrottlingRate', { rate: 4 });
    }
    const rq = new Map(), probleme = [];
    cdp.on('Network.requestWillBeSent', e => rq.set(e.requestId, { url: e.request.url, tip: e.type, bytes: 0 }));
    cdp.on('Network.loadingFinished', e => { const q = rq.get(e.requestId); if (q) q.bytes = e.encodedDataLength; });
    cdp.on('Network.loadingFailed', e => { const q = rq.get(e.requestId); probleme.push('eșuat: ' + (q && q.url) + ' ' + e.errorText); });
    cdp.on('Network.responseReceived', e => { if (e.response.status >= 400) probleme.push(e.response.status + ' ' + e.response.url); });
    p.on('console', m => { if (m.type() === 'error') probleme.push('console: ' + m.text().slice(0, 120)); });
    p.on('pageerror', e => probleme.push('pageerror: ' + String(e).slice(0, 120)));
    await p.addInitScript(() => {
      window.__v = { fcp: 0, lcp: 0, cls: 0 };
      new PerformanceObserver(l => { for (const e of l.getEntries()) if (e.name === 'first-contentful-paint') window.__v.fcp = e.startTime; }).observe({ type: 'paint', buffered: true });
      new PerformanceObserver(l => { for (const e of l.getEntries()) window.__v.lcp = e.startTime; }).observe({ type: 'largest-contentful-paint', buffered: true });
      new PerformanceObserver(l => { for (const e of l.getEntries()) if (!e.hadRecentInput) window.__v.cls += e.value; }).observe({ type: 'layout-shift', buffered: true });
    });
    await p.goto(base + cale, { waitUntil: 'load', timeout: 90000 });
    await p.waitForTimeout(mobil ? 4500 : 2500);
    const v = await p.evaluate(() => window.__v);
    const toate = [...rq.values()], tip = {};
    for (const q of toate) tip[q.tip] = (tip[q.tip] || 0) + q.bytes;
    rulari.push({ ...v, n: toate.length, bytes: toate.reduce((s, q) => s + q.bytes, 0), tip, probleme, top: toate.sort((x, y) => y.bytes - x.bytes).slice(0, 5) });
    await ctx.close();
  }
  const u = rulari[rulari.length - 1], t = u.tip;
  console.log(`${(cale + (limba ? ' [' + limba + ']' : '')).padEnd(42)} cereri ${String(u.n).padStart(2)}  transfer ${kb(med(rulari.map(x => x.bytes))).padStart(5)} KB`
    + ` (imagini ${kb(t.Image || 0)}, fonturi ${kb(t.Font || 0)}, scripturi ${kb(t.Script || 0)}, date ${kb((t.Fetch || 0) + (t.XHR || 0))})`
    + `  FCP ${med(rulari.map(x => x.fcp)).toFixed(0).padStart(5)} ms  LCP ${med(rulari.map(x => x.lcp)).toFixed(0).padStart(5)} ms  CLS ${med(rulari.map(x => x.cls)).toFixed(3)}`
    + `  probleme ${u.probleme.length}`);
  if (u.probleme.length) console.log('   !', u.probleme.slice(0, 5).join(' | '));
  if (DETAIL) console.log('   top:', u.top.map(q => `${kb(q.bytes)}KB ${q.url.replace(base, '').slice(0, 60)}`).join(' ; '));
}
await b.close();
