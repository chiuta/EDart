#!/usr/bin/env node
/* Autotest pentru tools/link-check.mjs: construiește într-un director temporar un mini-site cu defecte cunoscute și verifică
   că fiecare tip de problemă este găsit de exact atâtea ori cât trebuie, apoi că un site curat dă cod de ieșire 0.
   Rulare: node tools/link-check-selftest.mjs   (cod de ieșire 0 = tot în regulă) */
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { spawnSync } from 'node:child_process';

const BROKEN = {
 "CNAME": "edart.test\n",
 "index.html": "<!doctype html><html lang=\"ro\"><head><meta charset=\"utf-8\"><title>t</title>\n<link rel=\"canonical\" href=\"https://edart.test/\">\n<link rel=\"canonical\" href=\"https://edart.test/nu-exista/\">\n<link rel=\"alternate\" hreflang=\"en\" href=\"https://edart.test/en/\">\n<link rel=\"stylesheet\" href=\"css/s.css?v=abc\">\n<link rel=\"stylesheet\" href=\"css/missing.css\">\n<link rel=\"preconnect\" href=\"https://fonts.example.org\">\n<link rel=\"icon\" href=\"favicon.svg\">\n<meta property=\"og:image\" content=\"https://edart.test/media/a.jpg\">\n<meta property=\"og:image\" content=\"https://edart.test/media/gone.jpg\">\n<meta name=\"twitter:image\" content=\"media/a.jpg\">\n<meta name=\"robots\" content=\"index\">\n<script src=\"js/app.js\"></script>\n<script src=\"https://cdn.example.org/x.js\"></script>\n<script type=\"application/ld+json\">{\"@context\":\"https://schema.org\",\"@type\":\"Person\",\"url\":\"https://edart.test/\",\"image\":\"https://edart.test/media/gone2.jpg\",\"sameAs\":[\"https://www.facebook.com/x\",\"http://insecure.example.org/\"]}</script>\n<script type=\"application/ld+json\">{\"broken json</script>\n<style>.x{background:url(media/a.jpg)} .y{background:url(\"media/gone3.jpg\")}</style>\n</head><body>\n<a class=\"skip\" href=\"#main\">Skip</a>\n<a href=\"#nu-exista\">bad anchor</a>\n<a href=\"#/portofoliu/limitata\">ok route</a><a href=\"#/blog/nope\">bad blog</a><a href=\"#/zzz\">bad route</a>\n<a href=\"sub/\">dir</a><a href=\"sub/deep\">dir no slash</a><a href=\"sub/deep/#x\">anchor in sub</a><a href=\"sub/deep/#y\">anchor missing in sub</a>\n<a href=\"missing.html\">missing</a><a href=\"/media/a.jpg\">image link</a><a href=\"MEDIA/a.jpg\">case</a>\n<a href=\"mailto:x@y.ro\">ok</a><a href=\"mailto:broken\">bad mail</a><a href=\"javascript:void(0)\">js</a><a href=\"http://edart.test/sub/\">http own</a>\n<a href=\"https://edart.ro/x\">external</a><a href=\"http://localhost:8080/x\">local</a><a href=\"\">empty</a><a href=\"#\">hash</a>\n<a href=\"media/a.jpg\"></a><a href=\"media/a.jpg\"><img src=\"media/a.jpg\" alt=\"\"></a><a href=\"media/a.jpg\"><img src=\"media/a.jpg\" alt=\"named\"></a>\n<a href=\"media/a.jpg\"><span aria-hidden=\"true\">x</span></a><a href=\"media/a.jpg\" aria-label=\"named\"></a><a href=\"media/a.jpg\"><svg><title>Name</title></svg></a>\n<a href=\"media/a.jpg\"><span class=\"vh\">visible to AT</span></a><a href=\"media/a.jpg\">&nbsp;</a><a href=\"media/a.jpg\" title=\"t\"></a>\n<img src=\"media/a.jpg\"><img src=\"media/a.jpg\" alt=\"\"><img src=\"media/gone4.jpg\" alt=\"x\" srcset=\"media/a.jpg 1x, media/gone5.jpg 2x\">\n<img src=\"http://insecure.example.org/a.png\" alt=\"x\"><img src=\"https://img.example.org/a.png\" alt=\"x\">\n<div id=\"main\"></div><div id=\"main\"></div><label for=\"nope\">l</label><button aria-controls=\"main nope2\">b</button>\n<main id=\"app\"></main>\n</body></html>\n",
 "sub/deep/index.html": "<!doctype html><html><head><meta charset=\"utf-8\"><base href=\"/\"><title>d</title></head><body><a href=\"#top-x\">frag under base</a><a href=\"#x\">x</a><div id=\"x\"></div><a href=\"../../index.html\">rel up</a></body></html>\n",
 "sub/index.html": "<!doctype html><html><head><title>s</title></head><body><a href=\"deep/\">ok</a><a href=\"../nu\">missing rel</a><a href=\"deep/#nope\">frag</a></body></html>\n",
 "404.html": "<!doctype html><html><head><meta charset=\"utf-8\"><title>404</title><link rel=\"stylesheet\" href=\"css/s.css\"></head><body><a href=\"./\">home</a><a href=\"sub/\">sub</a></body></html>\n",
 "css/s.css": ".a{background:url(../media/a.jpg)}.b{src:url(../fonts/f.woff2)}@import \"other.css\";",
 "favicon.svg": "<svg xmlns=\"http://www.w3.org/2000/svg\"/>\n",
 "js/app.js": "var a=\"media/a.jpg\", b=\"media/zzz.jpg\"; var c=\"https://edart.test/.well-known/security.txt\";\n",
 "manifest.webmanifest": "{\"name\":\"x\",\"short_name\":\"x\",\"start_url\":\"/\",\"scope\":\"/sub/\",\"display\":\"standalone\",\"icons\":[{\"src\":\"icon-192.png\",\"sizes\":\"192x192\"},{\"src\":\"media/a.jpg\",\"sizes\":\"512x512\"}]}\n",
 "sitemap.xml": "<?xml version=\"1.0\"?><urlset xmlns=\"http://www.sitemaps.org/schemas/sitemap/0.9\" xmlns:xhtml=\"http://www.w3.org/1999/xhtml\"><url><loc>https://edart.test/</loc><xhtml:link rel=\"alternate\" hreflang=\"en\" href=\"https://edart.test/en/\"/></url><url><loc>https://edart.test/sub/</loc></url><url><loc>https://edart.test/sub/</loc></url><url><loc>https://other.example/</loc></url><url><loc>http://edart.test/x/</loc></url></urlset>\n",
 "robots.txt": "User-agent: *\nSitemap: https://edart.test/sitemap.xml\nSitemap: https://edart.test/sitemap2.xml\n",
 "media/a.jpg": "x"
};

