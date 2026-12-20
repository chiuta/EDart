#!/usr/bin/env node
/* Verificare SEO statică (fără browser) a site-ului construit.
   Folosire:   node tools/seo-check.mjs <director_site> [--json] [--examples=N]
   Exemplu:    tools/build-site.sh /tmp/site && node tools/seo-check.mjs /tmp/site
   Cod de ieșire: 0 = fără erori (avertismentele nu contează), 1 = cel puțin o eroare, 2 = folosire greșită.
   Ce verifică (cod → explicație în docs/seo.md): exact un <h1>, canonical autoreferențial, hreflang reciproc și cu ținte existente,
   JSON-LD parsabil și coerent (Offer/BreadcrumbList), <html lang> BCP-47, <title>/description (50–165 de caractere, unice în aceeași limbă),
   fără „căni/tricouri/ceasuri” în meta/JSON-LD, imagini cu alt, noindex pe 404 și pe varianta single-file, sitemap ⇄ pagini, robots.txt. */
import fs from 'node:fs'; import path from 'node:path'; import vm from 'node:vm'; import { createRequire } from 'node:module'; import { fileURLToPath } from 'node:url';

const T0 = Date.now();
const argv = process.argv.slice(2);
const dir = path.resolve(argv.find(a => !a.startsWith('--')) || '_site');
const JSON_OUT = argv.includes('--json');
const EX = +((argv.find(a => a.startsWith('--examples=')) || '--examples=4').split('=')[1]) || 4;
if (!fs.existsSync(path.join(dir, 'index.html'))) { console.error('seo-check: nu există ' + path.join(dir, 'index.html') + ' (folosire: node tools/seo-check.mjs <director_site>)'); process.exit(2); }
const REPO = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');

/* ---------- rezultate ---------- */
const R = new Map(); // cod → { sev, n, ex[] }
const NAMES = {};
function add(sev, code, where, msg) { let r = R.get(code); if (!r) R.set(code, r = { sev, n: 0, ex: [] }); r.n++; if (r.ex.length < EX) r.ex.push(where + (msg ? ' — ' + msg : '')); }
const err = (c, w, m) => add('error', c, w, m), warn = (c, w, m) => add('warn', c, w, m);

/* ---------- utilitare ---------- */
const unesc = s => String(s).replace(/&lt;/g, '<').replace(/&gt;/g, '>').replace(/&quot;/g, '"').replace(/&#0?39;/g, "'").replace(/&#x27;/gi, "'").replace(/&nbsp;/g, ' ').replace(/&amp;/g, '&');
const attrRe = {}; const attr = (tag, n) => { const re = attrRe[n] || (attrRe[n] = new RegExp('(?:^|\\s)' + n + '\\s*=\\s*(?:"([^"]*)"|\'([^\']*)\')', 'i')); const m = re.exec(tag); return m ? (m[1] !== undefined ? m[1] : m[2]) : null; };
const CJK = /[\u3040-\u30FF\u3400-\u9FFF\uAC00-\uD7AF]/g;
const isCJK = t => (String(t).match(CJK) || []).length > String(t).length * 0.3;
const CJKL = new Set(['ja', 'ko', 'zh']);
const BAD = /(?<![\p{L}])(?:căni|cană|cănile|cănilor|cănii|tricou|tricouri|tricourile|tricourilor|ceas|ceasuri|ceasul|ceasurile|ceasurilor)(?![\p{L}])/iu;
const norm = s => String(s).replace(/\s+/g, ' ').trim().toLowerCase();
const textOf = h => unesc(h.replace(/<(script|style|noscript|template)\b[\s\S]*?<\/\1>/gi, ' ').replace(/<!--[\s\S]*?-->/g, ' ').replace(/<[^>]*>/g, ' ')).replace(/\s+/g, ' ').trim();
function bcp47(tag) { if (!/^[a-z]{2,3}(?:-[A-Z][a-z]{3})?(?:-(?:[A-Z]{2}|\d{3}))?$/.test(tag)) return false; try { Intl.getCanonicalLocales(tag); return true; } catch (e) { return false; } } /* formă corectă + acceptată de Intl; „rmy” se canonizează în „rom” (macrolimbă), dar rămâne etichetă BCP-47 validă */
function walkStrings(o, f, k) { if (typeof o === 'string') f(o, k); else if (Array.isArray(o)) o.forEach(x => walkStrings(x, f, k)); else if (o && typeof o === 'object') for (const kk in o) walkStrings(o[kk], f, kk); }

/* ---------- colectare fișiere HTML ---------- */
const SKIP = new Set(['media', 'js', 'css', 'fonts', 'i18n', '.well-known', 'node_modules', '.git']);
const files = [];
(function walk(d, rel) { for (const e of fs.readdirSync(d, { withFileTypes: true })) { if (e.isDirectory()) { if (!rel && SKIP.has(e.name)) continue; walk(path.join(d, e.name), rel + e.name + '/'); } else if (e.name.endsWith('.html')) files.push(rel + e.name); } })(dir, '');
const urlOf = f => f === 'index.html' ? '/' : f.endsWith('/index.html') ? '/' + f.slice(0, -10) : '/' + f;
const fileOf = u => { try { u = decodeURIComponent(u); } catch (e) { } return u.endsWith('/') ? u.slice(1) + 'index.html' : u.slice(1); };
const rootHtml = fs.readFileSync(path.join(dir, 'index.html'), 'utf8');
const ORIGIN = (() => { const m = /<link rel="canonical" href="(https?:\/\/[^\/"]+)/.exec(rootHtml); return m ? m[1] : 'https://edart.fediverse.ro'; })();

