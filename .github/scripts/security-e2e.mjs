// Verificări de securitate în Chromium (Playwright), pe un site construit și servit local (de ex. tools/build-site.sh _site --prod
// apoi `python3 -m http.server 8080 -d _site`). Vezi docs/security.md.
//   1) CSP: nicio încălcare pe rute/pagini reprezentative (SPA + statice, mai multe limbi, dialoguri, teme) și politica este EFECTIVĂ:
//      un <style> sau <script> inline este blocat, un atribut style rămâne permis.
//   2) Embed-uri (Facebook / Instagram / YouTube): iframe-urile create la click au sandbox restrictiv, referrerpolicy și loading=lazy.
//   3) Anti-clickjacking (js/pre.js): pe domeniul canonic, pagina încadrată de ALT site se ascunde; pe alte gazde (localhost, previzualizări)
//      și în încadrări din aceeași origine rămâne vizibilă.
// Rulare:  node .github/scripts/security-e2e.mjs http://127.0.0.1:8080/        (cod de ieșire ≠ 0 dacă ceva eșuează)
// Pe un singur calculator, cu alți agenți: flock -w 900 /tmp/pw.lock nice -n 10 node .github/scripts/security-e2e.mjs …
import { chromium } from '../../tools/pw.mjs';
import http from 'node:http';

const base = (process.argv[2] || 'http://127.0.0.1:8080/').replace(/\/?$/, '/');
const B = new URL(base), CANON = 'edart.fediverse.ro', ATTACK = 'attacker.test';
const results = [], notes = [];
// Opțional (depanare): SECTIONS=csp,embed,guard (implicit toate) și ONLY=<regex pe eticheta paginii CSP>
const SEC = new Set((process.env.SECTIONS || 'csp,embed,guard').split(',')), ONLY = process.env.ONLY ? new RegExp(process.env.ONLY) : null;
const ok = (name, cond, extra) => { results.push([!!cond, name + (cond ? '' : '  ← ' + (extra === undefined ? '' : typeof extra === 'string' ? extra : JSON.stringify(extra)))]); };
const note = s => notes.push(s);

const browser = await chromium.launch({ args: ['--no-sandbox', `--host-resolver-rules=MAP ${CANON} 127.0.0.1, MAP ${ATTACK} 127.0.0.1`] });
const STUB = '<!doctype html><meta charset=utf-8><title>stub</title><p>stub';

/* context nou; cererile către terți sunt înlocuite cu o pagină goală (testul nu depinde de rețea și nu contactează nimic) */
async function ctx(o = {}) {
  const c = await browser.newContext({ viewport: { width: o.w || 1280, height: o.h || 900 }, serviceWorkers: 'block' });
  if (o.lang) await c.addInitScript(l => { try { localStorage.setItem('edart.lang', JSON.stringify(l)); } catch (e) { } }, o.lang);
  await c.route(u => !/^(127\.0\.0\.1|edart\.fediverse\.ro|attacker\.test)$/.test(u.hostname), r => r.fulfill({ status: 200, contentType: 'text/html', body: STUB }));
  return c;
}
/* colectează încălcările CSP (eveniment + mesaje de consolă) și erorile de pagină */
async function watch(p) {
  const w = { csp: [], console: [], errors: [] };
  p.on('console', m => { const t = m.text(); if (/Content Security Policy|Refused to (?:apply|load|execute|frame|connect|create|send)/i.test(t)) w.csp.push('console: ' + t.slice(0, 220)); else if (m.type() === 'error') w.console.push(t.slice(0, 160)); });
  p.on('pageerror', e => w.errors.push(String(e.message || e).slice(0, 160)));
  await p.addInitScript(() => { window.__csp = []; document.addEventListener('securitypolicyviolation', e => window.__csp.push(e.violatedDirective + ' ← ' + (e.blockedURI || 'inline') + ' @ ' + (e.sourceFile || '').split('/').pop() + ':' + e.lineNumber)); });
  w.events = () => p.evaluate(() => window.__csp || []).catch(() => []);
  return w;
}
const settle = async p => { await p.waitForTimeout(500); await p.evaluate(async () => { for (let y = 0; y < document.body.scrollHeight; y += 900) { scrollTo(0, y); await new Promise(r => setTimeout(r, 40)); } scrollTo(0, 0); }).catch(() => { }); await p.waitForTimeout(250); };
const closeDialogs = async p => { for (let i = 0; i < 4 && await p.evaluate(() => !!document.querySelector('dialog[open]')); i++) { await p.keyboard.press('Escape'); await p.waitForTimeout(150); } };
const soft = async (name, fn) => { try { await fn(); } catch (e) { note('sărit: ' + name + ' — ' + String(e.message).split('\n')[0]); } };

