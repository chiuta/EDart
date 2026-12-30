// Colectează TOATE unitățile de text traductibile din aplicația rulată (SPA), în română.
// Rulare: node tools/i18n-collect.mjs [http://localhost:8790/]  → i18n/work/rec-spa.json
import fs from 'node:fs'; import { chromium } from './pw.mjs';
const base = process.argv[2] || 'http://localhost:8790/';
const b = await chromium.launch({ args: ['--no-sandbox'] });
const ctx = await b.newContext({ viewport: { width: 1280, height: 900 }, locale: 'ro-RO', permissions: [] });
const LANGC = process.env.LANG_CHECK || '';
await ctx.addInitScript(l => { window.__I18N_REC = true; try { localStorage.clear(); if (l) localStorage.setItem('edart.lang', JSON.stringify(l)); } catch (e) { } }, LANGC);
const p = await ctx.newPage(); p.setDefaultTimeout(1500); const errs = [];
p.on('pageerror', e => errs.push(e.message)); p.on('dialog', d => d.dismiss().catch(() => { }));
const wait = ms => p.waitForTimeout(ms);
const T = async f => { try { return await f(); } catch (e) { } };
let cur = 'boot'; const mark = async () => { await p.evaluate(l => { const w = window; w.__grp = w.__grp || {}; const r = w.I18N.state.rec; for (const id in r) if (!(id in w.__grp)) w.__grp[id] = l; }, cur).catch(() => { }); };
const go = async (h, ms = 500) => { await mark(); cur = h; await p.goto(base + h); await wait(ms); };
await go('#/', 900);
const D = await p.evaluate(() => ({ cats: window.EDART.categories.map(c => c.id), items: window.EDART.items.map(i => ({ id: i.id, cat: i.cat, cc: !!i.canvasChoice })), posts: window.EDART.posts.map(x => x.id) }));
for (let y = 0; y < 6; y++) { await p.evaluate(() => window.scrollBy(0, 1200)); await wait(250); }
/* teme alternative (galerie, hârtie, contrast): prima pagină are alt hero (pageHome în loc de pageHomeAtelier). Tema se schimbă fără reîncărcare, ca înregistrarea să rămână. */
await go('#/portofoliu', 400);
await p.evaluate(() => { document.documentElement.dataset.theme = 'galerie'; });
await go('#/', 900); for (let y = 0; y < 6; y++) { await p.evaluate(() => window.scrollBy(0, 1200)); await wait(250); }
await go('#/portofoliu', 400);
await p.evaluate(() => { document.documentElement.dataset.theme = 'atelier'; });
for (const h of ['#/portofoliu', ...D.cats.map(c => '#/portofoliu/' + c), '#/expozitii', '#/cursuri', '#/blog', ...D.posts.map(x => '#/blog/' + x), '#/despre', '#/contact', '#/legal', '#/nu-exista']) { await go(h, 700); for (let y = 0; y < 3; y++) { await p.evaluate(() => window.scrollBy(0, 1500)); await wait(120); } }
await go('#/calitate', 1700);
for (const h of ['#/social', '#/social/facebook', '#/social/instagram', '#/social/youtube']) { await go(h, 2200); for (let y = 0; y < 3; y++) { await p.evaluate(() => window.scrollBy(0, 2500)); await wait(250); } const mb = p.locator('#moreSoc'); if (await mb.count()) await mb.click().catch(() => { }); await wait(200); }
// cerere de ofertă cu produse
const cart = []; const seenCat = {}; for (const it of D.items) { if (cart.length < 6 && (!seenCat[it.cat] || it.cc)) { seenCat[it.cat] = 1; cart.push({ id: it.id, oi: 0, cotton: it.cc, q: it.cc ? 6 : 2, extra: it.cat === 'ceasuri' ? 'Ana' : '' }); } }
/* cererea goală aici; cererea cu produse mai jos, într-o pagină nouă (aplicația citește coșul din localStorage doar la pornire, deci un coș pus după încărcare nu se vede) */
await go('#/cerere', 600); await go('#/portofoliu/limitata', 600); await go('#/cerere', 400);
// slideshow + panou de cumpărare pentru câte un produs din fiecare categorie
const firstOf = {}; D.items.forEach(i => { if (!firstOf[i.cat]) firstOf[i.cat] = i; });
const extraCc = D.items.find(i => i.cc);
for (const it of [...Object.values(firstOf), extraCc].filter(Boolean)) {
  await go('#/portofoliu/' + it.cat, 500);
  const o = p.locator('[data-open="' + it.id + '"]').first(); if (!(await o.count())) continue;
  await o.scrollIntoViewIfNeeded().catch(() => { }); await o.click({ force: true }).catch(() => { }); await wait(500);
  if (!(await p.locator('.viewer.ss').count())) continue;
  const q = p.locator('.ssq'); if (await q.count()) { await T(() => q.fill('12')); }
  const c2 = p.locator('.ssc2'); if (await c2.count()) await c2.check().catch(() => { });
  const ad = p.locator('.ssadd'); if (await ad.count()) await ad.click().catch(() => { });
  if (it === Object.values(firstOf)[0]) {
    for (const sel of ['[data-ss=gal]', '[data-ss=gal]', '[data-ss=share]', '[data-ss=sh][data-n="Copiază linkul"]', '[data-ss=shclose]', '[data-ss=play]', '[data-ss=play]', '[data-ss=snd]', '[data-ss=snd]', '[data-ss=say]', '[data-ss=say]', '[data-ss=zin]', '[data-ss=zin]', '[data-ss=zreset]', '[data-ss=next]']) { const e = p.locator('.viewer.ss ' + sel).first(); if (await e.count()) { await e.click({ force: true }).catch(() => { }); await wait(150); } }
  }
  const det = p.locator('[data-det]'); if (await det.count()) { await det.click().catch(() => { }); await wait(500); const lc = p.locator('#lc'); if (await lc.count()) await lc.check().catch(() => { }); const lq = p.locator('#lq'); if (await lq.count()) await T(() => lq.fill('7')); const lad = p.locator('#lad'); if (await lad.count()) await lad.click().catch(() => { }); await wait(200); await p.keyboard.press('Escape'); await wait(150); }
  await p.keyboard.press('Escape'); await wait(150);
}
// slideshow din imagini de pe social + articol
await go('#/social/facebook', 2000); const g1 = p.locator('.gimg').first(); if (await g1.count()) { await g1.click({ force: true }).catch(() => { }); await wait(500); for (const sel of ['[data-ss=share]', '[data-ss=shclose]', '[data-ss=gal]']) { const e = p.locator('.viewer.ss ' + sel).first(); if (await e.count()) { await e.click({ force: true }).catch(() => { }); await wait(150); } } await p.keyboard.press('Escape'); await wait(100); }
const sh = p.locator('[data-sharep]').first(); if (await sh.count()) { await sh.click().catch(() => { }); await wait(200); }
await go('#/blog/' + D.posts[0], 1500); const rd = p.locator('[data-read]').first(); if (await rd.count()) { await rd.click().catch(() => { }); await wait(300); await rd.click().catch(() => { }); }
const ps = p.locator('#pgShare'); if (await ps.count()) { await ps.click().catch(() => { }); await wait(200); }
// căutare, aspect, limbă, actualizări
for (const q of ['a', 'balerin', 'zzzzzzz', 'cana']) { await T(() => p.locator('#btnSearch').click()); await T(() => p.locator('#q').fill(q)); await wait(250); await p.keyboard.press('Escape'); }
await T(() => p.locator('#btnAspect').click()); await wait(400); const rb = p.locator('#btnRefresh');
/* verificarea de actualizări are trei rezultate cu mesaje diferite (toast): „Ești la zi.” (prima verificare), „Există o versiune nouă …” + „Reîncarcă” (un fișier s-a schimbat),
   „Nu pot verifica acum …” (cerere eșuată). Reîmprospătarea automată se oprește întâi: altfel pagina s-ar reîncărca la a doua verificare și colectarea s-ar pierde. */
