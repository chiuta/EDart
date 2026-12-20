#!/usr/bin/env node
/* link-check — verificare statică (fără browser, fără dependențe) a linkurilor și resurselor unui site construit.
   Folosire:   tools/build-site.sh /tmp/site && node tools/link-check.mjs /tmp/site [opțiuni]
   Cod de ieșire: 0 = fără erori; 1 = cel puțin o eroare (cu --strict și avertismente); 2 = folosire greșită.  Potrivit pentru CI.

   Ce verifică (pe TOATE fișierele HTML din director, apoi pe CSS, sitemap, manifest, robots și datele aplicației):
   · href / src / srcset / poster / data / action / cite / <use>, <link>, <meta og:image|twitter:image|og:url…>, <meta refresh>,
     url() din CSS (fișiere, <style>, style=""), URL-urile din JSON-LD, <loc> și xhtml:link din sitemap.xml, manifest.webmanifest;
   · fiecare țintă internă (rezolvată față de <base href> și de calea paginii, cu ?query ignorat, directoarele = index.html)
     trebuie să existe în director (potrivire exactă a literelor mari/mici, ca pe GitHub Pages);
   · ancorele #id trebuie să existe în pagina țintă (rutele SPA #/… nu sunt ancore: se verifică separat față de rutele aplicației);
   · fără id duplicate, idref-uri (for / aria-labelledby / …) valide, linkuri fără text/nume accesibil, <img> fără alt (alt="" e decorativ: permis);
   · linkuri http:// (necriptate / conținut mixt), resurse de la terți (site-ul promite „fără terți”), URL-uri ilizibile (localhost, file:, mailto greșit);
   · href="#id" sub <base href> care duce în altă pagină (saltul în pagină nu funcționează);
   · 404.html: noindex, <base href>, linkuri de ieșire care funcționează de la orice adâncime;
   · resursele locale din js/data.js, js/articles.js, js/social.js (imagini, miniaturile media/t și media/t2 derivate de aplicație) există;
   · dicționarele i18n/<cod>.js și i18n/social/<cod>.json pentru limbile declarate în js/i18n.js există.
   Informativ (nu schimbă codul de ieșire): pagini fără nicio legătură spre ele, inventarul URL-urilor externe (--externals), fișiere nefolosite din media/ (--orphans). */
import fs from 'node:fs';
import path from 'node:path';
import vm from 'node:vm';

const HELP = `Folosire: node tools/link-check.mjs <director_site> [opțiuni]
  --json              raport JSON pe stdout (fără text)
  --examples N        exemple afișate pe tip (implicit 5; 0 = doar numărătoarea)
  --all               toate aparițiile, nu doar primele exemple
  --origin URL        originea publică (implicit: fișierul CNAME, apoi <link rel=canonical> din index.html)
  --strict            și avertismentele (warn) dau cod de ieșire 1
  --skip t1,t2        ignoră aceste tipuri      --only t1,t2   verifică doar aceste tipuri
  --externals FIȘIER  scrie inventarul URL-urilor externe (JSON) pentru auditul de linkuri externe
  --orphans           listează fișierele din media/ (și fonts/) pe care nu le referă nimic (informativ)
  --min-kb N          pragul pentru --orphans (implicit 50 KB)
  --no-data           sare peste verificarea js/data.js, articles.js, social.js
  --list-types        afișează tipurile de probleme și severitatea lor`;

/* ---------- argumente ---------- */
const opt = { json: false, examples: 5, all: false, strict: false, origin: '', skip: new Set(), only: null, externals: '', orphans: false, minKb: 50, data: true };
const pos = [];
{
  const a = process.argv.slice(2);
  for (let i = 0; i < a.length; i++) {
    const eq = a[i].startsWith('--') ? a[i].indexOf('=') : -1;
    const k = eq > 0 ? a[i].slice(0, eq) : a[i], v = eq > 0 ? a[i].slice(eq + 1) : null;
    const val = () => (v !== null ? v : (a[++i] ?? ''));
    switch (k) {
      case '--json': opt.json = true; break;
      case '--examples': opt.examples = Math.max(0, parseInt(val(), 10) || 0); break;
      case '--all': opt.all = true; break;
      case '--strict': opt.strict = true; break;
      case '--origin': opt.origin = val().replace(/\/+$/, ''); break;
      case '--skip': val().split(',').forEach(t => t.trim() && opt.skip.add(t.trim())); break;
      case '--only': opt.only = new Set(val().split(',').map(t => t.trim()).filter(Boolean)); break;
      case '--externals': opt.externals = val(); break;
      case '--orphans': opt.orphans = true; break;
      case '--min-kb': opt.minKb = parseFloat(val()) || 0; break;
      case '--no-data': opt.data = false; break;
      case '--list-types': opt.list = true; break;
      case '-h': case '--help': console.log(HELP); process.exit(0); break;
      default:
        if (k.startsWith('-')) { console.error('opțiune necunoscută: ' + k + '\n' + HELP); process.exit(2); }
        pos.push(k);
    }
  }
}

/* ---------- tipuri de probleme: [severitate, descriere] ---------- */
const TYPES = {
  'broken-link': ['error', 'legătură (a, area, form) către o țintă internă care nu există'],
  'broken-resource': ['error', 'resursă internă lipsă (img, srcset, poster, script, stylesheet, icon, video, iframe, use…)'],
  'broken-meta': ['error', 'URL din <meta og:/twitter:>, <link rel=canonical|alternate|…> către o țintă internă lipsă'],
  'broken-jsonld': ['error', 'URL intern din JSON-LD care nu există'],
  'jsonld-invalid': ['error', 'bloc JSON-LD cu JSON invalid'],
  'broken-sitemap': ['error', '<loc> / xhtml:link din sitemap către o țintă lipsă sau în afara originii'],
  'broken-manifest': ['error', 'manifest: pictogramă / start_url / scope lipsă sau inconsistent'],
  'broken-css': ['error', 'url() / @import din CSS către un fișier lipsă'],
  'broken-js': ['error', 'cale locală scrisă literal în JS (media/, js/, css/, i18n/…) care nu există'],
  'broken-data': ['error', 'resursă referită de js/data.js, articles.js, social.js sau de limbile declarate care nu există'],
  'broken-anchor': ['error', 'ancoră #id inexistentă în pagina țintă'],
  'spa-route': ['error', 'rută SPA (#/…) necunoscută aplicației'],
  'base-fragment': ['error', 'href="#id" sub <base href> care ajunge în altă pagină: saltul în pagină nu funcționează'],
  'duplicate-id': ['error', 'același id de mai multe ori în aceeași pagină'],
  'broken-idref': ['warn', 'for / aria-labelledby / aria-describedby / aria-controls către un id inexistent'],
  'link-no-name': ['error', 'link fără text sau nume accesibil'],
  'img-no-alt': ['error', '<img> (sau area/input image) fără atributul alt (alt="" decorativ este permis)'],
  'insecure-link': ['error', 'link http:// (necriptat)'],
  'mixed-content': ['error', 'subresursă încărcată prin http://'],
  'external-resource': ['error', 'resursă de la terți (script, stil, imagine, font, iframe, preconnect) — site-ul promite „fără terți”'],
  'invalid-url': ['error', 'URL ilizibil, mailto: greșit, localhost / file:'],
  'javascript-url': ['error', 'href="javascript:…" (CSP-ul îl blochează)'],
  'meta-relative': ['warn', 'URL relativ în <meta og:image|twitter:image> (crawlerele cer URL absolut)'],
  'empty-href': ['warn', 'href vid sau "#" (legătură-placeholder)'],
  'dir-no-slash': ['warn', 'link către un director fără „/” final (un redirect în plus pe GitHub Pages)'],
  'thumb-missing': ['warn', 'miniatură media/t / media/t2 derivată de aplicație lipsă (aplicația revine la originalul, mai greu)'],
  'page-404': ['error', '404.html: noindex, <base href> și linkuri de ieșire valide de la orice adâncime'],
  'orphan-page': ['info', 'pagină HTML fără nicio legătură spre ea (nici din pagini, nici din sitemap)'],
  'orphan-file': ['info', 'fișier mare din media/ sau fonts/ nereferit de nimic (doar cu --orphans)'],
};
if (opt.list) { for (const [t, [s, d]] of Object.entries(TYPES)) console.log(s.padEnd(6), t.padEnd(18), d); process.exit(0); }
if (!pos[0]) { console.error(HELP); process.exit(2); }
const ROOT = path.resolve(pos[0]);
if (!fs.existsSync(ROOT) || !fs.statSync(ROOT).isDirectory()) { console.error('nu este director: ' + ROOT); process.exit(2); }