/* ───────────────────────── 1) CSP ───────────────────────── */
const PAGES = [
  ['SPA /', '', 'ro'], ['SPA #/portofoliu', '#/portofoliu'], ['SPA #/portofoliu/limitata', '#/portofoliu/limitata'], ['SPA #/cursuri', '#/cursuri'], ['SPA #/blog', '#/blog'],
  ['SPA #/blog/fotografii-simple', '#/blog/fotografii-simple'], ['SPA #/social', '#/social'], ['SPA #/social/youtube', '#/social/youtube'], ['SPA #/social/instagram', '#/social/instagram'],
  ['SPA #/social/facebook', '#/social/facebook'], ['SPA #/despre', '#/despre'], ['SPA #/contact', '#/contact'], ['SPA #/cerere', '#/cerere'], ['SPA #/legal', '#/legal'],
  ['SPA #/calitate', '#/calitate'], ['SPA #/negasit (404 în aplicație)', '#/negasit'],
  ['SPA en #/', '', 'en'], ['SPA en #/portofoliu', '#/portofoliu', 'en'], ['SPA ja #/', '', 'ja'], ['SPA ja #/despre', '#/despre', 'ja'], ['SPA yi #/', '', 'yi'], ['SPA yi #/calitate', '#/calitate', 'yi'],
  ['static /portofoliu/', 'portofoliu/'], ['static /lucrare/…/', 'lucrare/melting-ballerina-i1/'], ['static /articole/', 'articole/'], ['static /articol/…/', 'articol/fotografii-simple/'],
  ['static /despre/', 'despre/'], ['static /contact/', 'contact/'], ['static /cerere/', 'cerere/'], ['static /legal/', 'legal/'], ['static /calitate/', 'calitate/'],
  ['static /social/', 'social/'], ['static /social/youtube/', 'social/youtube/'], ['static /404.html', '404.html'],
  ['static /en/', 'en/'], ['static /en/portofoliu/', 'en/portofoliu/'], ['static /fr/despre/', 'fr/despre/'], ['static /ja/', 'ja/'], ['static /ja/lucrare/…/', 'ja/lucrare/melting-ballerina-i1/'],
  ['static /yi/', 'yi/'], ['static /yi/articole/', 'yi/articole/'], ['static /zh/calitate/', 'zh/calitate/']
];
let nCsp = 0;
for (const [label, path, lang] of SEC.has('csp') ? PAGES.filter(x => !ONLY || ONLY.test(x[0])) : []) {
  const c = await ctx({ lang }); const p = await c.newPage(); const w = await watch(p);
  await soft('încărcare ' + label, async () => { await p.goto(base + path, { waitUntil: 'load', timeout: 60000 }); await settle(p); });
  const ev = await w.events(); const all = [...w.csp, ...ev];
  ok('CSP: ' + label + ' — 0 încălcări', all.length === 0, all.slice(0, 4));
  if (w.errors.length) ok('fără excepții JS: ' + label, false, w.errors.slice(0, 3));
  w.console.forEach(t => note(label + ' · eroare de consolă (nu CSP): ' + t));
  nCsp++; await c.close();
}

