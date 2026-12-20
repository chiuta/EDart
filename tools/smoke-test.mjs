#!/usr/bin/env node
/* smoke-test — verificări de fum în browser (Playwright) pentru două lucruri care nu se văd în link-check:
     single : varianta într-un singur fișier (edart-single.html) — se deschide fără erori de consolă, arată pagina de start,
              navighează portofoliu / o lucrare / blog / cerere / legal și raportează orice cerere către alte domenii;
     404    : 404.html servit ca pe GitHub Pages (status 404, la orice adâncime): CSS/JS/imagini se încarcă, noindex, linkurile de ieșire merg;
     spa    : aplicația română de la rădăcină (#/…): parcurge rutele, forțează încărcarea imaginilor și verifică DOM-ul randat — imagini rupte,
              răspunsuri locale ≥ 400, linkuri interne (fetch HEAD) și rute #/ din pagini (se deschid și nu duc la „Pagină negăsită»).
   Folosire:  tools/build-site.sh /tmp/site && node tools/smoke-test.mjs /tmp/site [single|404|spa|all] [--file dist/edart-single.html]
              (un singur Chromium, câteva zeci de secunde; pe o mașină partajată rulați-l sub încuietoarea de browsere a mediului)
   Pornește singur un server static (127.0.0.1, port liber) care imită GitHub Pages: director → index.html, lipsă → 404.html cu status 404.
   Cereri externe: sunt interceptate și înlocuite cu un răspuns gol (nu iese nimic pe rețea); sunt doar numărate și raportate.
   Cod de ieșire: 0 = totul trecut; 1 = cel puțin o verificare eșuată. */
import fs from 'node:fs';
import path from 'node:path';
import http from 'node:http';
/* Playwright: mai întâi shim-ul local tools/pw.mjs (ignorat de git, ca la celelalte teste), apoi pachetul „playwright” (în CI: npm i playwright) */
let chromium; try { ({ chromium } = await import('./pw.mjs')); } catch (e) { ({ chromium } = await import('playwright')); }

const args = process.argv.slice(2);
let fileArg = ''; { const i = args.indexOf('--file'); if (i >= 0) fileArg = args[i + 1]; }
const positional = args.filter((a, i) => !a.startsWith('--') && args[i - 1] !== '--file');
const ROOT = path.resolve(positional[0] || '_site'), WHAT = ['single', '404', 'spa', 'all'].includes(positional[1]) ? positional[1] : 'all';
if (!fs.existsSync(path.join(ROOT, '404.html'))) { console.error('nu pare un site construit: ' + ROOT); process.exit(2); }

const MIME = { '.html': 'text/html; charset=utf-8', '.css': 'text/css; charset=utf-8', '.js': 'text/javascript; charset=utf-8', '.json': 'application/json', '.webmanifest': 'application/manifest+json', '.svg': 'image/svg+xml', '.png': 'image/png', '.jpg': 'image/jpeg', '.jpeg': 'image/jpeg', '.webp': 'image/webp', '.woff2': 'font/woff2', '.ttf': 'font/ttf', '.xml': 'application/xml', '.txt': 'text/plain; charset=utf-8', '.ico': 'image/x-icon' };
function serve(root) {
  return new Promise(res => {
    const srv = http.createServer((rq, rs) => {
      let p; try { p = decodeURIComponent(new URL(rq.url, 'http://x').pathname); } catch (e) { p = '/'; }
      let f = path.join(root, p);
      if (!f.startsWith(root)) { rs.writeHead(403).end(); return; }
      let st = null; try { st = fs.statSync(f); } catch (e) { }
      if (st && st.isDirectory()) {
        if (!p.endsWith('/')) { rs.writeHead(301, { Location: p + '/' }).end(); return; }
        f = path.join(f, 'index.html'); try { st = fs.statSync(f); } catch (e) { st = null; }
      }
      if (st && st.isFile()) { rs.writeHead(200, { 'Content-Type': MIME[path.extname(f).toLowerCase()] || 'application/octet-stream' }); fs.createReadStream(f).pipe(rs); return; }
      rs.writeHead(404, { 'Content-Type': MIME['.html'] }); fs.createReadStream(path.join(root, '404.html')).pipe(rs);   // ca pe GitHub Pages
    });
    srv.listen(0, '127.0.0.1', () => res({ srv, base: 'http://127.0.0.1:' + srv.address().port }));
  });
}