const CLEAN = {
  'CNAME': 'edart.test\n',
  'index.html': '<!doctype html><html lang="ro"><head><meta charset="utf-8"><base href="/"><title>t</title><link rel="canonical" href="https://edart.test/"><link rel="stylesheet" href="css/s.css?v=1"><meta property="og:image" content="https://edart.test/media/a.jpg"></head><body><a class="skip" href="/#main">Salt</a><main id="main"><a href="sub/">Sub</a> <a href="#/portofoliu"><img src="media/a.jpg" alt="Poza"></a> <img src="media/a.jpg" alt=""> <a href="mailto:x@y.ro">Scrie</a> <a href="https://edart.ro/" rel="noopener">edart.ro</a></main></body></html>',
  'sub/index.html': '<!doctype html><html lang="ro"><head><meta charset="utf-8"><base href="/"><title>s</title></head><body><a href="./" aria-label="Acasă"></a><a href="sub/#x">x</a><div id="x"></div></body></html>',
  '404.html': '<!doctype html><html lang="ro"><head><meta charset="utf-8"><base href="/"><meta name="robots" content="noindex, follow"><title>404</title><link rel="stylesheet" href="css/s.css"></head><body><main><a href="./">Acasă</a> <a href="sub/">Sub</a></main></body></html>',
  'css/s.css': '.a{background:url(../media/a.jpg)}',
  'media/a.jpg': 'x',
  'sitemap.xml': '<?xml version="1.0"?><urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9"><url><loc>https://edart.test/</loc></url><url><loc>https://edart.test/sub/</loc></url></urlset>',
  'robots.txt': 'User-agent: *\nSitemap: https://edart.test/sitemap.xml\n',
};
const EXPECT = { 'broken-link': 3, 'broken-resource': 3, 'broken-meta': 3, 'broken-jsonld': 1, 'jsonld-invalid': 1, 'broken-sitemap': 5, 'broken-manifest': 2, 'broken-css': 3, 'broken-js': 2, 'broken-anchor': 5, 'spa-route': 1, 'base-fragment': 2, 'duplicate-id': 1, 'broken-idref': 2, 'link-no-name': 4, 'img-no-alt': 1, 'insecure-link': 4, 'mixed-content': 1, 'external-resource': 4, 'invalid-url': 2, 'javascript-url': 1, 'meta-relative': 1, 'empty-href': 2, 'dir-no-slash': 1, 'page-404': 7 };
const TOOL = new URL('./link-check.mjs', import.meta.url).pathname;
function make(files) {
  const d = fs.mkdtempSync(path.join(os.tmpdir(), 'lc-selftest-'));
  for (const [f, c] of Object.entries(files)) { const p = path.join(d, f); fs.mkdirSync(path.dirname(p), { recursive: true }); fs.writeFileSync(p, c); }
  return d;
}
const run = (d, ...a) => spawnSync(process.execPath, [TOOL, d, '--json', ...a], { encoding: 'utf8', maxBuffer: 64 << 20 });
let bad = 0; const say = (ok, m, x) => { if (!ok) bad++; console.log((ok ? '  ✓ ' : '  ✗ ') + m + (ok || x === undefined ? '' : '   ← ' + x)); };