/* ---------- indexul fișierelor (urmărește legăturile simbolice, ex. media/ din construirea de dezvoltare) ---------- */
const files = new Set(), dirs = new Set(['']);
function walk(abs, rel, anc) {
  let real; try { real = fs.realpathSync(abs); } catch (e) { return; }
  if (anc.has(real)) return; anc.add(real);
  for (const e of fs.readdirSync(abs, { withFileTypes: true })) {
    const a = abs + '/' + e.name, r = rel ? rel + '/' + e.name : e.name;
    let isDir = e.isDirectory(), isFile = e.isFile();
    if (e.isSymbolicLink()) { try { const st = fs.statSync(a); isDir = st.isDirectory(); isFile = st.isFile(); } catch (err) { continue; } }
    if (isDir) { dirs.add(r); walk(a, r, anc); } else if (isFile) files.add(r);
  }
  anc.delete(real);
}
walk(ROOT, '', new Set());
const readIf = rel => (files.has(rel) ? fs.readFileSync(path.join(ROOT, rel), 'utf8').replace(/^\uFEFF/, '') : null);

let ORIGIN = opt.origin;
if (!ORIGIN) { const cn = readIf('CNAME'); if (cn && cn.trim()) ORIGIN = 'https://' + cn.trim().split(/\s+/)[0]; }
if (!ORIGIN) { const ix = readIf('index.html'); const m = ix && /<link[^>]+rel=["']canonical["'][^>]*href=["']([^"']+)/i.exec(ix); if (m) { try { ORIGIN = new URL(m[1]).origin; } catch (e) { } } }
const FAKE = ORIGIN || 'https://site.invalid', HOST = new URL(FAKE).hostname;

/* ---------- constatări ---------- */
const F = new Map();
const textCache = { file: '', text: '' };
function fileText(rel) { if (textCache.file !== rel) { textCache.file = rel; textCache.text = readIf(rel) || ''; } return textCache.text; }
function lineCol(rel, off) {
  if (off == null || off < 0) return null;
  const t = fileText(rel); let line = 1, last = -1;
  for (let i = t.indexOf('\n'); i >= 0 && i < off; i = t.indexOf('\n', i + 1)) { line++; last = i; }
  return [line, off - last];
}
const keep = t => !opt.skip.has(t) && (!opt.only || opt.only.has(t));
function add(type, file, off, src, target, msg) {
  if (!keep(type)) return;
  let f = F.get(type); if (!f) F.set(type, f = { n: 0, files: new Set(), targets: new Map(), src: new Map(), ex: [], seen: new Set() });
  f.n++; f.files.add(file);
  if (target != null) f.targets.set(target, (f.targets.get(target) || 0) + 1);
  f.src.set(src, (f.src.get(src) || 0) + 1);
  const key = target != null ? target : file + ':' + off;
  if (opt.all || (f.ex.length < opt.examples && !f.seen.has(key))) { f.seen.add(key); f.ex.push({ file, off, src, target, msg }); }
}

/* ---------- date de rulare ---------- */
const S = { pages: 0, css: 0, sitemaps: 0, manifests: 0, dataFiles: 0, refs: 0, internal: 0, external: 0, other: 0, anchors: 0, routes: 0, ids: 0 };
const used = new Set();            // fișiere referite de ceva
const srcCount = new Map();        // câte referințe pe tip de sursă (a[href], img[src], …)
const inbound = new Set();         // pagini HTML spre care duce vreo legătură
const docIds = new Map();          // pagină → mulțimea de id-uri și nume de ancore
const pendingAnchors = [];
const ext = new Map();             // URL extern → { n, kinds:Set, files:[] }
function noteExt(u, kind, file) {
  const url = u.href.replace(/#.*$/, '');
  let e = ext.get(url); if (!e) ext.set(url, e = { n: 0, kinds: new Set(), files: [] });
  e.n++; e.kinds.add(kind); if (e.files.length < 3 && !e.files.includes(file)) e.files.push(file);
}
const docUrl = rel => {
  const p = rel === 'index.html' ? '' : rel.endsWith('/index.html') ? rel.slice(0, -10) : rel;
  return new URL('/' + p.split('/').map(encodeURIComponent).join('/'), FAKE);
};
const ENT = { amp: '&', lt: '<', gt: '>', quot: '"', apos: "'", nbsp: '\u00a0' };
const decode = s => (s.indexOf('&') < 0 ? s : s.replace(/&(#x[0-9a-f]+|#\d+|[a-z][a-z0-9]*);/gi, (m, e) => {
  if (e[0] === '#') { const c = e[1] === 'x' || e[1] === 'X' ? parseInt(e.slice(2), 16) : parseInt(e.slice(1), 10); try { return String.fromCodePoint(c); } catch (err) { return m; } }
  const r = ENT[e.toLowerCase()]; return r === undefined ? m : r;
}));

/* ---------- rezolvarea unui URL ---------- */
function lookup(pathname) {
  let p; try { p = decodeURIComponent(pathname); } catch (e) { return { st: 'badenc' }; }
  p = p.replace(/^\/+/, '');
  if (p === '') return files.has('index.html') ? { st: 'ok', file: 'index.html' } : { st: 'missing' };
  if (p.endsWith('/')) { const f = p + 'index.html'; return files.has(f) ? { st: 'ok', file: f } : { st: dirs.has(p.slice(0, -1)) ? 'noindex' : 'missing' }; }
  if (files.has(p)) return { st: 'ok', file: p };
  if (dirs.has(p)) return files.has(p + '/index.html') ? { st: 'dirslash', file: p + '/index.html' } : { st: 'noindex' };
  return { st: 'missing' };
}
const rcache = new Map();
/* → { t: 'int'|'ext'|'mail'|'js'|'special'|'bad', u, st, file, frag } */
function resolve(raw, baseU) {
  const key = baseU.href + '\n' + raw;
  let r = rcache.get(key); if (r) return r;
  let u; try { u = new URL(raw, baseU); } catch (e) { r = { t: 'bad' }; rcache.set(key, r); return r; }
  const pr = u.protocol;
  if (pr === 'http:' || pr === 'https:') {
    if (u.hostname === HOST) { r = { t: 'int', u, ...lookup(u.pathname) }; }
    else r = { t: 'ext', u };
    if (u.hash.length > 1) { try { r.frag = decodeURIComponent(u.hash.slice(1)); } catch (e) { r.frag = u.hash.slice(1); } }
    else if (u.hash) r.frag = '';
  } else if (pr === 'mailto:') r = { t: 'mail', u };
  else if (pr === 'javascript:') r = { t: 'js', u };
  else if (pr === 'data:' || pr === 'blob:' || pr === 'tel:' || pr === 'sms:' || pr === 'about:') r = { t: 'special', u };
  else r = { t: 'bad', u, why: 'protocol ' + pr };
  rcache.set(key, r); return r;
}

/* ---------- rutele SPA (din js/app.js și date), pentru legăturile #/… ---------- */
const SPA = { routes: null, cats: null, posts: null, src: null, from: null };
(function () {
  /* tabelul de rute din js/app.js al site-ului; dacă e minificat (nume schimbate), din js/app.js al depozitului în care stă acest script */
  const siteApp = readIf('js/app.js'); if (!siteApp) return;            // site fără aplicație: nu validăm rutele #/…
  let repo = null; try { repo = fs.readFileSync(new URL('../js/app.js', import.meta.url), 'utf8'); } catch (e) { }
  for (const [label, app] of [['site', siteApp], ['depozit', repo]]) {
    if (!app) continue;
    const i = app.indexOf('function route('); if (i < 0) continue;
    const j = app.indexOf('var y = scrollY', i), seg = app.slice(i, j > 0 ? j : i + 3000);
    const rs = new Set([...seg.matchAll(/\bk\s*===?\s*(['"])([a-z0-9-]+)\1/g)].map(m => m[2])); rs.add('');
    if (rs.size < 4) continue;
    SPA.routes = rs; SPA.from = label;
    const sm = /\bSRC\s*=\s*\{([^}]*)\}/.exec(app); if (sm) SPA.src = new Set([...sm[1].matchAll(/([a-z]+)\s*:/g)].map(m => m[1]).concat('edit'));
    break;
  }
})();
function checkRoute(frag, file, off, src, raw) {
  if (!SPA.routes) return;
  S.routes++;
  const p = frag.replace(/^\/+/, '').split('?')[0].split('/');
  if (!SPA.routes.has(p[0])) return add('spa-route', file, off, src, raw, 'rută necunoscută: „' + p[0] + '” (rute: ' + [...SPA.routes].filter(Boolean).join(', ') + ')');
  if (p[0] === 'portofoliu' && p[1] && SPA.cats && !SPA.cats.has(p[1])) add('spa-route', file, off, src, raw, 'categorie necunoscută sau dezactivată: „' + p[1] + '”');
  if (p[0] === 'blog' && p[1] && SPA.posts && !SPA.posts.has(p[1])) add('spa-route', file, off, src, raw, 'articol necunoscut: „' + p[1] + '”');
  if (p[0] === 'social' && p[1] && SPA.src && !SPA.src.has(p[1])) add('spa-route', file, off, src, raw, 'sursă socială necunoscută: „' + p[1] + '”');
}

/* ---------- verificarea unei referințe (comună HTML / CSS / JSON-LD / sitemap / manifest) ----------
   kind: link (navigare) | res (resursă încărcată) | meta | conn (preconnect) | ld (JSON-LD) | sm (sitemap) | mf (manifest) | css | js | data */
const BROKEN = { link: 'broken-link', res: 'broken-resource', meta: 'broken-meta', ld: 'broken-jsonld', sm: 'broken-sitemap', mf: 'broken-manifest', css: 'broken-css', js: 'broken-js', data: 'broken-data' };
function checkRef(ctx, kind, src, rawIn, off) {
  const raw = String(rawIn).trim();
  const file = ctx.file;
  S.refs++; srcCount.set(src, (srcCount.get(src) || 0) + 1);
  if (raw === '') {
    if (src === 'a[href]' || src === 'area[href]') add('empty-href', file, off, src, '(vid)', 'href vid');
    else if (kind === 'res' && /\bsrc\b/.test(src)) add('broken-resource', file, off, src, '(vid)', 'atribut src vid');
    return null;
  }
  if (raw === '#') { if (kind === 'link') add('empty-href', file, off, src, '#', 'href="#" (placeholder)'); S.other++; return null; }
  const r = resolve(raw, ctx.base);
  const sub = kind === 'res' || kind === 'conn' || kind === 'css';          // subresursă sau cerere de rețea automată
  if (r.t === 'bad') { S.other++; add('invalid-url', file, off, src, raw, r.why ? 'URL neacceptat (' + r.why + ')' : 'URL care nu se poate interpreta'); return null; }
  if (r.t === 'js') { S.other++; add('javascript-url', file, off, src, raw.slice(0, 60), 'URL javascript:'); return null; }
  if (r.t === 'special') { S.other++; return null; }
  if (r.t === 'mail') {
    S.other++;
    const addrs = decodeURIComponent(r.u.pathname.replace(/%(?![0-9a-f]{2})/gi, '%25')).split(',').map(s => s.trim()).filter(Boolean);
    if (!addrs.length || !addrs.every(a => /^[^\s@,<>]+@[^\s@,<>]+\.[^\s@,<>]{2,}$/.test(a))) add('invalid-url', file, off, src, raw, 'adresă mailto: greșită');
    return null;
  }
  const u = r.u;
  if (/^(localhost|127\.|0\.0\.0\.0|\[::1\]|.*\.localhost$|.*\.local$)/i.test(u.hostname)) { S.other++; add('invalid-url', file, off, src, raw, 'adresă locală (' + u.hostname + ')'); return null; }
  if (u.protocol === 'http:') add(sub ? 'mixed-content' : 'insecure-link', file, off, src, raw, sub ? 'subresursă prin http://' : 'link prin http:// (necriptat)');
  if (r.t === 'ext') {
    S.external++;
    noteExt(u, ctx.kindLabel || kind, file);
    if (sub && !ctx.allowExt) add('external-resource', file, off, src, raw, 'resursă de la terți: ' + u.hostname);
    return null;
  }
  /* intern */
  S.internal++;
  if (r.st === 'missing' || r.st === 'badenc' || r.st === 'noindex') {
    const why = r.st === 'noindex' ? 'directorul există, dar fără index.html' : r.st === 'badenc' ? 'codare procentuală invalidă' : 'nu există în site (' + decodeURIComponent((u.pathname + '').replace(/%(?![0-9a-f]{2})/gi, '%25')) + ')';
    add(BROKEN[kind === 'conn' ? 'res' : kind] || 'broken-link', file, off, src, raw, why);
    return r;
  }
  used.add(r.file);
  if (r.st === 'dirslash' && kind === 'link') add('dir-no-slash', file, off, src, raw, 'director fără „/” final');
  if (ctx.file !== r.file && /\.html?$/.test(r.file) && (kind === 'link' || ctx.mapRef)) inbound.add(r.file);
  if (r.frag !== undefined && r.frag !== '' && r.frag !== 'top') {
    if (r.frag[0] === '/') checkRoute(r.frag, file, off, src, raw);
    else if (/\.html?$/.test(r.file)) pendingAnchors.push({ file, off, src, raw, target: r.file, frag: r.frag });
  }
  return r;
}

/* ---------- CSS: url() și @import ---------- */
function cssRefs(text) {
  const t = text.replace(/\/\*[\s\S]*?\*\//g, m => ' '.repeat(m.length)), out = [];
  const re = /url\(\s*(?:"([^"]*)"|'([^']*)'|([^)\s"']+))\s*\)|@import\s+(?:"([^"]*)"|'([^']*)')/g;
  for (let m; (m = re.exec(t));) { const v = m[1] ?? m[2] ?? m[3] ?? m[4] ?? m[5]; if (v && v[0] !== '#' && !/^data:/i.test(v)) out.push([v, m.index]); }
  return out;
}

/* ---------- JSON-LD ---------- */
const SCHEMA_VOCAB = /^https?:\/\/(?:www\.)?schema\.org(?:\/|$)/;
function walkLd(v, cb, key) {
  if (typeof v === 'string') { if (key !== '@context' && /^(?:https?:)?\/\//.test(v) && !SCHEMA_VOCAB.test(v)) cb(v, key); return; }
  if (Array.isArray(v)) { for (const x of v) walkLd(x, cb, key); return; }
  if (v && typeof v === 'object') for (const k of Object.keys(v)) walkLd(v[k], cb, k);
}

/* ---------- scanner HTML (tolerant, fără dependențe) ---------- */
const VOID = new Set(['area', 'base', 'br', 'col', 'embed', 'hr', 'img', 'input', 'link', 'meta', 'param', 'source', 'track', 'wbr', 'command', 'keygen', 'basefont', 'bgsound', 'frame']);
const RAWEND = { script: /<\/script(?=[\s/>])/gi, style: /<\/style(?=[\s/>])/gi, title: /<\/title(?=[\s/>])/gi, textarea: /<\/textarea(?=[\s/>])/gi, xmp: /<\/xmp(?=[\s/>])/gi };
const NAME_RE = /[A-Za-z][^\s/>]*/y, ATTR_RE = /([^\s"'<>/=]+)(?:\s*=\s*(?:"([^"]*)"|'([^']*)'|([^\s"'=<>`]+)))?/y;
function readAttrs(h, i) {
  const a = [], n = h.length;
  for (;;) {
    while (i < n) { const c = h.charCodeAt(i); if (c === 32 || c === 9 || c === 10 || c === 13 || c === 12 || c === 47) i++; else break; }
    if (i >= n) return { a, end: n };
    if (h.charCodeAt(i) === 62) return { a, end: i + 1 };
    ATTR_RE.lastIndex = i; const m = ATTR_RE.exec(h);
    if (!m) { i++; continue; }
    a.push(m[1].toLowerCase(), m[2] ?? m[3] ?? m[4] ?? '', m.index);
    i = ATTR_RE.lastIndex;
  }
}
function scan(h, cb) {
  const n = h.length; let i = 0;
  while (i < n) {
    const lt = h.indexOf('<', i);
    if (lt < 0) { cb.text(i, n); return; }
    if (lt > i) cb.text(i, lt);
    const c = h.charCodeAt(lt + 1);
    if (c === 33) {
      if (h.charCodeAt(lt + 2) === 45 && h.charCodeAt(lt + 3) === 45) { const e = h.indexOf('-->', lt + 4); i = e < 0 ? n : e + 3; }
      else { const e = h.indexOf('>', lt + 2); i = e < 0 ? n : e + 1; }
      continue;
    }
    if (c === 63) { const e = h.indexOf('>', lt + 2); i = e < 0 ? n : e + 1; continue; }
    if (c === 47) {
      NAME_RE.lastIndex = lt + 2; const m = NAME_RE.exec(h), e = h.indexOf('>', lt + 2);
      if (m) cb.end(m[0].toLowerCase(), lt);
      i = e < 0 ? n : e + 1; continue;
    }
    if ((c >= 65 && c <= 90) || (c >= 97 && c <= 122)) {
      NAME_RE.lastIndex = lt + 1; const m = NAME_RE.exec(h), name = m[0].toLowerCase();
      const t = readAttrs(h, lt + 1 + m[0].length), self = h.charCodeAt(t.end - 2) === 47;
      cb.start(name, t.a, lt, self);
      i = t.end;
      const re = RAWEND[name];
      if (re && !self) {
        re.lastIndex = i; const mm = re.exec(h), ce = mm ? mm.index : n;
        if (name === 'title' || name === 'textarea') cb.text(i, ce); else cb.raw(name, t.a, i, ce);
        i = ce;
      }
      continue;
    }
    cb.text(lt, lt + 1); i = lt + 1;
  }
}

const IMG_META = new Set(['og:image', 'og:image:url', 'og:image:secure_url', 'twitter:image', 'twitter:image:src', 'og:video', 'og:video:url', 'og:video:secure_url', 'og:audio', 'twitter:player', 'msapplication-tileimage']);
const PAGE_META = new Set(['og:url', 'twitter:url']);
const RES_LINK = /^(?:stylesheet|icon|shortcut|apple-touch-icon|apple-touch-icon-precomposed|mask-icon|manifest|preload|prefetch|modulepreload|image_src)$/;
const CONN_LINK = /^(?:preconnect|dns-prefetch|prerender)$/;
const IDREF_ATTRS = new Set(['for', 'aria-labelledby', 'aria-describedby', 'aria-controls', 'aria-owns', 'aria-activedescendant', 'list']);
const NBSP = /&nbsp;|&#160;|&#xa0;/gi;

const pageInfo = [];      // pentru 404 și statistici
function processHtml(file) {
  const h = readIf(file); S.pages++;
  const docU = docUrl(file);
  const refs = [], idrefs = [], ids = new Set(), seenIds = new Set(), lds = [], styles = [];
  const stack = []; let hidden = 0, curA = null, baseRaw = null, baseOff = -1, firstRefOff = Infinity, robots = null;
  const closeA = () => { const a = curA; curA = null; if (a && !a.name) add('link-no-name', file, a.off, 'a[href]', a.raw, 'link fără text sau nume accesibil'); };
  const cb = {
    text(f, t) {
      if (!curA || curA.name || hidden > curA.hid) return;
      const s = h.slice(f, t);
      if (/[^\s\u00a0]/.test(s.indexOf('&') < 0 ? s : s.replace(NBSP, ' '))) curA.name = true;
    },
    raw(name, a, f, t) {
      if (name === 'style') { styles.push([f, h.slice(f, t)]); return; }
      if (name !== 'script') return;
      let type = ''; for (let k = 0; k < a.length; k += 3) if (a[k] === 'type') type = a[k + 1].toLowerCase();
      if (type === 'application/ld+json') lds.push([f, h.slice(f, t)]);
    },
    end(name, off) {
      let k = stack.length - 1;
      while (k >= 0 && stack[k].n !== name) k--;
      if (k < 0) return;
      while (stack.length > k) { const e = stack.pop(); if (e.h) hidden--; if (curA && curA.entry === e) closeA(); }
    },
    start(name, a, off, self) {
      const get = k => { for (let q = 0; q < a.length; q += 3) if (a[q] === k) return a[q + 1]; return null; };
      const has = k => { for (let q = 0; q < a.length; q += 3) if (a[q] === k) return true; return false; };
      /* id, ancore numite, idref-uri */
      const id = get('id');
      if (id !== null && id !== '') { S.ids++; if (seenIds.has(id)) add('duplicate-id', file, off, name + '#id', id, 'id duplicat „' + id + '”'); else { seenIds.add(id); ids.add(id); } }
      if (name === 'a') { const nm = get('name'); if (nm) ids.add(nm); }
      for (let q = 0; q < a.length; q += 3) {
        const an = a[q];
        if (IDREF_ATTRS.has(an)) { for (const x of a[q + 1].split(/\s+/)) if (x) idrefs.push([an, x, off]); }
        else if (an === 'style' && a[q + 1].indexOf('url(') >= 0) styles.push([a[q + 2], a[q + 1], true]);
      }
      const ah = get('aria-hidden') === 'true' || has('hidden') || /display\s*:\s*none/i.test(get('style') || '');
      /* nume accesibil pentru linkul curent */
      if (curA && !curA.name && hidden <= curA.hid && !ah) {
        if (name === 'img' && (get('alt') || '').trim()) curA.name = true;
        else { const al = get('aria-label'); if (al && al.trim()) curA.name = true; }
      }
      const R = (kind, src, raw, o) => { if (raw !== null) { if (off < firstRefOff) firstRefOff = off; refs.push([kind, src, decode(raw).trim(), o === undefined ? off : o]); } };
      switch (name) {
        case 'base': if (baseRaw === null) { baseRaw = get('href'); baseOff = off; } break;
        case 'a': {
          if (curA) closeA();
          const href = get('href');
          R('link', 'a[href]', href);
          if (href !== null && !ah) {
            const lab = (get('aria-label') || '').trim() || (get('aria-labelledby') || '').trim() || (get('title') || '').trim();
            curA = { off, raw: href, name: !!lab, hid: hidden, entry: null };
          }
          break;
        }
        case 'area': R('link', 'area[href]', get('href')); if (has('href') && get('alt') === null && !(get('aria-label') || '').trim()) add('img-no-alt', file, off, 'area[alt]', get('href'), '<area href> fără alt'); break;
        case 'form': R('link', 'form[action]', get('action')); break;
        case 'blockquote': case 'q': case 'ins': case 'del': R('link', name + '[cite]', get('cite')); break;
        case 'link': {
          const rel = (get('rel') || '').toLowerCase().split(/\s+/).filter(Boolean), href = get('href');
          const kind = rel.some(r => RES_LINK.test(r)) ? 'res' : rel.some(r => CONN_LINK.test(r)) ? 'conn' : 'meta';
          R(kind, 'link[' + (rel.join(' ') || 'rel') + ']', href);
          const iss = get('imagesrcset'); if (iss) for (const u of parseSrcset(iss)) R('res', 'link[imagesrcset]', u);
          break;
        }
        case 'meta': {
          const key = (get('property') || get('name') || '').toLowerCase(), c = get('content');
          if (key === 'robots') robots = (c || '').toLowerCase();
          if (c !== null && (IMG_META.has(key) || PAGE_META.has(key))) {
            R('meta', 'meta[' + key + ']', c);
            if (IMG_META.has(key) && ORIGIN && !/^(?:https?:)?\/\//i.test(c.trim()) && !/^data:/i.test(c.trim())) add('meta-relative', file, off, 'meta[' + key + ']', c, 'URL relativ în meta');
          }
          if ((get('http-equiv') || '').toLowerCase() === 'refresh' && c) { const m = /url\s*=\s*['"]?([^'";]+)/i.exec(c); if (m) R('link', 'meta[refresh]', m[1].trim()); }
          break;
        }
        case 'img': {
          R('res', 'img[src]', get('src')); const ss = get('srcset'); if (ss !== null) for (const u of parseSrcset(ss)) R('res', 'img[srcset]', u);
          if (get('alt') === null && !(get('aria-label') || '').trim() && !(get('aria-labelledby') || '').trim() && !/^(?:presentation|none)$/i.test(get('role') || '') && !(get('title') || '').trim()) add('img-no-alt', file, off, 'img[alt]', get('src') || '(fără src)', '<img> fără alt');
          break;
        }
        case 'source': R('res', 'source[src]', get('src')); { const ss = get('srcset'); if (ss !== null) for (const u of parseSrcset(ss)) R('res', 'source[srcset]', u); } break;
        case 'script': R('res', 'script[src]', get('src')); break;
        case 'iframe': case 'frame': case 'embed': R('res', name + '[src]', get('src')); break;
        case 'object': R('res', 'object[data]', get('data')); break;
        case 'video': R('res', 'video[src]', get('src')); R('res', 'video[poster]', get('poster')); break;
        case 'audio': case 'track': R('res', name + '[src]', get('src')); break;
        case 'input': if ((get('type') || '').toLowerCase() === 'image') { R('res', 'input[src]', get('src')); if (get('alt') === null && !(get('aria-label') || '').trim()) add('img-no-alt', file, off, 'input[alt]', get('src') || '(fără src)', '<input type=image> fără alt'); } break;
        case 'use': case 'image': R('res', name + '[href]', get('href') !== null ? get('href') : get('xlink:href')); break;
        default:
      }
      if (!VOID.has(name) && !self) {
        const e = { n: name, h: ah }; stack.push(e); if (ah) hidden++;
        if (name === 'a' && curA && !curA.entry) curA.entry = e;
      }
    },
  };
  scan(h, cb);
  if (curA) closeA();

  /* baza documentului */
  let baseU = docU;
  if (baseRaw !== null) {
    try { baseU = new URL(decode(baseRaw).trim(), docU); baseU.hash = ''; } catch (e) { add('invalid-url', file, baseOff, 'base[href]', baseRaw, '<base href> care nu se poate interpreta'); }
    if (baseOff > firstRefOff) add('invalid-url', file, baseOff, 'base[href]', baseRaw, '<base> apare după alte elemente cu URL-uri (browserul îl ignoră pentru ele)');
  }
  const ctx = { file, base: baseU, docU };
  for (const [kind, src, raw, off] of refs) {
    /* href="#id" sub <base> care duce altundeva: nu face salt în pagină */
    if (kind === 'link' && raw.length > 1 && raw[0] === '#' && raw[1] !== '/' && baseU.pathname + baseU.search !== docU.pathname + docU.search)
      add('base-fragment', file, off, src, raw, 'href="' + raw + '" duce la ' + baseU.pathname + raw + ', nu în această pagină');
    checkRef(ctx, kind, src, raw, off);
  }
  for (const [f, css0, inline] of styles) for (const [raw, o] of cssRefs(inline ? decode(css0) : css0)) checkRef({ ...ctx, kindLabel: 'css' }, 'css', inline ? 'style[url]' : '<style> url()', raw, f + o);
  for (const [f, json] of lds) {
    let j; try { j = JSON.parse(json); } catch (e) { add('jsonld-invalid', file, f, 'script[ld+json]', 'script[ld+json]', 'JSON-LD invalid: ' + e.message.slice(0, 120)); continue; }
    walkLd(j, (v, key) => checkRef({ ...ctx, base: docU, kindLabel: 'jsonld', allowExt: true }, 'ld', 'jsonld:' + (key || '?'), v, f));
  }
  for (const [an, x, off] of idrefs) if (!ids.has(x)) add('broken-idref', file, off, an, x, an + ' → #' + x + ' nu există în pagină');
  docIds.set(file, ids);
  if (file === '404.html') pageInfo.push({ file, robots, base: baseRaw === null ? null : decode(baseRaw).trim(), refs });
}
function parseSrcset(s) {
  const out = []; let i = 0; const n = s.length;
  while (i < n) {
    while (i < n && /[\s,]/.test(s[i])) i++;
    if (i >= n) break;
    let j = i; while (j < n && !/\s/.test(s[j])) j++;
    let u = s.slice(i, j); i = j;
    if (u.endsWith(',')) u = u.replace(/,+$/, ''); else { while (i < n && s[i] !== ',') i++; }
    if (u) out.push(u);
  }
  return out;
}

/* ---------- date (js/data.js, articles.js, social.js) + limbi ---------- */
const dataRefs = { active: new Set(), all: new Set() };
function evalData(offDisabled) {
  const ctx = { window: {} }; ctx.window.window = ctx.window; ctx.self = ctx.window; vm.createContext(ctx);
  const ran = [];
  for (const f of ['js/data.js', 'js/articles.js', 'js/social.js']) {
    let src = readIf(f); if (src === null) continue;
    if (offDisabled && f === 'js/data.js') {
      /* golește lista EDART_OFF (categorii dezactivate) ca să vedem și resursele lor; merge și pe cod minificat */
      const mo = /EDART_OFF\s*=\s*([A-Za-z_$][\w$]*)/.exec(src); if (!mo) return null;
      const v = mo[1].replace(/\$/g, '\\$'), pre = src.slice(0, mo.index), re = new RegExp('\\b' + v + '\\s*=\\s*\\[[^\\]]*\\]', 'g');
      let last = null; for (let q; (q = re.exec(pre));) last = q;
      if (!last) return null;
      src = pre.slice(0, last.index) + mo[1] + '=[]' + pre.slice(last.index + last[0].length) + src.slice(mo.index);
    }
    try { vm.runInContext(src, ctx, { filename: f, timeout: 30000 }); ran.push(f); } catch (e) { add('broken-data', f, -1, 'eval', f, 'nu se poate evalua ' + f + ': ' + String(e.message).slice(0, 100)); }
  }
  return { w: ctx.window, ran };
}
const URLTXT = /https?:\/\/[^\s<>"')\]}]+/g;
function walkData(w, seen) {
  const stackPath = [];
  const pathStr = () => stackPath.map((p, i) => (typeof p === 'number' ? '[' + p + ']' : (i ? '.' : '') + p)).join('');
  const root = { EDART: w.EDART, EDART_SOCIAL: w.EDART_SOCIAL, EDART_DIM: w.EDART_DIM };
  const visited = new Set();
  const visit = (v, inDim) => {
    if (typeof v === 'string') {
      const m = /^(?:\.\/)?(media\/.+)$/.exec(v);
      if (m && !/\s/.test(v)) seen.refs.set(m[1], seen.refs.get(m[1]) || pathStr());
      if (/^https?:\/\//.test(v) && !/\s/.test(v)) seen.urls.push([v, pathStr(), false]);
      else if (v.length > 12 && v.indexOf('://') > 0) for (const u of v.match(URLTXT) || []) seen.urls.push([u.replace(/[.,;:!?]+$/, ''), pathStr(), true]);
      return;
    }
    if (!v || typeof v !== 'object' || visited.has(v)) return; visited.add(v);
    if (Array.isArray(v)) { for (let i = 0; i < v.length; i++) { stackPath.push(i); visit(v[i], inDim); stackPath.pop(); } return; }
    for (const k of Object.keys(v)) {
      if (inDim && /^media\//.test(k)) seen.dimKeys.set(k, pathStr() || 'EDART_DIM');
      stackPath.push(k); visit(v[k], inDim || k === 'EDART_DIM'); stackPath.pop();
    }
  };
  visit(root, false);
}
function dataChecks() {
  const A = evalData(false); if (!A) return;
  S.dataFiles = A.ran.length;
  const act = { refs: new Map(), urls: [], dimKeys: new Map() }; walkData(A.w, act); S.dataRefs = act.refs.size;
  const B = evalData(true), all = { refs: new Map(), urls: [], dimKeys: new Map() };
  if (B) walkData(B.w, all); else for (const [k, v] of act.refs) all.refs.set(k, v);
  const E = A.w.EDART || {};
  SPA.cats = Array.isArray(E.categories) && E.categories.length ? new Set(E.categories.map(c => c.id)) : null;
  SPA.posts = Array.isArray(E.posts) && E.posts.length ? new Set(E.posts.map(p => p.id)) : null;
  const srcOf = p => (/^EDART_SOCIAL/.test(p) ? 'js/social.js' : /posts\[\d+\]\.full/.test(p) ? 'js/articles.js' : 'js/data.js');
  const mark = (rel, p, active) => {
    S.refs++;
    const f = rel.replace(/[?#].*$/, '');
    const ok = files.has(f);
    if (ok) { used.add(f); if (!active) dataRefs.all.add(f); else dataRefs.active.add(f); return ok; }
    if (active) add('broken-data', srcOf(p), -1, p.replace(/\[\d+\]/g, '[]').replace(/^(EDART_SOCIAL|EDART)\./, ''), f, 'lipsește pe disc: ' + f + ' (' + p + ')');
    return false;
  };
  for (const [rel, p] of act.refs) {
    const ok = mark(rel, p, true);
    const m = /^media\/(20\d\d)\/(.+)$/.exec(rel);
    if (m && ok) {
      S.thumbs = (S.thumbs || 0) + 2;
      for (const th of ['media/t/' + m[1] + '/' + m[2] + '.webp', 'media/t2/' + m[1] + '/' + m[2] + '.webp']) {
        if (files.has(th)) used.add(th); else add('thumb-missing', 'js/data.js', -1, 'miniatură ' + th.split('/').slice(0, 2).join('/'), th, 'lipsește miniatura pentru ' + rel + ' (' + p + ')');
      }
    }
  }
  for (const [rel] of all.refs) if (!act.refs.has(rel) && files.has(rel)) {
    dataRefs.all.add(rel);
    const m = /^media\/(20\d\d)\/(.+)$/.exec(rel);
    if (m) for (const th of ['media/t/' + m[1] + '/' + m[2] + '.webp', 'media/t2/' + m[1] + '/' + m[2] + '.webp']) if (files.has(th)) dataRefs.all.add(th);
  }
  for (const [k, p] of act.dimKeys) { if (files.has(k)) used.add(k); else add('broken-data', 'js/data.js', -1, 'EDART_DIM[cheie]', k, 'cheie EDART_DIM fără fișier: ' + k); }
  /* URL-uri externe din date */
  for (const [u, p, inText] of act.urls) { try { const x = new URL(u); if (x.hostname === HOST) { const r = lookup(x.pathname); if (r.st !== 'ok' && r.st !== 'dirslash') add('broken-data', srcOf(p), -1, p.replace(/\[\d+\]/g, '[]'), u, 'URL propriu lipsă: ' + u); else used.add(r.file); } else { noteExt(x, inText ? 'data-text' : 'data', srcOf(p)); S.external++; } if (x.protocol === 'http:' && !inText) add('insecure-link', srcOf(p), -1, p.replace(/\[\d+\]/g, '[]'), u, 'URL http:// în date'); } catch (e) { } }
}
function jsAndLangChecks() {
  const OWN = new RegExp('https?://' + HOST.replace(/[.]/g, '\\.') + '(/[^\\s\'"`)<>\\\\]*)?', 'g');
  /* literale de căi în JS (în afara fișierelor de date) */
  const PATHLIT = /(['"`])((?:\.\/)?(?:(?:media|css|js|fonts|i18n|\.well-known)\/[^'"`\s\\]*\.[A-Za-z0-9]{2,5}|(?:icon|favicon|apple-touch-icon|og-default)[A-Za-z0-9_.-]*\.(?:png|jpe?g|webp|svg|ico)))\1/g;
  for (const f of [...files].filter(x => /^js\/[^/]+\.js$/.test(x))) {
    if (/^js\/(data|articles|social)\.js$/.test(f)) continue;
    const t = readIf(f); OWN.lastIndex = 0;
    for (let m; (m = PATHLIT.exec(t));) {
      const rel = m[2].replace(/^\.\//, '').replace(/[?#].*$/, '');
      if (/\$\{/.test(rel)) continue;
      S.refs++;
      if (files.has(rel)) used.add(rel); else add('broken-js', f, m.index, 'literal în JS', rel, 'lipsește: ' + rel);
    }
    for (let m; (m = OWN.exec(t));) { const x = lookup(m[1] || '/'); if (x.st === 'ok' || x.st === 'dirslash') used.add(x.file); else add('broken-js', f, m.index, 'URL propriu în JS', m[0], 'lipsește: ' + m[0]); }
    for (const u of t.match(URLTXT) || []) { try { const x = new URL(u.replace(/[.,;:!?'"`)]+$/, '')); if (x.hostname !== HOST && !/^(?:www\.)?w3\.org$/.test(x.hostname)) noteExt(x, 'js', f); } catch (e) { } }
  }
  /* limbi declarate: dicționare */
  const I = readIf('js/i18n.js'); if (!I) return;
  const list = n => { const m = new RegExp('var ' + n + ' = \\[([^\\]]*)\\]').exec(I); return m ? (m[1].match(/[a-z]{2,3}/g) || []) : []; };
  for (const c of list('READY')) if (c !== 'ro') { S.refs++; const f = 'i18n/' + c + '.js'; if (files.has(f)) used.add(f); else add('broken-data', 'js/i18n.js', -1, 'READY', f, 'limbă declarată fără dicționar: ' + f); }
  for (const c of list('SOCL')) if (c !== 'ro') { S.refs++; const f = 'i18n/social/' + c + '.json'; if (files.has(f)) used.add(f); else add('broken-data', 'js/i18n.js', -1, 'SOCL', f, 'limbă declarată fără dicționar social: ' + f); }
}

/* ---------- sitemap, manifest, robots ---------- */
function sitemapChecks(file) {
  const t = readIf(file); S.sitemaps++;
  const seen = new Set(), ctx = { file, base: new URL(FAKE + '/' + file), kindLabel: 'sitemap', mapRef: true };
  const reLoc = /<loc>\s*([^<]*?)\s*<\/loc>/g, reAlt = /<xhtml:link\b[^>]*?\bhref\s*=\s*(?:"([^"]*)"|'([^']*)')/g;
  const chk = (raw, src, off) => {
    const v = decode(raw);
    let u; try { u = new URL(v); } catch (e) { return add('broken-sitemap', file, off, src, v, 'URL absolut invalid'); }
    if (u.protocol !== 'https:' && u.protocol !== 'http:') return add('broken-sitemap', file, off, src, v, 'URL fără http(s)');
    if (u.hostname !== HOST) { if (ORIGIN) add('broken-sitemap', file, off, src, v, 'în afara originii ' + ORIGIN); return; }
    if (u.protocol === 'http:') add('insecure-link', file, off, src, v, 'URL http:// în sitemap');
    checkRef(ctx, 'sm', src, v, off);
  };
  for (let m; (m = reLoc.exec(t));) { const v = decode(m[1]); if (seen.has(v)) add('broken-sitemap', file, m.index, 'sitemap:loc', v, 'URL duplicat în sitemap'); seen.add(v); chk(m[1], 'sitemap:loc', m.index); }
  for (let m; (m = reAlt.exec(t));) chk(m[1] ?? m[2], 'sitemap:xhtml:link', m.index);
  return seen;
}
function manifestChecks(file) {
  const t = readIf(file); S.manifests++;
  let j; try { j = JSON.parse(t); } catch (e) { return add('broken-manifest', file, -1, 'manifest', file, 'JSON invalid: ' + e.message.slice(0, 100)); }
  const mu = new URL(FAKE + '/' + file), ctx = { file, base: mu, kindLabel: 'manifest' };
  const chk = (raw, src) => { if (typeof raw === 'string') return checkRef(ctx, 'mf', 'manifest:' + src, raw, -1); };
  const icons = (arr, src) => { for (const ic of arr || []) { const r = chk(ic && ic.src, src); if (r && r.t === 'int' && r.st !== 'missing') pngSize(r.file, ic.sizes, file, src); } };
  icons(j.icons, 'icons'); icons(j.screenshots, 'screenshots');
  for (const s of j.shortcuts || []) { chk(s.url, 'shortcuts.url'); icons(s.icons, 'shortcuts.icons'); }
  if (j.start_url) chk(j.start_url, 'start_url'); if (j.scope) chk(j.scope, 'scope');
  if (j.share_target && j.share_target.action) chk(j.share_target.action, 'share_target.action');
  if (j.start_url) { try { const su = new URL(j.start_url, mu), sc = new URL(j.scope || '.', mu); if (!su.pathname.startsWith(sc.pathname)) add('broken-manifest', file, -1, 'manifest:start_url', j.start_url, 'start_url este în afara scope-ului (' + sc.pathname + ')'); } catch (e) { } }
  for (const k of ['name', 'short_name', 'icons', 'start_url', 'display']) if (j[k] === undefined) add('broken-manifest', file, -1, 'manifest:' + k, k, 'câmp lipsă: ' + k);
  if (Array.isArray(j.icons) && !j.icons.some(i => /\b192x192\b/.test(i.sizes || '')) ) add('broken-manifest', file, -1, 'manifest:icons', '192x192', 'lipsește o pictogramă 192x192 (instalare PWA)');
  if (Array.isArray(j.icons) && !j.icons.some(i => /\b512x512\b/.test(i.sizes || ''))) add('broken-manifest', file, -1, 'manifest:icons', '512x512', 'lipsește o pictogramă 512x512 (instalare PWA)');
}
function pngSize(rel, sizes, mfile, src) {
  if (!/\.png$/i.test(rel) || !sizes || !/^\d+x\d+$/.test(sizes)) return;
  try {
    const fd = fs.openSync(path.join(ROOT, rel), 'r'), b = Buffer.alloc(24); fs.readSync(fd, b, 0, 24, 0); fs.closeSync(fd);
    if (b.toString('latin1', 1, 4) !== 'PNG') return add('broken-manifest', mfile, -1, 'manifest:' + src, rel, rel + ' nu este PNG valid');
    const w = b.readUInt32BE(16), hgt = b.readUInt32BE(20);
    if (sizes !== w + 'x' + hgt) add('broken-manifest', mfile, -1, 'manifest:' + src, rel, rel + ' are ' + w + '×' + hgt + ', manifestul declară ' + sizes);
  } catch (e) { }
}

/* ---------- 404.html ---------- */
function check404() {
  const f = '404.html'; if (!files.has(f)) return;
  const pi = pageInfo.find(p => p.file === f); if (!pi) return;
  const bad = m => add('page-404', f, -1, '404', m, m);
  if (!pi.robots || !/\bnoindex\b/.test(pi.robots)) bad('lipsește <meta name="robots" content="noindex…">');
  const bh = pi.base;
  if (bh === null) {
    /* fără <base>: referințele relative ar da rezultate diferite la adâncimi diferite */
    const rel = pi.refs.filter(([k, s, raw]) => { const t = decode(raw).trim(); return t && !/^(?:[a-z][a-z0-9+.-]*:|\/|#)/i.test(t) && !(k === 'meta'); });
    if (rel.length) bad('fără <base href="/"> și cu ' + rel.length + ' referințe relative (ex. „' + decode(rel[0][2]).slice(0, 40) + '”): se strică pe /ja/nu-exista/ sau /articol/x/y/z/');
  } else if (!/^\//.test(bh) && !/^https?:\/\//i.test(bh)) bad('<base href="' + bh + '" este relativ: depinde de adâncimea URL-ului cerut');
  /* simulare: rezolvă fiecare referință la 3 adâncimi; rezultatul trebuie să fie același și să existe */
  const depths = ['/ja/nu-exista/', '/articol/x/y/z/', '/nu-exista'];
  let outbound = 0;
  for (const [kind, src, raw] of pi.refs) {
    const t = decode(raw).trim(); if (!t || /^(?:data:|mailto:|tel:|javascript:)/i.test(t)) continue;
    const res = depths.map(d => { try { let b = new URL(d, FAKE); if (bh !== null) b = new URL(bh, b); const u = new URL(t, b); u.hash = ''; u.search = ''; return u.href; } catch (e) { return 'ERR'; } });
    if (new Set(res).size > 1) { bad('referința „' + t.slice(0, 60) + '” (' + src + ') se rezolvă diferit după adâncime: ' + res.map(x => x.replace(FAKE, '')).join(' | ')); continue; }
    if (kind === 'link' && src === 'a[href]' && !t.startsWith('#')) { try { const u = new URL(res[0]); if (u.hostname === HOST || u.protocol === 'https:' || u.protocol === 'http:') outbound++; } catch (e) { } }
  }
  if (!outbound) bad('niciun link de ieșire către alte pagini');
  /* linkurile din conținutul principal (nu din antet/subsol) trebuie să existe: sunt verificate deja ca orice link; aici doar statistica */
  const m = /<main[^>]*>([\s\S]*?)<\/main>/.exec(fileText(f)); const mainLinks = m ? (m[1].match(/<a\s[^>]*href=/g) || []).length : 0;
  if (!mainLinks) bad('conținutul principal nu are niciun link (acasă / portofoliu)');
  S.page404 = { robots: pi.robots, base: bh, outbound, mainLinks };
}

/* ====================================================================== rulare ====================================================================== */
const t0 = Date.now();
const htmlFiles = [...files].filter(f => /\.html?$/i.test(f)).sort();
const cssFiles = [...files].filter(f => /\.css$/i.test(f));
if (opt.data) dataChecks();                       // întâi datele: completează SPA.cats / SPA.posts folosite la rutele #/…
for (const f of htmlFiles) processHtml(f);
for (const f of cssFiles) {
  S.css++; const base = new URL(FAKE + '/' + f.split('/').map(encodeURIComponent).join('/'));
  for (const [raw, off] of cssRefs(readIf(f))) checkRef({ file: f, base, kindLabel: 'css' }, 'css', 'css url()', raw, off);
}
const smFiles = [...files].filter(f => /(^|\/)sitemap[^/]*\.xml$/i.test(f)), smLocs = new Set();
for (const f of smFiles) for (const v of sitemapChecks(f) || []) smLocs.add(v);
for (const f of [...files].filter(f => /\.webmanifest$|(^|\/)manifest\.json$/i.test(f))) manifestChecks(f);
{ const rb = readIf('robots.txt'); if (rb) for (const m of rb.matchAll(/^\s*sitemap\s*:\s*(\S+)/gim)) checkRef({ file: 'robots.txt', base: new URL(FAKE + '/robots.txt'), kindLabel: 'robots' }, 'sm', 'robots.txt:Sitemap', m[1], m.index); }
if (opt.data) jsAndLangChecks();
check404();

/* ancore */
for (const p of pendingAnchors) {
  S.anchors++;
  const ids = docIds.get(p.target); if (!ids) continue;
  if (!ids.has(p.frag)) add('broken-anchor', p.file, p.off, p.src, p.raw, 'ancora #' + p.frag + ' nu există în ' + p.target);
}
/* pagini fără nicio legătură spre ele */
for (const v of smLocs) { try { const r = lookup(new URL(v).pathname); if (r.file) inbound.add(r.file); } catch (e) { } }
inbound.add('index.html');
for (const f of htmlFiles) if (!inbound.has(f) && !/^(404|edart-single)\.html$/.test(f)) add('orphan-page', f, -1, f.split('/').slice(0, f.startsWith('social/p/') ? 2 : 1).join('/') + '/…', f, 'nicio legătură spre pagină');

/* fișiere nefolosite din media/ și fonts/ */
let orphanFiles = null;
if (opt.orphans) {
  const sz = f => { try { return fs.statSync(path.join(ROOT, f)).size; } catch (e) { return 0; } };
  orphanFiles = [];
  for (const f of files) {
    if (!/^(?:media|fonts)\//.test(f) || used.has(f)) continue;
    const s = sz(f); if (s < opt.minKb * 1024) continue;
    orphanFiles.push({ file: f, kb: Math.round(s / 102.4) / 10, onlyDisabled: dataRefs.all.has(f) && !dataRefs.active.has(f) });
  }
  orphanFiles.sort((a, b) => b.kb - a.kb);
  for (const o of orphanFiles) add('orphan-file', o.file, -1, o.onlyDisabled ? 'doar în categorii dezactivate' : 'nereferit', o.file, o.kb + ' KB' + (o.onlyDisabled ? ' (referit doar de categoriile dezactivate EDART_OFF)' : ''));
}

/* inventarul URL-urilor externe */
if (opt.externals) {
  const arr = [...ext].map(([url, e]) => ({ url, host: new URL(url).hostname, count: e.n, kinds: [...e.kinds].sort(), files: e.files })).sort((a, b) => a.host.localeCompare(b.host) || a.url.localeCompare(b.url));
  fs.writeFileSync(opt.externals, JSON.stringify(arr, null, 1));
}

/* ====================================================================== raport ====================================================================== */
const order = { error: 0, warn: 1, info: 2 };
const types = Object.keys(TYPES).filter(keep);
const summary = types.map(t => { const f = F.get(t), sev = TYPES[t][0]; return { type: t, severity: sev, count: f ? f.n : 0, files: f ? f.files.size : 0, targets: f ? f.targets.size : 0 }; });
const nErr = summary.filter(s => s.severity === 'error').reduce((a, s) => a + s.count, 0), nWarn = summary.filter(s => s.severity === 'warn').reduce((a, s) => a + s.count, 0);
const failed = nErr > 0 || (opt.strict && nWarn > 0);
const exA = e => { const lc = lineCol(e.file, e.off); return { file: e.file, line: lc ? lc[0] : null, col: lc ? lc[1] : null, source: e.src, target: e.target, message: e.msg }; };
const hostCount = {}; for (const [url, e] of ext) { const h = new URL(url).hostname; hostCount[h] = (hostCount[h] || 0) + 1; }
const stats = { referencesBySource: Object.fromEntries([...srcCount].sort((a, b) => b[1] - a[1])), spaRoutes: SPA.routes ? [...SPA.routes].filter(Boolean) : null, spaRoutesFrom: SPA.from, dataRefsChecked: S.dataRefs || 0, thumbsChecked: S.thumbs || 0, directory: ROOT, origin: ORIGIN || null, pagesHtml: S.pages, cssFiles: S.css, sitemaps: S.sitemaps, manifests: S.manifests, dataFiles: S.dataFiles, filesInSite: files.size, referencesChecked: S.refs, internal: S.internal, external: S.external, otherSchemes: S.other, anchorsChecked: S.anchors, spaRoutesChecked: S.routes, idsSeen: S.ids, distinctExternalUrls: ext.size, ms: Date.now() - t0 };
if (S.page404) stats.page404 = S.page404;

if (opt.json) {
  const out = { ok: !failed, errors: nErr, warnings: nWarn, stats, summary, findings: {} };
  for (const t of types) { const f = F.get(t); if (!f) continue; out.findings[t] = { severity: TYPES[t][0], description: TYPES[t][1], count: f.n, files: f.files.size, distinctTargets: f.targets.size, bySource: Object.fromEntries([...f.src].sort((a, b) => b[1] - a[1])), topTargets: [...f.targets].sort((a, b) => b[1] - a[1]).slice(0, 10), examples: f.ex.map(exA) }; }
  if (orphanFiles) out.orphanFiles = orphanFiles;
  out.externalHosts = Object.fromEntries(Object.entries(hostCount).sort((a, b) => b[1] - a[1]));
  console.log(JSON.stringify(out, null, 1));
} else {
  const L = [];
  const nf = n => n.toLocaleString('ro-RO');
  L.push('link-check: ' + ROOT + (ORIGIN ? '  (origine ' + ORIGIN + ')' : '  (fără origine: orice URL absolut e extern)'));
  L.push('  verificat: ' + nf(S.pages) + ' pagini HTML · ' + S.css + ' CSS · ' + S.sitemaps + ' sitemap · ' + S.manifests + ' manifest · ' + S.dataFiles + ' fișiere de date · ' + nf(files.size) + ' fișiere în site');
  L.push('  referințe: ' + nf(S.refs) + ' (interne ' + nf(S.internal) + ' · externe ' + nf(S.external) + ' · mailto/tel/data/alte ' + nf(S.other) + ') · ancore #id ' + nf(S.anchors) + ' · rute SPA ' + nf(S.routes) + ' · id-uri ' + nf(S.ids) + ' · ' + ((Date.now() - t0) / 1000).toFixed(1) + ' s');
  L.push('');
  const mark = s => (s.count === 0 ? '✓' : s.severity === 'error' ? '✗' : s.severity === 'warn' ? '!' : 'i');
  for (const sev of ['error', 'warn', 'info']) {
    const rows = summary.filter(s => s.severity === sev && (s.count || sev !== 'info' || opt.orphans || s.type !== 'orphan-file'));
    if (!rows.length) continue;
    L.push({ error: 'ERORI', warn: 'AVERTISMENTE', info: 'INFORMATIV' }[sev]);
    for (const s of rows) L.push('  ' + mark(s) + ' ' + s.type.padEnd(18) + String(s.count).padStart(8) + (s.count ? '  în ' + s.files + ' fișiere, ' + s.targets + ' ținte distincte' : '') );
    L.push('');
  }
  for (const t of types) {
    const f = F.get(t); if (!f) continue;
    L.push('[' + t + '] ' + TYPES[t][0] + ' — ' + TYPES[t][1]);
    L.push('  total ' + nf(f.n) + ' în ' + nf(f.files.size) + ' fișiere, ' + nf(f.targets.size) + ' ținte distincte' + (f.src.size > 1 ? '; după sursă: ' + [...f.src].sort((a, b) => b[1] - a[1]).slice(0, 6).map(([k, v]) => k + '×' + v).join(', ') : ''));
    const top = [...f.targets].sort((a, b) => b[1] - a[1]);
    if (f.n > 3 && top.length && top[0][1] > 1) L.push('  cele mai frecvente ținte: ' + top.slice(0, 3).map(([k, v]) => '„' + (k.length > 60 ? k.slice(0, 57) + '…' : k) + '” ×' + v).join(' · '));
    const exs = f.ex.slice(0, opt.all ? f.ex.length : opt.examples);
    for (const e of exs) { const x = exA(e); L.push('    ' + x.file + (x.line ? ':' + x.line + ':' + x.col : '') + '  ' + x.source + ' → ' + (x.target == null ? '' : x.target.length > 90 ? x.target.slice(0, 87) + '…' : x.target) + (x.message && x.message !== x.target ? '  — ' + x.message.slice(0, 160) : '')); }
    if (!opt.all && f.n > exs.length && exs.length) L.push('    … și încă ' + nf(f.n - exs.length) + (f.targets.size > exs.length ? ' (' + (f.targets.size - exs.length) + ' ținte distincte nelistate)' : ''));
    L.push('');
  }
  if (S.page404) L.push('404.html: robots="' + (S.page404.robots || '-') + '", base="' + (S.page404.base === null ? '-' : S.page404.base) + '", linkuri de ieșire ' + S.page404.outbound + ', linkuri în conținut ' + S.page404.mainLinks + '\n');
  const hosts = Object.entries(hostCount).sort((a, b) => b[1] - a[1]);
  L.push('URL-uri externe distincte: ' + nf(ext.size) + ' pe ' + hosts.length + ' gazde' + (hosts.length ? ' — ' + hosts.slice(0, 8).map(([h, n]) => h + ' ' + n).join(', ') : '') + (opt.externals ? '  (inventar în ' + opt.externals + ')' : '  (--externals FIȘIER pentru inventar)'));
  L.push('');
  L.push(failed ? 'REZULTAT: ' + nErr + ' erori' + (nWarn ? ', ' + nWarn + ' avertismente' : '') + (opt.strict && !nErr ? ' (cu --strict)' : '') : 'REZULTAT: fără erori' + (nWarn ? ' (' + nWarn + ' avertismente)' : ''));
  console.log(L.join('\n'));
}
process.exitCode = failed ? 1 : 0;