if (SEC.has('csp')) {
/* interacțiuni care modifică stilul / creează elemente: teme, font, dimensiune, dialoguri, căutare, limbă, lightbox */
{
  const c = await ctx(); const p = await c.newPage(); const w = await watch(p);
  await p.goto(base, { waitUntil: 'load', timeout: 60000 }); await settle(p);
  await soft('dialog Aspect: teme, fonturi, dimensiune, animații', async () => {
    await p.click('#btnAspect');
    for (const v of ['metamorfoza', 'galerie', 'hartie', 'contrast', 'atelier']) await p.check(`input[name=theme][value=${v}]`);
    for (const v of ['serif', 'system', 'verdana']) await p.check(`input[name=font][value=${v}]`);
    await p.$eval('#fsize', el => { el.value = '130'; el.dispatchEvent(new Event('input', { bubbles: true })); el.dispatchEvent(new Event('change', { bubbles: true })); });
    await p.uncheck('#optMotion'); await p.check('#optMotion');
    await closeDialogs(p);
  });
  await soft('căutare', async () => { await p.click('#btnSearch'); await p.fill('#q', 'fractal'); await p.waitForTimeout(400); await closeDialogs(p); });
  await soft('dialog Limbi', async () => { await p.click('#btnLang'); await p.fill('#langQ', 'jap'); await p.waitForTimeout(250); await closeDialogs(p); });
  await soft('fișă de produs + lightbox lucrare', async () => {
    await p.goto(base + '#/portofoliu', { waitUntil: 'load' }); await settle(p);
    await p.click('[data-open]', { timeout: 6000 }); await p.waitForSelector('[data-det]', { timeout: 4000 }); await p.waitForTimeout(300);
    await p.click('[data-det]'); await p.waitForSelector('#dlgLight[open]', { timeout: 4000 }); await p.waitForTimeout(400); await closeDialogs(p);
  });
  await soft('limba din meniu → engleză', async () => {
    await p.goto(base, { waitUntil: 'load' }); await p.click('#btnLang'); await p.click('#langList a[lang=en]');
    await p.waitForFunction(() => document.documentElement.lang === 'en' || /^\/en\//.test(location.pathname), null, { timeout: 8000 }); await settle(p);
  });
  const ev = await w.events(); const all = [...w.csp, ...ev];
  ok('CSP: interacțiuni (teme, font, dimensiune, dialoguri, căutare, limbă, lightbox) — 0 încălcări', all.length === 0, all.slice(0, 5));
  await c.close();
}

/* politica este efectivă (nu doar „fără erori” pentru că nu se aplică) */
{
  const c = await ctx(); const p = await c.newPage(); const w = await watch(p);
  await p.goto(base, { waitUntil: 'load', timeout: 60000 }); await settle(p);
  const meta = await p.evaluate(() => (document.querySelector('meta[http-equiv="Content-Security-Policy"]') || {}).content || '');
  ok('CSP: meta prezent', !!meta);
  ok("CSP: style-src-elem 'self' (fără 'unsafe-inline')", /style-src-elem 'self'(?:;|$)/.test(meta), meta);
  ok("CSP: style-src-attr 'unsafe-inline' (atributele style rămân permise)", /style-src-attr 'unsafe-inline'/.test(meta), meta);
  ok("CSP: rezervă style-src 'self' 'unsafe-inline' (browsere vechi)", /style-src 'self' 'unsafe-inline'/.test(meta), meta);
  const probe = await p.evaluate(() => new Promise(res => {
    const out = []; document.addEventListener('securitypolicyviolation', e => out.push(e.violatedDirective));
    const s = document.createElement('style'); s.textContent = '#__probe{color:red}'; document.head.appendChild(s);
    const d = document.createElement('div'); d.id = '__probe'; d.setAttribute('style', 'color:rgb(1, 2, 3)'); document.body.appendChild(d);
    const sc = document.createElement('script'); sc.textContent = 'window.__x=1'; document.head.appendChild(sc);
    d.style.setProperty('outline', '1px solid red'); // CSSOM: permis
    setTimeout(() => res({ out, color: getComputedStyle(d).color, x: window.__x }), 250);
  }));
  ok("CSP efectivă: <style> inline creat din JS este BLOCAT (style-src-elem)", probe.out.some(x => /^style-src-elem/.test(x)), probe);
  ok('CSP efectivă: <script> inline este blocat (script-src-elem)', probe.out.some(x => /^script-src-elem/.test(x)) && probe.x === undefined, probe);
  ok('CSP efectivă: atributul style="…" funcționează (fără încălcare)', probe.color === 'rgb(1, 2, 3)' && !probe.out.some(x => /^style-src-attr/.test(x)), probe);
  await c.close();
}

}

/* ───────────────────────── 2) embed-uri ───────────────────────── */
const EMB = [
  ['YouTube', '<div id="__t" class="im yt" data-yt="dQw4w9WgXcQ" role="button" tabindex="0">▶</div>', 'iframe[src^="https://www.youtube-nocookie.com/embed/"]', ['allow-scripts', 'allow-same-origin', 'allow-popups', 'allow-popups-to-escape-sandbox', 'allow-presentation']],
  ['Instagram', '<div id="__t" class="im ig" data-embed="Dg9_-_1hqT_" role="button" tabindex="0">⤓</div>', 'iframe[src^="https://www.instagram.com/p/"]', ['allow-scripts', 'allow-same-origin', 'allow-popups', 'allow-popups-to-escape-sandbox']],
  ['Facebook', '<div id="__t" class="im fbp" data-fb="https://www.facebook.com/photo.php?fbid=40711449388469433" role="button" tabindex="0">⤓</div>', 'iframe[src^="https://www.facebook.com/plugins/post.php"]', ['allow-scripts', 'allow-same-origin', 'allow-popups', 'allow-popups-to-escape-sandbox']]
];
const FORBID = ['allow-top-navigation', 'allow-top-navigation-by-user-activation', 'allow-forms', 'allow-modals', 'allow-downloads', 'allow-pointer-lock', 'allow-orientation-lock'];
// Marcajul substituent (data-yt / data-embed / data-fb) este cel pe care îl generează js/app.js pe paginile sociale; îl inserăm direct ca testul să nu depindă de ordinea postărilor.
for (const [name, marker, sel, want] of SEC.has('embed') ? EMB : []) {
  const c = await ctx(); const p = await c.newPage(); const w = await watch(p);
  let a = null;
  await soft('embed ' + name, async () => {
    await p.goto(base + '#/social', { waitUntil: 'load', timeout: 60000 }); await p.waitForTimeout(800);
    await p.evaluate(h => document.body.insertAdjacentHTML('afterbegin', h), marker);
    await p.click('#__t'); await p.waitForSelector(sel, { timeout: 8000 });
    a = await p.$eval(sel, f => ({ sandbox: f.getAttribute('sandbox') || '', rp: f.getAttribute('referrerpolicy'), loading: f.getAttribute('loading'), fs: f.hasAttribute('allowfullscreen'), allow: f.getAttribute('allow') || '', title: f.title }));
  });
  if (!a) { ok('embed ' + name + ': iframe creat la click', false, 'nu s-a putut declanșa (vezi notele)'); await c.close(); continue; }
  const tok = a.sandbox.split(/\s+/);
  ok('embed ' + name + ': sandbox are ' + want.join(', '), want.every(t => tok.includes(t)), a.sandbox);
  ok('embed ' + name + ': sandbox fără ' + FORBID.join('/'), FORBID.every(t => !tok.includes(t)), a.sandbox);
  ok('embed ' + name + ': referrerpolicy=strict-origin-when-cross-origin', a.rp === 'strict-origin-when-cross-origin', a.rp);
  ok('embed ' + name + ': loading=lazy', a.loading === 'lazy', a.loading);
  ok('embed ' + name + ': are titlu', !!a.title);
  if (name === 'YouTube') ok('embed YouTube: allowfullscreen + allow autoplay', a.fs && /autoplay/.test(a.allow), a);
  const ev = await w.events(); ok('embed ' + name + ': 0 încălcări CSP (frame-src permite gazda)', ev.length === 0 && w.csp.length === 0, [...ev, ...w.csp].slice(0, 3));
  await c.close();
}

/* ───────────────────────── 3) anti-clickjacking ───────────────────────── */
const CANON_URL = `http://${CANON}:${B.port || 80}/`, LOCAL_URL = B.origin + '/';
const esc = x => String(x).replace(/&/g, '&amp;').replace(/"/g, '&quot;');
/* „site atacator”: server HTTP real (ca să nu intervină verificările Local Network Access ale Chromium pentru răspunsuri simulate) */
const atk = http.createServer((req, res) => {
  const q = new URL(req.url, 'http://x').searchParams, sb = q.get('sandbox');
  res.setHeader('content-type', 'text/html; charset=utf-8');
  res.end(`<!doctype html><meta charset=utf-8><title>site-momeală</title><h1>Câștigă un premiu! (momeală)</h1><iframe id=v src="${esc(q.get('src'))}" ${sb !== null ? `sandbox="${esc(sb)}"` : ''} style="width:900px;height:600px;border:0"></iframe>`);
}).listen(0, '127.0.0.1');
await new Promise(r => atk.once('listening', r));
const ATK = `http://${ATTACK}:${atk.address().port}/`;
const hiddenIn = f => f.evaluate(() => ({ vis: getComputedStyle(document.documentElement).visibility, display: getComputedStyle(document.documentElement).display, app: (document.querySelector('#app') || {}).childElementCount || 0 })).catch(e => ({ err: String(e).slice(0, 120) }));
const inFrame = (p, src) => p.frames().find(x => x !== p.mainFrame() && x.url().startsWith(src.split('#')[0].replace(/\/$/, '')));
async function framed({ src, sandbox, click, wait = 1800 }) {
  const c = await ctx(); const p = await c.newPage(); const warns = []; p.on('console', m => { if (/anti-clickjacking/.test(m.text())) warns.push(m.text()); });
  await p.goto(ATK + '?src=' + encodeURIComponent(src) + (sandbox !== undefined ? '&sandbox=' + encodeURIComponent(sandbox) : ''), { waitUntil: 'load' }); await p.waitForTimeout(wait);
  const f = inFrame(p, src); const st = f ? await hiddenIn(f) : { err: 'cadrul nu e în pagină (a fost scos?)' };
  if (click) { await p.mouse.click(300, 300); await p.waitForTimeout(1800); }
  const r = { st, warns: warns.length, topUrl: p.url() }; await c.close(); return r;
}
if (SEC.has('guard')) {
  // A) nivel superior pe domeniul canonic → vizibilă, fără avertisment
  const c = await ctx(); const p = await c.newPage(); const warns = []; p.on('console', m => { if (/anti-clickjacking/.test(m.text())) warns.push(m.text()); });
  await p.goto(CANON_URL, { waitUntil: 'load', timeout: 60000 }); await p.waitForTimeout(800);
  const top = await hiddenIn(p.mainFrame());
  ok('anti-clickjacking A: pagina canonică, ca nivel superior, e vizibilă', top.vis === 'visible' && top.display !== 'none' && top.app > 0, top); ok('anti-clickjacking A: fără avertisment', warns.length === 0, warns);
  // D) părinte din aceeași origine (edart-single.html nu are CSP, deci poate găzdui un iframe) → vizibilă
  await p.goto(CANON_URL + 'edart-single.html', { waitUntil: 'load', timeout: 60000 }); await p.waitForTimeout(500);
  await p.evaluate(() => { const f = document.createElement('iframe'); f.src = '/'; f.style.cssText = 'width:900px;height:500px'; document.body.appendChild(f); });
  await p.waitForTimeout(1800); const fd = inFrame(p, CANON_URL); const D1 = fd ? await hiddenIn(fd) : { err: 'cadrul nu s-a încărcat' };
  ok('anti-clickjacking D: încadrată din aceeași origine → vizibilă', D1.vis === 'visible' && D1.display !== 'none' && D1.app > 0, D1);
  await c.close();
  // B) încadrată de alt site, pe domeniul canonic → ascunsă + avertisment
  const B1 = await framed({ src: CANON_URL });
  ok('anti-clickjacking B: încadrată de alt site (domeniul canonic) → ascunsă', B1.st.vis === 'hidden', B1);
  ok('anti-clickjacking B: avertisment explicativ în consolă', B1.warns >= 1, B1);
  // C) sandbox fără same-origin și fără navigare sus (atacator tipic) → ascunsă
  const C1 = await framed({ src: CANON_URL, sandbox: 'allow-scripts allow-forms' });
  ok('anti-clickjacking C: iframe sandbox="allow-scripts allow-forms" → ascunsă', C1.st.vis === 'hidden', C1);
  // E) altă gazdă decât cea canonică (localhost, previzualizări în claude.ai etc.) → vizibilă chiar și într-un iframe străin
  const E1 = await framed({ src: LOCAL_URL });
  ok('anti-clickjacking E: gazdă necanonică (localhost/previzualizare) încadrată de alt site → vizibilă', E1.st.vis === 'visible' && E1.st.display !== 'none' && E1.st.app > 0, E1);
  // F) părintele a permis navigarea ferestrei de sus → este scoasă din cadru
  const F1 = await framed({ src: CANON_URL, sandbox: 'allow-scripts allow-top-navigation' });
  ok('anti-clickjacking F: dacă navigarea sus e permisă, fereastra de sus ajunge pe site-ul real', F1.topUrl.startsWith(CANON_URL), F1);
  // G) gest al utilizatorului în cadru străin → încercare de ieșire din cadru (Chromium cere activare pentru navigarea ferestrei de sus din cadre străine)
  const G1 = await framed({ src: CANON_URL, click: true });
  if (G1.topUrl.startsWith(CANON_URL)) ok('anti-clickjacking G: la primul gest al utilizatorului fereastra de sus ajunge pe site-ul real', true);
  else ok('anti-clickjacking G: la primul gest al utilizatorului fereastra de sus ajunge pe site-ul real', false, G1);
}
atk.close();

await browser.close();
const bad = results.filter(r => !r[0]);
for (const [good, name] of results) console.log((good ? 'ok   ' : 'FAIL ') + name);
for (const n of notes) console.log('nota ' + n);
console.log(`\n${results.length - bad.length}/${results.length} verificări trec (${nCsp} pagini CSP)`);
process.exit(bad.length ? 1 : 0);