/* limbile = directoare de prim nivel cu index.html (+ ro la rădăcină) */
const langDirs = ['ro'];
for (const f of files) { const m = /^([a-z]{2,3})\/index\.html$/.exec(f); if (m) langDirs.push(m[1]); }
const langOfFile = f => { const m = /^([a-z]{2,3})\//.exec(f); return m && langDirs.includes(m[1]) ? m[1] : 'ro'; };
const NEEDS_TAG = { zh: 'zh-Hans', sr: 'sr-Cyrl' };

/* ---------- analiză pagini ---------- */
const pages = new Map(); // url → pagină
for (const f of files) {
  const html = fs.readFileSync(path.join(dir, f), 'utf8'), url = urlOf(f), he = html.indexOf('</head>'), head = he < 0 ? html : html.slice(0, he), body = he < 0 ? '' : html.slice(he);
  const p = { f, url, html, lc: langOfFile(f), single: f === 'edart-single.html', is404: f === '404.html', meta: {}, links: [], alts: new Map(), ld: [], ldRaw: [] };
  const lm = /<html\b[^>]*>/i.exec(html); p.htmlTag = lm ? lm[0] : ''; p.lang = attr(p.htmlTag, 'lang'); p.dir = attr(p.htmlTag, 'dir');
  for (const m of head.matchAll(/<meta\s[^>]*>/gi)) { const k = attr(m[0], 'name') || attr(m[0], 'property') || attr(m[0], 'http-equiv'); if (k) (p.meta[k] = p.meta[k] || []).push(unesc(attr(m[0], 'content') || '')); }
  for (const m of head.matchAll(/<link\s[^>]*>/gi)) { const rel = (attr(m[0], 'rel') || '').toLowerCase(), href = attr(m[0], 'href'); if (rel === 'canonical') p.links.push(href); else if (rel === 'alternate' && attr(m[0], 'hreflang')) { const c = attr(m[0], 'hreflang'); if (p.alts.has(c)) p.dupAlt = c; p.alts.set(c, href); } }
  const tm = head.match(/<title>([\s\S]*?)<\/title>/gi); p.titleN = tm ? tm.length : 0; p.title = tm ? unesc(tm[0].replace(/<\/?title>/gi, '').trim()) : '';
  for (const m of head.matchAll(/<script\s+type="application\/ld\+json"[^>]*>([\s\S]*?)<\/script>/gi)) p.ldRaw.push(m[1]);
  p.desc = (p.meta.description || [])[0] || ''; p.robots = ((p.meta.robots || [])[0] || '').toLowerCase(); p.noindex = /noindex/.test(p.robots);
  p.h1 = (body.match(/<h1[\s>]/gi) || []).length; p.crumbs = /<div class="crumbs">/.test(body);
  const mm = /<main\b[^>]*>([\s\S]*?)<\/main>/i.exec(body); p.main = mm ? textOf(mm[1]) : '';
  p.imgs = body.match(/<img\b[^>]*>/gi) || []; p.mainHtml = mm ? mm[1] : '';
  pages.set(url, p);
}

/* ---------- limbile și etichetele hreflang așteptate ---------- */
const homeLang = {}; // cod director → valoarea <html lang>
for (const c of langDirs) { const p = pages.get(c === 'ro' ? '/' : '/' + c + '/'); homeLang[c] = p ? p.lang : null; }
const EXPECT_CODES = new Set(Object.values(homeLang).filter(Boolean));

/* ---------- traducerile vechilor descrieri (cu „căni, tricouri, ceasuri”) nu mai au voie să apară ---------- */
const OLD = [
  'artED: portofoliul și magazinul artistului vizual Eugen Demetercă — tablouri în serie limitată și deschisă, fotografie, căni, tricouri, ceasuri, calendare și cursuri de grafică asistată de IA.',
  'Tablouri, fotografie, căni, tricouri, ceasuri, calendare și cursuri de grafică asistată de IA.',
  'Tablouri în serie limitată și deschisă, fotografii, căni, tricouri, ceasuri și calendare cu lucrări de Eugen Demetercă.',
  'Arta lui Eugen Demetercă — tablouri, fotografie, căni, tricouri, ceasuri, calendare și cursuri.'
];
const OLDTR = new Set(OLD.map(norm));
try {
  const I = createRequire(import.meta.url)(path.join(REPO, 'js/i18n.js')), key = s => I.hk(I.normText(s).key);
  for (const f of fs.readdirSync(path.join(REPO, 'i18n'))) { const m = /^([a-z]{2,3})\.js$/.exec(f); if (!m) continue; const sb = { window: {} }; sb.window.window = sb.window; vm.runInNewContext(fs.readFileSync(path.join(REPO, 'i18n', f), 'utf8'), sb); const d = sb.window.EDART_I18N && sb.window.EDART_I18N[m[1]]; if (!d) continue; for (const o of OLD) { const t = d[key(o)]; if (t && t.length > 20) OLDTR.add(norm(t)); } }
} catch (e) { /* fără dicționare (director rulat în afara depozitului): rămân doar variantele românești */ }

/* ---------- sitemap ---------- */
const smPath = path.join(dir, 'sitemap.xml'), sm = new Map(); let smXml = '';
if (!fs.existsSync(smPath)) err('sitemap-lipsă', 'sitemap.xml', 'fișierul nu există'); else {
  smXml = fs.readFileSync(smPath, 'utf8');
  for (const m of smXml.matchAll(/<url>([\s\S]*?)<\/url>/g)) { const loc = (/<loc>([^<]*)<\/loc>/.exec(m[1]) || [])[1], lm = (/<lastmod>([^<]*)<\/lastmod>/.exec(m[1]) || [])[1]; const alts = new Map(); for (const a of m[1].matchAll(/<xhtml:link\s[^>]*>/g)) alts.set(attr(a[0], 'hreflang'), attr(a[0], 'href')); if (sm.has(loc)) err('sitemap-dublură', loc); sm.set(loc, { lastmod: lm, alts }); }
}

/* ---------- verificări pe pagină ---------- */
const byLang = {}; // limbă → { title: Map, desc: Map }
let nIdx = 0;
for (const p of pages.values()) {
  const w = p.url;
  if (p.single) { // varianta într-un singur fișier: nu trebuie indexată
    if (!p.noindex) err('single-noindex', w, 'lipsește <meta name="robots" content="noindex…">');
    if (sm.has(ORIGIN + w)) err('single-în-sitemap', w);
    continue;
  }
  const idx = !p.noindex; if (idx) nIdx++;
  // h1
  if (p.h1 !== 1) err('h1', w, p.h1 + ' elemente <h1>');
  // lang
  if (!p.lang) err('lang-lipsă', w);
  else {
    if (!bcp47(p.lang)) err('lang-bcp47', w, '„' + p.lang + '”');
    if (p.lang.split('-')[0] !== p.lc) err('lang-director', w, '<html lang="' + p.lang + '"> pe o pagină din /' + p.lc + '/');
    if (NEEDS_TAG[p.lc] && p.lang !== NEEDS_TAG[p.lc]) err('lang-script', w, '„' + p.lang + '” (așteptat ' + NEEDS_TAG[p.lc] + ')');
    if (p.lc === 'yi' && p.dir !== 'rtl') err('lang-dir', w, 'idișul cere dir="rtl"');
  }
  // title / description
  if (p.titleN !== 1 || !p.title) err('title', w, p.titleN + ' etichete <title>'); else if (idx && (p.title.length > 70 || p.title.length < 8) && !isCJK(p.title)) warn('title-lungime', w, p.title.length + ' caractere');
  if (!p.desc) err('desc-lipsă', w); else if (idx) {
    /* scrierea chineză/japoneză/coreeană e densă (aceeași informație în mult mai puține caractere); în rest, 50–165 la sursa românească,
       iar la traduceri 40–49 e doar avertisment (lungimea o hotărăște traducerea, nu pagina) */
    const cj = CJKL.has(p.lc) && CJK.test(p.desc), mn = cj ? 18 : p.lc === 'ro' ? 50 : 40, mx = cj ? 100 : 165, L = p.desc.length; CJK.lastIndex = 0; /* un text rămas românesc (traducere încă lipsă) se măsoară ca text latin */
    if (L < mn || L > mx) err('desc-lungime', w, L + ' caractere (' + mn + '–' + mx + ')');
    else if (!cj && L < 50) warn('desc-scurtă-traducere', w, L + ' caractere în traducere (sub 50)');
    if (/…|\.\.\.$/.test(p.desc)) warn('desc-elipsă', w, '…' + p.desc.slice(-30));
  }
  if ((p.meta.description || []).length > 1) err('desc-dublă', w);
  // canonical
  if (p.links.length !== 1) err('canonical-număr', w, p.links.length + ' etichete canonical');
  else if (p.links[0] !== ORIGIN + w) err('canonical-self', w, p.links[0]);
  // Open Graph / Twitter
  const og = k => (p.meta[k] || [])[0];
  for (const k of ['og:title', 'og:description', 'og:url', 'og:image', 'og:locale', 'og:type', 'twitter:card', 'twitter:title', 'twitter:description', 'twitter:image']) if (!og(k)) err('og-lipsă', w, k);
  if (og('og:url') && og('og:url') !== p.links[0]) err('og-url', w, og('og:url'));
  if (og('og:title') && p.title && og('og:title') !== p.title) warn('og-titlu-diferit', w);
  if (og('og:image:alt') && og('twitter:image:alt') && og('og:image:alt') !== og('twitter:image:alt')) warn('twitter-alt-diferit', w, og('twitter:image:alt'));
  if (og('og:description') && og('og:description').length > 200) warn('og-desc-lungime', w, og('og:description').length + ' caractere');
  for (const k of ['og:image', 'twitter:image']) { const v = og(k); if (v && v.startsWith(ORIGIN + '/') && !fs.existsSync(path.join(dir, decodeURI(v.slice(ORIGIN.length + 1))))) err('imagine-lipsă', w, k + ' → ' + v); }
  // cuvinte interzise (categorii dezactivate) în meta și JSON-LD — doar pe paginile indexabile
  const metaTxt = [p.title, p.desc, og('og:title'), og('og:description'), og('twitter:title'), og('twitter:description'), og('og:image:alt'), og('twitter:image:alt')].filter(Boolean);
  for (const t of metaTxt) { if (BAD.test(t)) (idx ? err : warn)('cuvinte-interzise-meta', w, '„' + t.slice(0, 70) + '…”'); if (idx && OLDTR.has(norm(t))) err('descriere-veche', w, '„' + t.slice(0, 70) + '…”'); }
  // JSON-LD
  const crumbsN = p.crumbs ? ((/<div class="crumbs">([\s\S]*?)<\/div>/.exec(p.mainHtml) || [, ''])[1].split(' › ').length) : 0;
  let hasCrumbLd = false;
  for (const raw of p.ldRaw) {
    let j; try { j = JSON.parse(raw); } catch (e) { err('jsonld-parse', w, String(e.message).slice(0, 60)); continue; }
    for (const o of (Array.isArray(j) ? j : [j])) {
      if (!o || typeof o !== 'object') { err('jsonld-tip', w, 'nu este obiect'); continue; }
      if (!o['@context'] || !o['@type']) err('jsonld-tip', w, '@context/@type lipsă');
      const types = [].concat(o['@type'] || []);
      walkStrings(o, (s, k) => { if (BAD.test(s) && k !== 'url' && k !== 'image') (idx ? err : warn)('cuvinte-interzise-jsonld', w, k + ': „' + s.slice(0, 60) + '…”'); if (k === 'description' && (/…\s*$|\.\.\.\s*$/.test(s) || /…/.test(s))) err('jsonld-descriere-tăiată', w, '…' + s.slice(-40)); });
      if (types.includes('Product')) {
        const of = [].concat(o.offers || []);
        if (!of.length) err('jsonld-offer', w, 'Product fără offers');
        for (const x of of) {
          if (x['@type'] === 'AggregateOffer') { if (!(x.offerCount > 1) || !(+x.lowPrice < +x.highPrice)) err('jsonld-aggregate', w, 'AggregateOffer cu un singur preț'); if (!x.priceCurrency) err('jsonld-offer', w, 'AggregateOffer fără priceCurrency'); }
          else if (x['@type'] === 'Offer') { for (const k of ['price', 'priceCurrency', 'itemCondition', 'seller', 'url']) if (x[k] === undefined || x[k] === '') err('jsonld-offer', w, 'Offer fără ' + k); if (x.price !== undefined && !(+x.price > 0)) err('jsonld-offer', w, 'price=' + x.price); }
          else err('jsonld-offer', w, '@type ' + x['@type']);
        }
        const im = [].concat(o.image || []); if (!im.length) err('jsonld-imagine', w, 'Product fără image');
        for (const u of im) if (typeof u === 'string' && u.startsWith(ORIGIN + '/') && !fs.existsSync(path.join(dir, decodeURI(u.slice(ORIGIN.length + 1))))) err('imagine-lipsă', w, 'JSON-LD image → ' + u);
      }
      if (types.includes('BreadcrumbList')) { hasCrumbLd = true; const li = o.itemListElement || []; if (!li.length || li.some((x, i) => x.position !== i + 1 || !x.name)) err('jsonld-breadcrumb', w, 'poziții/nume'); else if (crumbsN && li.length !== crumbsN) err('jsonld-breadcrumb', w, li.length + ' elemente față de ' + crumbsN + ' vizibile'); }
    }
  }
  if (idx && p.crumbs && !hasCrumbLd) err('jsonld-breadcrumb', w, 'pagină cu firimituri vizibile, fără BreadcrumbList');
  // imagini fără alt
  let na = 0; for (const t of p.imgs) if (!/\salt\s*=/.test(t)) na++; if (na) err('img-alt', w, na + ' imagini fără alt');
  // 404 / noindex
  if (p.is404 && !p.noindex) err('noindex-404', w);
  // robots meta pe pagini indexabile
  if (idx && p.robots && /nofollow/.test(p.robots)) warn('robots-nofollow', w, p.robots);
  // text util (pagini indexabile)
  if (idx) {
    const home = p.url === '/' || /^\/[a-z]{2,3}\/$/.test(p.url) && langDirs.includes(p.lc);
    const need = home ? (CJKL.has(p.lc) ? 700 : 1500) : 0;
    if (home && p.main.length < need) err('text-pagina-start', w, p.main.length + ' caractere în <main> (minim ' + need + ')');
    else if (!home && p.main.length < 80) warn('text-puțin', w, p.main.length + ' caractere în <main>');
    // unicitate în aceeași limbă
    const L = byLang[p.lc] || (byLang[p.lc] = { t: new Map(), d: new Map() });
    for (const [map, v, code] of [[L.t, p.title, 'title-dublu'], [L.d, p.desc, 'desc-dublă-în-limbă']]) { if (!v) continue; const k = norm(v), prev = map.get(k); if (prev) err(code, w, 'la fel ca ' + prev); else map.set(k, w); }
    // hreflang
    if (p.alts.size === 0) err('hreflang-lipsă', w);
    else {
      if (p.dupAlt) err('hreflang-dublu', w, p.dupAlt);
      const selfC = [...p.alts].find(([c, u]) => u === ORIGIN + w);
      if (!selfC) err('hreflang-self', w, 'pagina nu se include pe sine'); else if (p.lang && selfC[0] !== p.lang) err('hreflang-cod', w, 'hreflang="' + selfC[0] + '" ≠ <html lang="' + p.lang + '">');
      const have = new Set([...p.alts.keys()].filter(c => c !== 'x-default'));
      for (const c of EXPECT_CODES) if (!have.has(c)) err('hreflang-limbă-lipsă', w, c);
      for (const c of have) if (!EXPECT_CODES.has(c)) err('hreflang-cod', w, 'cod necunoscut „' + c + '”: ' + (bcp47(c) ? 'fără pagină-țintă' : 'BCP-47 invalid'));
      const xd = p.alts.get('x-default'); const roU = ORIGIN + '/' + p.url.slice(p.lc === 'ro' ? 1 : p.lc.length + 2);
      if (!xd) err('hreflang-x-default', w, 'lipsă'); else if (xd !== roU) err('hreflang-x-default', w, xd + ' ≠ ' + roU);
      for (const [c, u] of p.alts) {
        if (!u || !u.startsWith(ORIGIN + '/')) { err('hreflang-țintă', w, c + ' → ' + u); continue; }
        const t = pages.get(decodeURI(u.slice(ORIGIN.length)));
        if (!t) { err('hreflang-țintă', w, c + ' → ' + u + ' (fără fișier)'); continue; }
        if (c !== 'x-default' && t.lang && t.lang !== c) err('hreflang-cod', w, c + ' → ' + u + ' are <html lang="' + t.lang + '">');
        if (t.noindex) err('hreflang-țintă', w, c + ' → ' + u + ' (noindex)');
        if (t !== p) { if (t.alts.size !== p.alts.size || [...p.alts].some(([k, v]) => t.alts.get(k) !== v)) err('hreflang-reciproc', w, c + ' → ' + u + ' are alt set de alternative'); }
      }
    }
  }
}

/* ---------- sitemap ⇄ pagini ---------- */
if (sm.size) {
  if (sm.size > 50000) err('sitemap-limită', 'sitemap.xml', sm.size + ' URL-uri');
  if (Buffer.byteLength(smXml) > 50 * 1024 * 1024) err('sitemap-limită', 'sitemap.xml', 'peste 50 MB');
  const inMap = new Set();
  for (const [loc, v] of sm) {
    if (!loc.startsWith(ORIGIN + '/')) { err('sitemap-url', loc, 'alt domeniu'); continue; }
    const rel = loc.slice(ORIGIN.length), p = pages.get(decodeURI(rel)); inMap.add(rel);
    if (!p) { err('sitemap-url', loc, 'fără fișier în ' + path.basename(dir)); continue; }
    if (p.noindex) err('sitemap-noindex', loc);
    if (p.links[0] && p.links[0] !== loc) err('sitemap-canonical', loc, 'canonical=' + p.links[0]);
    if (!v.lastmod || !/^\d{4}-\d\d-\d\d(T[\d:.+\-Z]+)?$/.test(v.lastmod) || isNaN(Date.parse(v.lastmod))) err('sitemap-lastmod', loc, '„' + v.lastmod + '”');
    else if (Date.parse(v.lastmod) > Date.now() + 864e5) err('sitemap-lastmod', loc, 'în viitor: ' + v.lastmod);
    if (v.alts.size) { // dacă sitemap-ul are alternative, ele trebuie să fie identice cu cele din HTML
      if (v.alts.size !== p.alts.size || [...p.alts].some(([k, u]) => v.alts.get(k) !== u)) err('sitemap-hreflang-diferit', loc, 'alternativele din sitemap ≠ cele din HTML');
    }
  }
  for (const p of pages.values()) if (!p.single && !p.noindex && !inMap.has(p.url)) err('sitemap-lipsește', p.url, 'pagină indexabilă absentă din sitemap');
}

/* ---------- robots.txt și manifest ---------- */
const rb = path.join(dir, 'robots.txt');
if (!fs.existsSync(rb)) err('robots-lipsă', 'robots.txt'); else {
  const txt = fs.readFileSync(rb, 'utf8'), groups = []; let cur = null;
  for (const raw of txt.split(/\r?\n/)) { const l = raw.replace(/#.*$/, '').trim(); if (!l) continue; const m = /^([A-Za-z-]+)\s*:\s*(.*)$/.exec(l); if (!m) continue; const k = m[1].toLowerCase(); if (k === 'user-agent') { if (!cur || cur.rules.length) groups.push(cur = { ua: [], rules: [] }); cur.ua.push(m[2].trim().toLowerCase()); } else if (cur && (k === 'disallow' || k === 'allow')) cur.rules.push([k, m[2].trim()]); }
  const blocked = ua => groups.some(g => g.ua.includes(ua.toLowerCase()) && g.rules.some(([k, v]) => k === 'disallow' && v === '/'));
  const star = groups.find(g => g.ua.includes('*'));
  if (star && star.rules.some(([k, v]) => k === 'disallow' && v === '/')) err('robots-blochează-tot', 'robots.txt', 'User-agent: * are Disallow: /');
  for (const ua of ['Googlebot', 'Bingbot', 'OAI-SearchBot', 'ChatGPT-User', 'Claude-SearchBot', 'Claude-User', 'PerplexityBot']) if (blocked(ua)) err('robots-blochează-căutarea', 'robots.txt', ua + ' nu trebuie blocat');
  const train = ['GPTBot', 'ClaudeBot', 'anthropic-ai', 'CCBot', 'Google-Extended', 'Applebot-Extended', 'Bytespider', 'cohere-ai', 'Diffbot', 'ImagesiftBot', 'Omgilibot', 'meta-externalagent', 'FacebookBot'].filter(u => !blocked(u));
  if (train.length) warn('robots-antrenare-ai', 'robots.txt', 'neblocate: ' + train.join(', '));
  if (!/^sitemap:\s*https?:\/\//im.test(txt)) err('robots-sitemap', 'robots.txt', 'lipsește linia Sitemap:');
}
const mf = path.join(dir, 'manifest.webmanifest');
if (fs.existsSync(mf)) { try { const j = JSON.parse(fs.readFileSync(mf, 'utf8')); walkStrings(j, (s, k) => { if (BAD.test(s)) err('cuvinte-interzise-manifest', 'manifest.webmanifest', k + ': ' + s); }); } catch (e) { err('manifest-parse', 'manifest.webmanifest', e.message); } }

/* ---------- raport ---------- */
const secs = ((Date.now() - T0) / 1000).toFixed(1);
const errs = [...R].filter(([, r]) => r.sev === 'error'), warns = [...R].filter(([, r]) => r.sev === 'warn');
const nE = errs.reduce((a, [, r]) => a + r.n, 0), nW = warns.reduce((a, [, r]) => a + r.n, 0);
if (JSON_OUT) {
  console.log(JSON.stringify({ dir, origin: ORIGIN, html: pages.size, indexabile: nIdx, sitemap: sm.size, secunde: +secs, erori: nE, avertismente: nW, verificări: Object.fromEntries([...R].map(([c, r]) => [c, { sev: r.sev, n: r.n, ex: r.ex }])) }, null, 1));
} else {
  console.log(`seo-check ${dir}: ${pages.size} fișiere HTML (${nIdx} indexabile; ${langDirs.length} limbi), ${sm.size} URL-uri în sitemap, ${secs} s`);
  const show = (title, list) => { if (!list.length) return; console.log('\n' + title); for (const [c, r] of list) { console.log(`  ${c}: ${r.n}`); for (const e of r.ex) console.log('      · ' + e); if (r.n > r.ex.length) console.log(`      · … încă ${r.n - r.ex.length}`); } };
  show('ERORI', errs); show('AVERTISMENTE', warns);
  console.log(`\nREZULTAT: ${nE} erori, ${nW} avertismente` + (nE ? '  ✗' : '  ✓'));
}
process.exit(nE ? 1 : 0);