const results = [];
const ok = (name, cond, extra) => { results.push([!!cond, name, extra]); };
const IGNORE_CONSOLE = [];            // modele de mesaje de consolă ignorate (niciunul deocamdată)

/* fileVariant: fișierul deschis din disc nu are alături media/ și pictogramele: lipsa lor (ERR_FILE_NOT_FOUND) este așteptată și doar se numără */
async function watch(page, bag, localHosts, fileVariant) {
  const expected = u => fileVariant && /^file:/.test(u) && /\/(?:media\/|icon-\d+\.png)/.test(u);
  page.on('console', m => { const t = m.type(); if (t === 'error' || t === 'warning') { const x = m.text(), lu = m.location().url || ''; if (expected(lu) && /ERR_FILE_NOT_FOUND/.test(x)) { bag.expectedMissing++; return; } if (!IGNORE_CONSOLE.some(r => r.test(x))) bag.console.push(t + ': ' + x.slice(0, 220) + (lu ? ' @' + lu.slice(0, 80) : '')); } });
  page.on('pageerror', e => bag.console.push('pageerror: ' + String(e.message).slice(0, 220)));
  page.on('requestfailed', r => { const u = r.url(); if (u.startsWith('data:')) return; if (expected(u)) { bag.missing.add(u.replace(/^.*\/dist\//, '')); return; } bag.failed.push(r.method() + ' ' + u.slice(0, 120) + ' — ' + (r.failure() || {}).errorText); });
  await page.route('**/*', route => {
    const u = route.request().url();
    if (/^(?:data:|blob:|about:)/.test(u)) return route.continue();
    let h = ''; try { h = new URL(u).host; } catch (e) { }
    if (u.startsWith('file:') || localHosts.includes(h)) { bag.local++; return route.continue(); }
    bag.ext.push({ url: u, type: route.request().resourceType() });
    return route.fulfill({ status: 200, contentType: 'text/plain', body: '' });
  });
}
const settle = p => p.waitForTimeout(500);
async function h1(page) { return page.evaluate(() => { const e = document.querySelector('main#app h1, main h1, #app h1'); return e ? e.textContent.trim().replace(/\s+/g, ' ') : ''; }); }

async function testSingle(browser, base) {
  console.log('\n== edart-single.html ==');
  const variants = [['din site (HTTP) ' + base + '/edart-single.html', base + '/edart-single.html', [base.replace('http://', '')]]];
  const local = fileArg ? path.resolve(fileArg) : path.join(path.dirname(new URL(import.meta.url).pathname), '..', 'dist', 'edart-single.html');
  if (fs.existsSync(local)) variants.push(['fișier local (file://), ca descărcat', 'file://' + local, []]);
  for (const [label, url, hosts] of variants) {
    console.log('\n-- ' + label);
    const ctx = await browser.newContext({ viewport: { width: 1280, height: 900 } }), page = await ctx.newPage();
    const bag = { console: [], failed: [], ext: [], local: 0, expectedMissing: 0, missing: new Set() }; await watch(page, bag, hosts, /^file:/.test(url));
    await page.goto(url, { waitUntil: 'load' }); await page.waitForTimeout(1500);
    const t0 = await page.title(), h0 = await h1(page);
    ok(label + ': titlul paginii', /artED/.test(t0), t0);
    ok(label + ': pagina de start are titlu H1 „Eugen Demetercă”', /Eugen/.test(h0) && !!(await page.$('.hero')), h0);
    ok(label + ': meniul principal este populat', (await page.$$('#nav a')).length >= 4);
    const steps = [];
    const go = async (hash, test, name) => { await page.evaluate(h => { location.hash = h; }, hash); await page.waitForTimeout(700); const heading = await h1(page); let good = false, why = ''; try { good = await test(heading); } catch (e) { why = String(e.message).slice(0, 100); } ok(label + ': ' + name + ' (' + hash + ')', good, heading || why); steps.push([hash, heading]); };
    await go('#/portofoliu', () => page.$('.grid .card, .card'), 'portofoliu');
    await go('#/portofoliu/limitata', async () => !!(await page.$('.card')), 'categorie');
    /* o lucrare: click pe prima carte → dialog / vizualizator */
    await page.waitForSelector('main .card .pick, main .card [data-open]', { timeout: 4000 }).catch(() => { });
    const card = await page.$('main .card .pick, main .card [data-open]');
    if (card) { await card.click().catch(() => { }); await page.waitForTimeout(900); const opened = await page.evaluate(() => !!document.querySelector('dialog[open], .viewer, .ss, #dlgLight[open]') || /lucrare|portofoliu/.test(location.hash)); ok(label + ': deschiderea unei lucrări', opened, await page.evaluate(() => location.hash)); await page.keyboard.press('Escape'); await page.waitForTimeout(300); }
    else ok(label + ': deschiderea unei lucrări (card găsit)', false);
    await go('#/blog', async () => !!(await page.$('main a[href^="#/blog/"]')), 'blog (listă)');
    const post = await page.$('main a[href^="#/blog/"]'); if (post) { await post.click(); await page.waitForTimeout(900); const hh = await h1(page); ok(label + ': un articol', /^#\/blog\//.test(await page.evaluate(() => location.hash)) && hh.length > 5, hh); }
    await go('#/cerere', async h => /Cerere/i.test(h) && !!(await page.$('main a[href="#/portofoliu"], main table')), 'cerere (coș gol: trimitere la portofoliu)');
    await go('#/legal', h => /onfiden|egal|ookie/i.test(h), 'legal');
    await go('#/inexistent-' + Date.now(), h => /negăsit|Pagină/i.test(h), 'rută necunoscută → pagină „negăsită” (nu eroare)');
    await go('#/', () => page.$('.hero'), 'înapoi la start');
    await settle(page);
    const bySite = {}; for (const e of bag.ext) { const h = new URL(e.url).host; (bySite[h] = bySite[h] || { n: 0, types: new Set(), ex: e.url }).n++; bySite[h].types.add(e.type); }
    ok(label + ': fără erori/avertismente de consolă', bag.console.length === 0, bag.console.slice(0, 5));
    ok(label + ': fără cereri eșuate (în afara celor externe interceptate)', bag.failed.length === 0, bag.failed.slice(0, 5));
    if (bag.missing.size) console.log('   fișiere locale lipsă (așteptat pentru fișierul deschis din disc, fără media/ alături): ' + bag.missing.size + ' · ex. ' + [...bag.missing].slice(0, 4).join(', '));
    console.log('   cereri locale: ' + bag.local + ' · cereri către alte domenii: ' + bag.ext.length + (bag.ext.length ? ' → ' + Object.entries(bySite).map(([h, v]) => h + ' ×' + v.n + ' (' + [...v.types].join(',') + ') ex. ' + v.ex.slice(0, 90)).join(' | ') : ''));
    for (const m of bag.console.slice(0, 8)) console.log('   consolă: ' + m);
    for (const f of bag.failed.slice(0, 5)) console.log('   eșuat: ' + f);
    /* ce domenii externe sunt așteptate? Nicio cerere automată: imaginile vin din media/ sau din coperți generate; edart.ro doar dacă vizitatorul activează opțiunea */
    ok(label + ': nicio cerere neașteptată către terți la navigarea de bază', bag.ext.length === 0 || bag.ext.every(e => /\/\/edart\.ro\//.test(e.url) && e.type === 'image'), bag.ext.slice(0, 5).map(e => e.url.slice(0, 100)));
    await ctx.close();
  }
}

async function test404(browser, base) {
  console.log('\n== 404.html la adâncimi diferite ==');
  const cases = ['/nu-exista', '/nu-exista/', '/ja/nu-exista/', '/articol/x/y/z/', '/lucrare/inexistent-i999/', '/en/portofoliu/nu-exista/'];
  for (const p of cases) {
    const ctx = await browser.newContext({ viewport: { width: 1280, height: 900 } }), page = await ctx.newPage();
    const bag = { console: [], failed: [], ext: [], local: 0, expectedMissing: 0, missing: new Set() }; await watch(page, bag, [base.replace('http://', '')], false);
    const sheets = [], bad = [];
    page.on('response', r => { const u = r.url(); if (/\.(css|js|png|svg|woff2|webmanifest)(\?|$)/.test(u) && r.status() >= 400) bad.push(r.status() + ' ' + u.replace(base, '')); });
    const resp = await page.goto(base + p, { waitUntil: 'load' }); await page.waitForTimeout(1200);
    const L = 'GET ' + p, lg = (/^\/([a-z]{2,3})\//.exec(p) || [])[1] || '', pre = lg ? '/' + lg : '', PF = { en: /Portfolio/, ja: /ポートフォリオ/ }[lg] || /Portofoliu/; /* 404.html este localizat după prefixul adresei (m13) */
    ok(L + ': status HTTP 404', resp.status() === 404, resp.status());
    const info = await page.evaluate(() => ({
      base: document.baseURI, title: document.title, robots: (document.querySelector('meta[name=robots]') || {}).content || '',
      h1: ((document.querySelector('main h1') || {}).textContent || '').trim(), css: document.styleSheets.length,
      btn: (() => { const b = document.querySelector('main .btn'); return b ? getComputedStyle(b).borderTopLeftRadius + '|' + getComputedStyle(b).backgroundColor : ''; })(),
      nav: document.querySelectorAll('#nav a').length, logo: (() => { const i = document.querySelector('.brand img'); return i ? i.naturalWidth : -1; })(),
      links: [...document.querySelectorAll('main a[href]')].map(a => a.getAttribute('href') + ' → ' + a.href),
    }));
    ok(L + ': <base> = rădăcina site-ului', info.base === base + '/', info.base);
    ok(L + ': noindex', /noindex/.test(info.robots), info.robots);
    ok(L + ': titlul și H1 „Pagină negăsită”' + (lg ? ' în limba ' + lg + ' (nu în română)' : ''), lg ? (info.title && info.h1 && !/negăsită/i.test(info.title + info.h1)) : (/negăsită/i.test(info.title) && /negăsită/i.test(info.h1)), info.title + ' | ' + info.h1);
    ok(L + ': CSS aplicat (stil pe butoane, foaie de stil încărcată)', info.css >= 1 && info.btn !== '' && !/^0px\|rgba\(0, 0, 0, 0\)$/.test(info.btn), info.btn);
    ok(L + ': JS rulează (meniu populat)', info.nav >= 4, info.nav);
    ok(L + ': sigla se încarcă', info.logo > 0, info.logo);
    ok(L + ': nicio resursă locală cu status ≥ 400', bad.length === 0, bad.slice(0, 5));
    ok(L + ': fără erori de consolă (în afară de cele 404 ale paginii cerute)', bag.console.filter(m => !/Failed to load resource: the server responded with a status of 404/.test(m)).length === 0, bag.console.slice(0, 4));
    ok(L + ': linkurile din conținut duc la rădăcină (nu relativ la adâncime)', info.links.length >= 2 && info.links.every(l => l.split(' → ')[1].startsWith(base + '/')), info.links);
    /* click pe „Înapoi acasă” și pe „Portofoliu”, întoarcere */
    await page.click('main a.btn >> nth=0'); await page.waitForTimeout(900);
    const home = await page.evaluate(() => location.pathname + location.hash);
    ok(L + ': „Înapoi acasă” → ' + (pre || '') + '/', home === pre + '/' || home === pre + '/#/', home);
    await page.goto(base + p, { waitUntil: 'load' }); await page.waitForTimeout(700);
    await page.click('main a.btn >> nth=1'); await page.waitForTimeout(900);
    const pf = await page.evaluate(() => ({ p: location.pathname, h: ((document.querySelector('main h1') || {}).textContent || '').trim() }));
    ok(L + ': „Portofoliu” → ' + pre + '/portofoliu/', pf.p === pre + '/portofoliu/' && PF.test(pf.h), pf);
    /* linkul „Sari la conținut” (și el sub <base>) */
    await page.goto(base + p, { waitUntil: 'load' }); await page.waitForTimeout(600);
    await page.evaluate(() => document.querySelector('a.skip').focus()); await Promise.all([page.waitForNavigation({ timeout: 2500 }).catch(() => { }), page.keyboard.press('Enter')]); await page.waitForTimeout(500);
    const sk = await page.evaluate(() => ({ p: location.pathname + location.hash, a: document.activeElement.tagName + '#' + document.activeElement.id }));
    ok(L + ': „Sari la conținut” rămâne pe o pagină 404 și mută focusul în <main>', /404|nu-exista|inexistent|x\/y\/z/.test(sk.p) && sk.a === 'MAIN#app', sk);
    /* linkurile din subsol (limbile) */
    await page.goto(base + p, { waitUntil: 'load' }); await page.waitForTimeout(600);
    const langs = await page.evaluate(() => [...document.querySelectorAll('#lgFoot a')].map(a => a.href));
    ok(L + ': lista de limbi din subsol (≥ 20 linkuri către rădăcină)', langs.length >= 20 && langs.every(h => h.startsWith(base + '/')), langs.length);
    await ctx.close();
  }
}


async function testSpa(browser, base) {
  console.log('\n== SPA: rute, imagini și linkuri randate ==');
  const ctx = await browser.newContext({ viewport: { width: 1280, height: 900 } }), page = await ctx.newPage();
  const bag = { console: [], failed: [], ext: [], local: 0, expectedMissing: 0, missing: new Set() }; await watch(page, bag, [base.replace('http://', '')], false);
  const bad = []; page.on('response', r => { const u = r.url(); if (u.startsWith(base) && r.status() >= 400) bad.push(r.status() + ' ' + u.replace(base, '')); });
  await page.goto(base + '/', { waitUntil: 'load' }); await page.waitForTimeout(1500);
  const meta = await page.evaluate(() => ({ cats: (window.EDART.categories || []).map(c => c.id), posts: (window.EDART.posts || []).map(p => p.id) }));
  const routes = ['#/', '#/portofoliu', ...meta.cats.map(c => '#/portofoliu/' + c), '#/cursuri', '#/blog', ...meta.posts.map(p => '#/blog/' + p), '#/social', '#/social/instagram', '#/social/facebook', '#/social/youtube', '#/despre', '#/contact', '#/cerere', '#/legal', '#/calitate'];
  const seenHash = new Set(routes), more = new Set(), checkedHref = new Map();
  let nImg = 0, nHref = 0;
  const visit = async (h) => {
    await page.evaluate(x => { location.hash = x; }, h); await page.waitForTimeout(h.startsWith('#/social') ? 1800 : 900);
    await page.evaluate(() => { document.querySelectorAll('img[loading=lazy]').forEach(i => { i.loading = 'eager'; }); });
    await page.evaluate(() => Promise.race([Promise.all([...document.images].map(i => i.complete ? 0 : new Promise(r => { i.addEventListener('load', r, { once: true }); i.addEventListener('error', r, { once: true }); }))), new Promise(r => setTimeout(r, 3500))]));
    const r = await page.evaluate(() => {
      const imgs = [...document.images].filter(i => !/^data:/.test(i.currentSrc || i.src));
      return {
        h1: ((document.querySelector('main h1') || {}).textContent || '').trim().replace(/\s+/g, ' '), nImg: imgs.length,
        broken: imgs.filter(i => i.complete && i.naturalWidth === 0).map(i => (i.getAttribute('src') || '').slice(0, 90)),
        hrefs: [...new Set([...document.querySelectorAll('main a[href], footer a[href], header a[href]')].map(a => a.href))],
        hashes: [...new Set([...document.querySelectorAll('a[href^="#/"]')].map(a => a.getAttribute('href')))],
      };
    });
    return r;
  };
  for (const h of routes) {
    const r = await visit(h); nImg += r.nImg;
    ok('SPA ' + h + ': pagina se randează (H1: „' + r.h1.slice(0, 40) + '”)', r.h1.length > 0 && !/negăsit/i.test(r.h1), r.h1);
    ok('SPA ' + h + ': imagini încărcate (' + r.nImg + ')', r.broken.length === 0, r.broken.slice(0, 4));
    for (const a of r.hashes) if (!seenHash.has(a)) more.add(a);
    for (const u of r.hrefs) { const x = new URL(u); if (x.origin === base && !checkedHref.has(x.pathname + x.search)) checkedHref.set(x.pathname + x.search, h); }
  }
  /* linkurile #/ găsite în pagini și neparcurse încă */
  for (const h of [...more].slice(0, 40)) { const r = await visit(h); ok('SPA link ' + h + ': duce la o pagină existentă („' + r.h1.slice(0, 30) + '”)', r.h1.length > 0 && !/negăsit/i.test(r.h1), r.h1); }
  /* linkuri interne reale (pagini statice, fișiere): HEAD pe serverul de test */
  const list = [...checkedHref.keys()].slice(0, 400); nHref = list.length;
  const st = await page.evaluate(async ls => { const out = []; for (const p of ls) { try { const r = await fetch(p, { method: 'HEAD' }); if (r.status >= 400) out.push(r.status + ' ' + p); } catch (e) { out.push('ERR ' + p); } } return out; }, list);
  ok('SPA: ' + nHref + ' linkuri interne distincte din paginile randate răspund < 400', st.length === 0, st.slice(0, 6));
  ok('SPA: nicio resursă locală cu status ≥ 400 pe tot parcursul (' + nImg + ' imagini vizitate)', bad.length === 0, bad.slice(0, 6));
  ok('SPA: fără erori/avertismente de consolă', bag.console.length === 0, bag.console.slice(0, 5));
  ok('SPA: nicio cerere către alte domenii', bag.ext.length === 0, bag.ext.slice(0, 5).map(e => e.url.slice(0, 100)));
  console.log('   rute vizitate: ' + (routes.length + Math.min(40, more.size)) + ' · imagini: ' + nImg + ' · linkuri interne verificate: ' + nHref + ' · cereri locale: ' + bag.local);
  await ctx.close();
}

const { srv, base } = await serve(ROOT);
const browser = await chromium.launch({ args: ['--no-sandbox'] });
try {
  if (WHAT === 'single' || WHAT === 'all') await testSingle(browser, base);
  if (WHAT === '404' || WHAT === 'all') await test404(browser, base);
  if (WHAT === 'spa' || WHAT === 'all') await testSpa(browser, base);
} finally { await browser.close(); srv.close(); }
console.log('');
let bad = 0;
for (const [good, name, extra] of results) { if (!good) bad++; console.log((good ? '  ✓ ' : '  ✗ ') + name + (good ? '' : '   ← ' + (typeof extra === 'string' ? extra : JSON.stringify(extra)))); }
console.log('\n' + (results.length - bad) + '/' + results.length + ' verificări trecute' + (bad ? ', ' + bad + ' eșuate' : ''));
process.exitCode = bad ? 1 : 0;