if (await rb.count()) {
  const oa = p.locator('#optAuto'); if (await oa.count()) await T(() => oa.uncheck());
  await T(() => rb.click()); await wait(1200);
  await p.route('**/js/data.js*', r => r.fulfill({ status: 200, contentType: 'application/javascript', body: '/* schimbat */' }));
  await T(() => rb.click()); await wait(1200); await p.unroute('**/js/data.js*');
  await p.route('**/css/style.css*', r => r.abort());
  await T(() => rb.click()); await wait(1200); await p.unroute('**/css/style.css*');
}
await p.keyboard.press('Escape');
/* modul de editare al proprietarului (#/social/edit): bara, butoanele „Ascunde / Ascunsă”, copierea listei (în browserul fără clipboard apare prompt()) */
await go('#/social/edit', 1800); { const hb = p.locator('[data-hide]').first(); if (await hb.count()) { await T(() => hb.click()); await wait(150); await T(() => hb.click()); await wait(150); } const hc = p.locator('#hidCopy'); if (await hc.count()) { await T(() => hc.click()); await wait(500); } }
await T(() => p.locator('#btnLang').click()); await wait(200); await p.keyboard.press('Escape');
// meniu mobil
await p.setViewportSize({ width: 390, height: 800 }); await go('#/', 600); await T(() => p.locator('#btnMenu').click()); await wait(200);
cur = 'chrome-menu'; await mark();
const rec = await p.evaluate(() => window.I18N.state.rec); const grp = await p.evaluate(() => window.__grp);
/* cererea de ofertă cu produse: pagină nouă, cu coșul deja în localStorage la încărcare (tabelul, totalul, butoanele „Copiază textul” / „Golește”) */
const ctx2 = await b.newContext({ viewport: { width: 1280, height: 900 }, locale: 'ro-RO', permissions: [] });
await ctx2.addInitScript(a => { window.__I18N_REC = true; try { localStorage.clear(); if (a.l) localStorage.setItem('edart.lang', JSON.stringify(a.l)); localStorage.setItem('edart.cart', JSON.stringify(a.cart)); } catch (e) { } }, { l: LANGC, cart });
const q = await ctx2.newPage(); q.setDefaultTimeout(1500); q.on('pageerror', e => errs.push(e.message)); q.on('dialog', d => d.accept().catch(() => { }));
await q.goto(base + '#/cerere'); await q.waitForTimeout(900);
for (const sel of ['#copyCart', '#clearCart']) { const e = q.locator(sel); if (await e.count()) { await e.click().catch(() => { }); await q.waitForTimeout(300); } }
const rec2 = await q.evaluate(() => window.I18N.state.rec).catch(() => ({}));
for (const id in rec2) { if (rec[id]) rec[id].n += rec2[id].n; else { rec[id] = rec2[id]; grp[id] = '#/cerere'; } }
fs.mkdirSync('i18n/work', { recursive: true }); fs.writeFileSync('i18n/work/rec-spa' + (LANGC ? '-' + LANGC : '') + '.json', JSON.stringify({ rec, grp }));
console.log('unități SPA:', Object.keys(rec).length, '| erori pagină:', errs.length, errs.slice(0, 3));
await b.close();