const d1 = make(BROKEN), r1 = run(d1), j1 = JSON.parse(r1.stdout);
say(r1.status === 1, 'site cu defecte: cod de ieșire 1', r1.status);
for (const [t, n] of Object.entries(EXPECT)) say((j1.findings[t] ? j1.findings[t].count : 0) === n, t + ' = ' + n, j1.findings[t] ? j1.findings[t].count : 0);
const extra = Object.keys(j1.findings).filter(t => !(t in EXPECT) && j1.findings[t].severity !== 'info'); say(extra.length === 0, 'niciun tip neașteptat', extra);
const w = run(d1, '--only', 'broken-link'); say(JSON.parse(w.stdout).summary.length === 1, '--only filtrează tipurile');
const s = run(d1, '--skip', Object.keys(EXPECT).filter(t => !['empty-href', 'dir-no-slash'].includes(t)).join(',')); say(s.status === 0 && JSON.parse(s.stdout).warnings === 3, '--skip + avertismente: cod 0', s.status);
const st = run(d1, '--skip', Object.keys(EXPECT).filter(t => !['empty-href', 'dir-no-slash'].includes(t)).join(','), '--strict'); say(st.status === 1, '--strict: avertismentele dau cod 1', st.status);

const d2 = make(CLEAN), r2 = run(d2), j2 = JSON.parse(r2.stdout);
say(r2.status === 0 && j2.ok && j2.errors === 0 && j2.warnings === 0, 'site curat: cod 0, fără erori și avertismente', JSON.stringify(j2.summary.filter(x => x.count)));
say(j2.stats.pagesHtml === 3 && j2.stats.referencesChecked > 10, 'statistici: 3 pagini și referințe numărate', JSON.stringify(j2.stats));
fs.rmSync(d1, { recursive: true, force: true }); fs.rmSync(d2, { recursive: true, force: true });
console.log(bad ? '\nautotest: ' + bad + ' verificări eșuate' : '\nautotest: toate verificările trecute');
process.exitCode = bad ? 1 : 0;
