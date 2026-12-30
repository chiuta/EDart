// Prerandare statică: generează pagini HTML reale (indexabile) + sitemap.xml + 404.html în _site/, în română și în fiecare limbă disponibilă (/<cod>/…).
// Rulează după copierea site-ului: node tools/prerender.mjs _site
// Mod colectare (inventar de texte): EDART_REC=1 I18N_REC_OUT=fisier.json node tools/prerender.mjs /tmp/x
import fs from 'node:fs'; import path from 'node:path'; import vm from 'node:vm'; import crypto from 'node:crypto'; import { createRequire } from 'node:module';
if (process.env.EDART_REC) { globalThis.self = globalThis; globalThis.__I18N_REC = true; }
const I = createRequire(import.meta.url)('../js/i18n.js');
const out = process.argv[2] || '_site', ORIGIN = 'https://edart.fediverse.ro';
const ctx = { window: {} }; ctx.window.window = ctx.window; vm.createContext(ctx);
for (const f of ['js/data.js', 'js/articles.js', 'js/social.js']) vm.runInContext(fs.readFileSync(f, 'utf8'), ctx, { filename: f });
const D = ctx.window.EDART, S = D.site, SOC = (ctx.window.EDART_SOCIAL && ctx.window.EDART_SOCIAL.items) || [];
const tpl = fs.readFileSync('index.html', 'utf8');
const esc = s => String(s ?? '').replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
const unesc = s => String(s).replace(/&lt;/g, '<').replace(/&gt;/g, '>').replace(/&quot;/g, '"').replace(/&#39;/g, "'").replace(/&amp;/g, '&');
const slug = it => (it.title || '').normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '') + '-' + it.id;
const cat = id => D.categories.find(c => c.id === id);
const REC = !!I.state.rec;
/* limbi disponibile = limbile din I18N.READY care au dicționar în i18n/<cod>.js (sau cele din EDART_LANGS) */
const DICT = {};
const wanted = (process.env.EDART_LANGS ? process.env.EDART_LANGS.split(',') : I.READY).filter(c => c !== 'ro' && I.BY[c]);
for (const c of wanted) { const f = 'i18n/' + c + '.js'; if (!fs.existsSync(f)) continue; const sb = { window: {} }; sb.window.window = sb.window; vm.runInNewContext(fs.readFileSync(f, 'utf8'), sb); if (sb.window.EDART_I18N && sb.window.EDART_I18N[c]) DICT[c] = sb.window.EDART_I18N[c]; }
const AVAIL = ['ro', ...Object.keys(DICT)];
let LC = 'ro';
const LP = () => LC === 'ro' ? '' : LC + '/';
const U = p => ORIGIN + '/' + LP() + p;                       // URL absolut al paginii în limba curentă
const UL = (c, p) => ORIGIN + '/' + (c === 'ro' ? '' : c + '/') + p;
const abs = p => p ? (p.startsWith('http') ? p : ORIGIN + '/' + encodeURI(p)) : ORIGIN + '/og-default.jpg';
/* lista de limbi din subsol: linkuri reale către aceeași pagină în fiecare limbă disponibilă (completează <ul id="lgFoot">) */
const lgList = rel => I.LANGS.filter(l => AVAIL.includes(l.c)).map(l => `<li><a href="/${l.c === 'ro' ? '' : l.c + '/'}${rel}" lang="${l.c}" hreflang="${l.c}"${l.c === LC ? ' aria-current="true"' : ''}>${esc(l.n)}</a></li>`).join('');
const minP = it => Math.min(...(it.options || []).map(o => o.p).filter(Boolean));
/* tăiere pentru meta description: în japoneză/coreeană/chineză (fără spații între cuvinte, litere de două ori mai late) tăiem la jumătate din lungime, fără a căuta spațiu */
const CJKRE = /[\u3040-\u30FF\u3400-\u9FFF\uAC00-\uD7AF]/g;
const cutW = (t, n) => { t = String(t || ''); const cj = (t.match(CJKRE) || []).length > t.length * 0.3; if (cj) n = Math.round(n * 0.55); if (t.length <= n) return t; const c = t.slice(0, n - 1); return (cj ? c.replace(/[\s,，、;；:：]+$/, '') : c.replace(/\s+\S*$/, '')) + '…'; };
/* tăiere „pe propoziții” pentru descrieri (meta și JSON-LD): păstrăm propoziții întregi care încap în n caractere, fără „…” la mijloc.
   Dacă nici prima propoziție nu încape (sau rezultatul ar fi prea scurt), cădem pe tăierea la cuvânt cu „…” la sfârșit (meta) sau luăm prima propoziție întreagă (whole=true, JSON-LD). */
function sentEnds(t) { /* pozițiile de sfârșit de propoziție: „. ” + literă mare/fără majuscule, sau semne CJK */
  const ends = [], re = /([.!?…։؟]+["'”’»)\]]*)\s+(?=(\S))|([。！？]+[」』”’）)]*)/gu; let m;
  while ((m = re.exec(t))) {
    if (m[1]) { const c = m[2]; if (!(/\p{Lu}|[„«“‘"'¿¡]/u.test(c) || (/\p{L}/u.test(c) && c.toUpperCase() === c.toLowerCase()))) continue; ends.push(m.index + m[1].length); }
    else ends.push(m.index + m[3].length);
  }
  return ends;
}
function cutS(t, n, whole) {
  t = String(t || '').replace(/\s+/g, ' ').trim(); const cj = (t.match(CJKRE) || []).length > t.length * 0.3; if (cj) n = Math.round(n * 0.55);
  if (t.length <= n) return t;
  const ends = sentEnds(t); if (t.length && !/[.!?…։؟。！？]["'”’»)\]」』）]*$/u.test(t)) ends.push(t.length); /* ultima propoziție poate lipsi din listă dacă nu are semn de final */
  let best = 0; for (const e of ends) if (e <= n) best = e;
  if (best >= Math.min(50, Math.round(n * 0.4))) return t.slice(0, best).trim();
  if (whole) return ends.length ? t.slice(0, ends[0]).trim() : t;
  return cutW(t, n);
}
const HOME_DESC = unesc((/<meta name="description" content="([^"]*)"/.exec(tpl) || [])[1] || '');   // descrierea paginii de start: din index.html (o singură sursă)
const PORT_DESC = 'Portofoliul lui Eugen Demetercă: tablouri în serie limitată și deschisă, fotografii și calendare, cu variante, mărimi și prețuri la fiecare lucrare.';   // descrierea paginii Portofoliu (și introducerea secțiunii din pagina de start)
const tr = s => (LC === 'ro' && !REC) ? s : I.T(String(s));
const TAG = c => (I.BY[c] && I.BY[c].tag) || c;                  // eticheta BCP-47 pentru <html lang> și hreflang (zh → zh-Hans, sr → sr-Cyrl); căile URL rămân /<cod>/
const SELLER = { '@type': 'Person', name: 'Eugen Demetercă', url: ORIGIN + '/' };
/* registru de lastmod (conținut real schimbat): tools/seo-lastmod.json = { "<limbă>|<cale>": "<amprentă>:<data>" }; se actualizează doar cu SEO_LASTMOD=update */
const LEDGER_F = 'tools/seo-lastmod.json', TODAY = process.env.SEO_TODAY || new Date().toISOString().slice(0, 10);
let LEDGER = {}; try { LEDGER = JSON.parse(fs.readFileSync(LEDGER_F, 'utf8')); } catch (e) { }
const SEM = {};                                                   // amprenta conținutului fiecărei pagini indexabile: "<limbă>|<cale>" → hash
const semHash = (title, desc, main) => { const t = main.replace(/<script[\s\S]*?<\/script>|<style[\s\S]*?<\/style>/g, ''); const attrs = [...t.matchAll(/\s(?:src|href|alt)="([^"]*)"/g)].map(m => m[1]).join('|'); return crypto.createHash('sha1').update([title, desc, t.replace(/<[^>]*>/g, ' ').replace(/\s+/g, ' ').trim(), attrs].join('\n')).digest('hex').slice(0, 10); };
const lastmod = (c, rel) => { const k = c + '|' + rel, o = LEDGER[k]; return (o && o.split(':')[0] === SEM[k]) ? o.split(':')[1] : TODAY; };
const urls = [{ rel: '', pri: '1.0' }];
let curRel = '', GRP = {};
/* JSON-LD: traduce doar câmpurile de text, restul rămâne neschimbat */
const LDT = /^(name|headline|jobTitle|alternateName|category)$/;
function ldTr(o) {
  if (Array.isArray(o)) return o.map(ldTr);
  if (o && typeof o === 'object') { const r = {}; for (const k in o) { const v = o[k]; r[k] = typeof v === 'string' ? (LDT.test(k) ? tr(v) : k === 'description' ? cutS(tr(v), 300, true) : v) : ldTr(v); } return r; }
  return o;
}
/* firimituri → BreadcrumbList (aceleași trepte ca cele vizibile: <div class="crumbs">); numele se traduc apoi prin ldTr */
function crumbLd(body, selfUrl) {
  const m = /<div class="crumbs">([\s\S]*?)<\/div>/.exec(body); if (!m) return null;
  const items = m[1].split(' › ').map((s, i) => { const a = /^<a href="([^"]*)">([\s\S]*)<\/a>$/.exec(s.trim()); return { '@type': 'ListItem', position: i + 1, name: unesc(a ? a[2] : s.trim()), item: a ? UL(LC, a[1].replace(/^\.\//, '')) : selfUrl }; });
  return { '@context': 'https://schema.org', '@type': 'BreadcrumbList', itemListElement: items };
}
const ldBlock = o => `<script type="application/ld+json">${JSON.stringify(o).replace(/</g, '\\u003c')}</script>`;
function page(rel, o) {
  const url = U(rel);
  const CUT = o.cut || 155, dsrc = (LC === 'ro' && !REC) ? cutS(o.desc, CUT) : o.desc;       // în română tăiem direct; în alte limbi (și la colectarea textelor, ca unitatea de tradus să fie textul întreg) tăiem după traducere
  let h = tpl;
  h = h.replace(/<title>[\s\S]*?<\/title>/, `<title>${esc(o.title)}</title>`)
    .replace(/(<meta name="description" content=")[^"]*/, `$1${esc(dsrc)}`)
    .replace(/(<link rel="canonical" href=")[^"]*/, `$1${url}`)
    .replace(/(<meta property="og:url" content=")[^"]*/, `$1${url}`)
    .replace(/(<meta property="og:title" content=")[^"]*/, `$1${esc(o.title)}`)
    .replace(/(<meta name="twitter:title" content=")[^"]*/, `$1${esc(o.title)}`)
    .replace(/(<meta property="og:description" content=")[^"]*/, `$1${esc(dsrc)}`)
    .replace(/(<meta name="twitter:description" content=")[^"]*/, `$1${esc(dsrc)}`)
    .replace(/(<meta property="og:image" content=")[^"]*/, `$1${abs(o.img)}`)
    .replace(/(<meta name="twitter:image" content=")[^"]*/, `$1${abs(o.img)}`)
    .replace('<meta charset="utf-8">', o.root ? '<meta charset="utf-8">' : '<meta charset="utf-8">\n<base href="/">'); // rădăcina (SPA) nu are <base>: pre.js o recunoaște după lipsa lui
  h = h.replace(/(<meta property="og:type" content=")[^"]*/, `$1${o.type || 'website'}`);
  if (o.img) h = h.replace(/<meta property="og:image:(type|width|height)"[^>]*>\n?/g, '').replace(/(<meta (?:property="og|name="twitter):image:alt" content=")[^"]*/g, `$1${esc(o.imgAlt || o.title)}`);
  if (o.noindex) h = h.replace(/(<meta name="robots" content=")[^"]*/, '$1noindex, follow');
  if (!o.root) h = h.replace('<body>', '<body data-static="1">');
  /* sub <base href="/"> un „#app” simplu ar duce la rădăcină (SPA); linkul de salt trebuie să arate spre pagina curentă (verificat de tools/link-check.mjs) */
  h = h.replace('<a class="skip" href="#app">', () => `<a class="skip" href="/${encodeURI(LP() + rel)}#app">`);
  /* titlul hero („miezul” fontului Hiatus, ≈ 90 KB) se cere din timp pe ecrane late: altfel apare mai întâi cu un font de rezervă și sare la sosirea fontului (CLS 0,038 pe desktop → 0,000).
     Pe mobil nu se preîncarcă: măsurat cu 4G lent și procesor încetinit de 4×, preîncărcarea întârzia FCP cu ≈ 140 ms și LCP cu ≈ 200 ms (CLS rămâne 0,002) */
  if (o.root) h = h.replace('<script src="js/pre.js"></script>', m => '<link rel="preload" href="fonts/Hiatus-core.woff2" as="font" type="font/woff2" crossorigin media="(min-width:861px)">\n' + m);
  /* titlurile h1/h2 primesc de la început fontul pensulat (ca în aplicație); h2.h3 rămân simple */
  let body0 = o.body + (o.tail || ''); if (o.root) body0 = body0.replace('<p><a class="btn pill" href="#/">Deschide portofoliul interactiv</a></p>', ''); // pe rădăcină aplicația interactivă este chiar pagina
  const hbBody = body0.replace(/<(h[12])((?:\s[^>]*)?)>/g, (m, t, a) => /\bclass="[^"]*\bh3\b/.test(a) ? m : /\bclass="/.test(a) ? `<${t}${a.replace(/\bclass="/, 'class="hb ')}>` : `<${t} class="hb"${a}>`);
  h = h.replace(/<main id="app"[^>]*>[\s\S]*?<\/main>/, () => `<main id="app" tabindex="-1"${o.root ? ' data-pre="home"' : ''}>${hbBody}</main>`);
  if (LC !== 'ro') {
    /* legăturile interne către pagini statice rămân în limba curentă */
    h = h.replace(/(<a\s[^>]*?href=")([^"#][^"]*)(")/g, (m, a, href, z) => (/^(?:[a-z][a-z0-9+.-]*:|\/|\.\.)/i.test(href) ? m : a + LC + '/' + (href === './' ? '' : href.replace(/^\.\//, '')) + z));
  }
  const ldAll = [];
  h = h.replace(/<script type="application\/ld\+json">([\s\S]*?)<\/script>\n?/g, (m, j) => { try { ldAll.push(JSON.parse(j)); } catch (e) { } return ''; });
  if (o.ld) ldAll.push(...[].concat(o.ld));
  if (!o.noindex && !o.nomap) { const bc = crumbLd(o.body, url); if (bc) ldAll.push(bc); }
  if (!GRP.__cur) GRP.__cur = rel;
  const before = REC ? new Set(Object.keys(I.state.rec)) : null;
  if (!o.noindex && (LC !== 'ro' || REC)) { const th = I.H(h); if (LC !== 'ro') h = th; }
  if (REC) for (const id in I.state.rec) if (!before.has(id) && !GRP[id]) GRP[id] = 'static:' + rel;
  const lds = ldAll.map(ldTr);
  const L = I.BY[LC], idx = !o.noindex && !o.nomap && AVAIL.length > 1;
  if (LC !== 'ro') {
    h = h.replace(/<html lang="ro"/, `<html lang="${TAG(LC)}"${L.dir === 'rtl' ? ' dir="rtl"' : ''}`)
      .replace(/(<meta property="og:locale" content=")[^"]*/, `$1${L.og}`);
  }
  /* 404.html este singurul fișier servit pentru TOATE adresele inexistente (și sub /ja/…): limba o alege js/pre.js din adresă sau din alegerea salvată, iar js/app.js traduce pagina (vezi nfLocalize) */
  if (o.nf) h = h.replace(/<html lang="ro"/, '<html lang="ro" data-nf');
  /* alte limbi disponibile (og:locale:alternate), fără dubluri: unele limbi mici folosesc localizarea unei limbi apropiate */
  if (idx) h = h.replace(/<meta property="og:locale" content="[^"]*">/, m => m + [...new Set(AVAIL.map(c => I.BY[c].og))].filter(v => v !== L.og).map(v => `\n<meta property="og:locale:alternate" content="${v}">`).join(''));
  if (LC !== 'ro') h = h.replace(/(<meta (?:name="(?:description|twitter:description)"|property="og:description") content=")([^"]*)/g, (m, a, v) => a + esc(cutS(unesc(v), CUT)));
  let tail = lds.map(ldBlock).join('\n');
  if (idx) {
    tail += '\n' + AVAIL.map(c => `<link rel="alternate" hreflang="${TAG(c)}" href="${UL(c, rel)}">`).join('\n') + `\n<link rel="alternate" hreflang="x-default" href="${UL('ro', rel)}">`;
  }
  h = h.replace('</head>', () => tail + '\n</head>');
  h = h.replace('<ul id="lgFoot" data-notr></ul>', () => '<ul id="lgFoot" data-notr>' + lgList(!o.noindex && !o.nomap ? rel : '') + '</ul>');
  const orel = LP() + rel;
  const file = orel.endsWith('.html') ? path.join(out, orel) : path.join(out, orel, 'index.html');
  fs.mkdirSync(path.dirname(file), { recursive: true }); fs.writeFileSync(file, h);
  if (!o.noindex && !o.nomap) { const mm = /<main\b[^>]*>([\s\S]*?)<\/main>/.exec(h); SEM[LC + '|' + rel] = semHash(unesc((/<title>([\s\S]*?)<\/title>/.exec(h) || [])[1] || ''), unesc((/<meta name="description" content="([^"]*)"/.exec(h) || [])[1] || ''), mm ? mm[1] : ''); }
  if (LC === 'ro' && !o.noindex && !o.nomap && !urls.some(u => u.rel === rel)) urls.push({ rel, pri: o.pri || '0.6' });
}
const crumbs = (...a) => '<div class="crumbs">' + a.map(([t, h]) => h ? `<a href="${h}">${esc(t)}</a>` : esc(t)).join(' › ') + '</div>';
const price = it => isFinite(minP(it)) ? `de la ${minP(it)} lei` : '';
const itemImg = it => it.img || cat(it.cat)?.cover || null;
/* ---------- imagini ----------
   Cardurile folosesc miniaturile WebP din media/t (640 px) și media/t2 (420 px), la fel ca aplicația (js/app.js → img()), cu dimensiuni declarate
   (fără salt de layout); imaginea principală din paginile de detaliu rămâne originalul, dar cu dimensiuni. Prima imagine vizibilă a paginii se
   încarcă imediat și cu prioritate (LCP), restul sunt leneșe. Dimensiunile se citesc din antetul fișierelor (fără dependențe). */
const HDRB = Buffer.alloc(262144), SIZES = {};
function imgSize(rel) {
  if (rel in SIZES) return SIZES[rel];
  let r = null;
  try {
    const fd = fs.openSync(rel, 'r'), n = fs.readSync(fd, HDRB, 0, HDRB.length, 0); fs.closeSync(fd); const b = HDRB;
    if (b.toString('latin1', 0, 4) === 'RIFF' && b.toString('latin1', 8, 12) === 'WEBP') {
      const k = b.toString('latin1', 12, 16);
      if (k === 'VP8 ') r = [b.readUInt16LE(26) & 0x3fff, b.readUInt16LE(28) & 0x3fff];
      else if (k === 'VP8L') { const v = b.readUInt32LE(21); r = [(v & 0x3fff) + 1, ((v >>> 14) & 0x3fff) + 1]; }
      else if (k === 'VP8X') r = [b.readUIntLE(24, 3) + 1, b.readUIntLE(27, 3) + 1];
    } else if (b[0] === 0x89 && b.toString('latin1', 1, 4) === 'PNG') r = [b.readUInt32BE(16), b.readUInt32BE(20)];
    else if (b[0] === 0xff && b[1] === 0xd8) {
      for (let i = 2; i + 9 < n;) {
        if (b[i] !== 0xff || b[i + 1] === 0xff) { i++; continue; }
        const m = b[i + 1];
        if (m === 0x01 || (m >= 0xd0 && m <= 0xd8)) { i += 2; continue; }
        if (m >= 0xc0 && m <= 0xcf && m !== 0xc4 && m !== 0xc8 && m !== 0xcc) { r = [b.readUInt16BE(i + 7), b.readUInt16BE(i + 5)]; break; }
        i += 2 + b.readUInt16BE(i + 2);
      }
    }
  } catch (e) { }
  return SIZES[rel] = (r && r[0] > 0 && r[1] > 0) ? r : null;
}
/* media/2025/01/x.jpg → miniaturile media/t/2025/01/x.jpg.webp (640 px) și media/t2/2025/01/x.jpg.webp (420 px), dacă există */
function thumbOf(src) {
  const m = /^media\/(20\d\d)\/(.+)$/.exec(src || ''); if (!m) return null;
  const t = `media/t/${m[1]}/${m[2]}.webp`, t2 = `media/t2/${m[1]}/${m[2]}.webp`;
  return fs.existsSync(t) ? { t, t2: fs.existsSync(t2) ? t2 : null } : null;
}
/* lățimea reală a cardurilor din .grid (coloane minmax(250px,1fr), vezi css/style.css) la 1, 2, 3 sau 4 coloane */
const GRID_SIZES = '(min-width:1051px) 280px, (min-width:784px) 33vw, (min-width:518px) 50vw, 100vw';
function gridImg(src, alt, hi) {
  const th = thumbOf(src), u = th ? th.t : src, d = imgSize(u), d2 = th && th.t2 ? imgSize(th.t2) : null;
  const set = d && d2 && d2[0] < d[0] ? ` srcset="${esc(th.t2)} ${d2[0]}w, ${esc(u)} ${d[0]}w" sizes="${GRID_SIZES}"` : '';
  return `<img src="${esc(u)}"${set}${d ? ` width="${d[0]}" height="${d[1]}"` : ''} alt="${esc(alt)}" ${hi ? 'loading="eager" fetchpriority="high"' : 'loading="lazy"'} decoding="async">`;
}
/* imaginea principală a unei pagini (original): dimensiuni declarate; lățimea afișată = min(dimensiunea reală, lățimea paginii, 75vh × raport), ca înainte, dar rezervată din start */
function mainImg(src, alt) {
  const d = imgSize(src);
  return `<img src="${esc(src)}"${d ? ` width="${d[0]}" height="${d[1]}"` : ''} alt="${esc(alt)}" style="max-width:100%;max-height:75vh;${d ? `width:min(${d[0]}px,100%,calc(75vh*${(d[0] / d[1]).toFixed(4)}))` : 'width:auto'};height:auto" loading="eager" fetchpriority="high" decoding="async">`;
}
const card = (it, hi) => `<article class="card"><a href="lucrare/${slug(it)}/">${itemImg(it) ? gridImg(itemImg(it), it.title, hi) : ''}</a><div class="tx"><h2 class="h3"><a href="lucrare/${slug(it)}/">${esc(it.title)}</a></h2><p class="mut">${esc(it.size || '')} ${price(it) ? '· ' + price(it) : 'preț la cerere'}</p></div></article>`;

/* JSON-LD pentru o lucrare: Product (+ VisualArtwork la tablouri și fotografii). Doar date din js/data.js: fără stoc și fără alte fapte inventate —
   „availability” lipsește intenționat (pagina arată doar variante și prețuri + cerere de ofertă). Un singur preț → Offer; mai multe → AggregateOffer cu Offer-uri */
function productLd(it, c) {
  const url = U('lucrare/' + slug(it) + '/'), im = itemImg(it), th = thumbOf(im), prices = (it.options || []).filter(o => o.p);
  const offer = (o, named) => ({ '@type': 'Offer', url, priceCurrency: 'RON', price: o.p, itemCondition: 'https://schema.org/NewCondition', seller: SELLER, ...(named && o.l ? { name: o.l } : {}) });
  const ps = [...new Set(prices.map(o => o.p))];
  const art = c?.kind === 'print';
  if (!prices.length) return null;   // fără preț nu există Offer valid → fără Product JSON-LD (articole „Preț la cerere”)
  const ld = { '@context': 'https://schema.org', '@type': art ? ['Product', 'VisualArtwork'] : 'Product', name: it.title, url, image: [...new Set([abs(im), th && abs(th.t)].filter(Boolean))], description: c?.desc || '', sku: it.id, brand: { '@type': 'Brand', name: 'artED' }, creator: { '@type': 'Person', name: 'Eugen Demetercă' } };
  if (c) ld.category = c.title;
  if (art) {
    ld.artform = c.id === 'foto' ? 'Photograph' : 'Print';                 // „tipărită … pe pânză” / fotografii (vezi descrierile categoriilor din js/data.js)
    if (c.id === 'limitata') { const n = +(String(it.series || '').split('/')[1]); if (n) ld.artEdition = n; ld.artworkSurface = 'Canvas'; } // n/N = locul în serie / tirajul; pânză sintetică pe șasiu de lemn
    ld.copyrightHolder = { '@type': 'Person', name: 'Eugen Demetercă' };  // „© Eugen Demetercă. Lucrările … aparțin artistului.” (subsol)
  }
  if (ps.length === 1) ld.offers = offer(prices[0]);
  else if (ps.length > 1) ld.offers = { '@type': 'AggregateOffer', url, priceCurrency: 'RON', lowPrice: Math.min(...ps), highPrice: Math.max(...ps), offerCount: prices.length, offers: prices.map(o => offer(o, true)) };
  return ld;
}

function gen() {
// Portofoliu
page('portofoliu/', {
  title: 'Portofoliu — artED', desc: PORT_DESC, img: cat('limitata')?.cover, pri: '0.9',
  body: `<section><div class="wrap">${crumbs(['Acasă', './'], ['Portofoliu'])}<h1>Portofoliu</h1>` + D.categories.filter(c => c.kind !== 'page').map((c, ci) => `<h2 class="h3">${esc(c.title)}</h2><p>${esc(c.desc)}</p><div class="grid">${D.items.filter(i => i.cat === c.id).map((i2, k) => card(i2, !ci && !k)).join('')}</div>`).join('') + `<p><a class="btn" href="#/portofoliu">Deschide portofoliul interactiv</a></p></div></section>`
});
// Lucrări
for (const it of D.items) {
  const c = cat(it.cat), lo = minP(it);
  const ld = productLd(it, c);
  page(`lucrare/${slug(it)}/`, {
    type: 'product', title: `${it.title} — ${c?.short || 'Lucrare'} — artED`, desc: `${it.title}${it.size ? ' · ' + it.size : ''} — ${c?.short || ''} de Eugen Demetercă${isFinite(lo) ? ', ' + price(it) : ''}.`, img: itemImg(it), ld,
    body: `<section><div class="wrap prose">${crumbs(['Acasă', './'], ['Portofoliu', 'portofoliu/'], [it.title])}<h1>${esc(it.title)}</h1>${itemImg(it) ? `<p>${mainImg(itemImg(it), it.title)}</p>` : ''}<p class="mut">${esc(c?.title || '')}${it.series ? ' · ex. ' + esc(it.series) : ''}</p><p>${esc(c?.desc || '')}</p><h2 class="h3">Variante și prețuri</h2><ul>${(it.options || []).map(o => `<li>${esc(o.l)}${o.p ? ` — ${o.p} lei` : ''}</li>`).join('')}</ul>${it.extras ? `<p>${esc(it.extras)}</p>` : ''}<p><a class="btn" href="#/portofoliu/${it.cat}">Alege și cere ofertă</a> <a class="btn" href="portofoliu/">Tot portofoliul</a></p></div></section>`
  });
}
// Articole
page('articole/', {
  title: 'Articole — artED', desc: 'Articole despre fotografie, grafică digitală și crearea lucrărilor, de Eugen Demetercă.', img: D.posts[0]?.img, pri: '0.7',
  body: `<section><div class="wrap">${crumbs(['Acasă', './'], ['Articole'])}<h1>Articole</h1><div class="grid">${D.posts.map((p, k) => `<article class="card"><a href="articol/${p.id}/">${p.img ? gridImg(p.img, p.title, !k) : ''}</a><div class="tx"><h2 class="h3"><a href="articol/${p.id}/">${esc(p.title)}</a></h2><p class="mut">${esc(p.date)}</p><p>${esc(p.excerpt || '')}</p></div></article>`).join('')}</div></div></section>`
});
for (const p of D.posts) {
  const roN = REC || (LC !== 'ro' && !I.ARTL.includes(LC));
  const paras = (p.full || []).map(b => b.h ? `<h2 class="h3">${esc(b.h)}</h2>` : b.t ? `<p>${esc(b.t)}</p>` : '').join('');
  page(`articol/${p.id}/`, {
    title: `${p.title} — artED`, desc: p.excerpt || p.title, img: p.img, type: 'article', pri: '0.7',
    ld: { '@context': 'https://schema.org', '@type': 'Article', headline: p.title, datePublished: p.date, image: abs(p.img), author: { '@type': 'Person', name: 'Eugen Demetercă', url: U('despre/') }, inLanguage: roN ? 'ro' : TAG(LC), mainEntityOfPage: U('articol/' + p.id + '/') },
    body: `<section><div class="wrap prose">${crumbs(['Acasă', './'], ['Articole', 'articole/'], [p.title])}<h1${roN ? ' lang="ro" dir="ltr"' : ''}>${esc(p.title)}</h1><p class="mut">${esc(p.date)} · Eugen Demetercă</p>${roN ? '<p class="note artro">Acest articol este disponibil integral doar în limba română; textul de mai jos este cel original.</p>' : ''}${(!roN && I.ARTM && I.ARTM.includes(LC)) ? `<p class="note artmt">Acest articol a fost tradus automat (model NLLB-200, cu completări de la Claude) și nu a fost revizuit de un vorbitor nativ; pot exista greșeli.</p><p class="note artmt"><a href="/articol/${p.id}/" data-lgro="1">Citește originalul în română</a></p>` : ''}${p.img ? `<p>${mainImg(p.img, p.title)}</p>` : ''}<div id="readable"${roN ? ' lang="ro" dir="ltr"' : ''}>${paras}</div><p><a href="${esc(p.orig || '')}" rel="noopener">Articolul pe edart.ro</a></p></div></section>`
  });
}
// Despre
const A = D.about;
page('despre/', {
  title: 'Despre Eugen Demetercă — artED', desc: A.lead, img: A.img, pri: '0.7',
  body: `<section><div class="wrap prose">${crumbs(['Acasă', './'], ['Despre'])}<h1>Despre Eugen Demetercă</h1><p>${esc(A.lead)}</p>${(A.full || []).map(t => `<p>${esc(t)}</p>`).join('')}<p>${esc(A.studies)}</p>${A.timeline ? `<h2 class="h3">Parcurs</h2><ul>${A.timeline.map(([a, b]) => `<li><b>${esc(a)}</b> — ${esc(b)}</li>`).join('')}</ul>` : ''}${A.awards ? `<h2 class="h3">Premii</h2><ul>${A.awards.map(a => `<li>${esc(a)}</li>`).join('')}</ul>` : ''}</div></section>`
});
// Expoziții
page('expozitii/', {
  title: 'Expoziții — artED', desc: 'Expoziții personale și de grup la care a participat Eugen Demetercă.', img: D.expos?.[0]?.imgs?.[0], pri: '0.8',
  body: `<section><div class="wrap">${crumbs(['Acasă', './'], ['Expoziții'])}<h1>Expoziții</h1><p class="mut" style="max-width:52rem">Expoziții personale și de grup la care a participat Eugen Demetercă.</p>${(D.expos || []).map((x, xi) => `<article class="panel" id="${esc(x.id)}" style="margin-bottom:1.5rem"><h2>${esc(x.title)}</h2><p class="mut">${esc(x.meta)}</p><p>${esc(x.text)}</p><div class="grid">${x.imgs.map((u, k) => `<div class="card"><a class="im gimg" href="/${esc(u)}" data-full="${esc(u)}" role="button">${gridImg(u, x.title, !xi && !k)}</a></div>`).join('')}</div></article>`).join('')}</div></section>`
});
// Cursuri
page('cursuri/', {
  title: 'Cursuri de grafică asistată de IA — artED', desc: (D.coursesPage?.intro || []).slice(0, 2).join(' ') || 'Cursuri de grafică asistată de inteligența artificială.', img: cat('cursuri')?.cover, pri: '0.7',
  body: `<section><div class="wrap prose">${crumbs(['Acasă', './'], ['Cursuri'])}<h1>Cursuri</h1>${(() => { const W = D.workshops; if (!W) return ''; return W.intro.map(t => `<p>${esc(t)}</p>`).join('') + `<h2>Ce pot susține</h2>` + W.offers.map((o, oi) => { const k = D.courses[0]; return `<h3>${esc(o[0])}</h3><p>${esc(o[1])}</p>` + (oi === 0 && k ? `<p>${esc(k.text)}</p><ul>${k.topics.map(t => `<li>${esc(t)}</li>`).join('')}</ul>` : ''); }).join('') + W.tail.map(o => `<h2>${esc(o[0])}</h2><p>${esc(o[1])}</p>`).join('') + `<h2>Contact</h2><p><a href="mailto:${esc(S.email)}">${esc(S.email)}</a></p><h2>Evenimente și ateliere susținute</h2>` + W.events.map((x, xi) => `<article class="panel" id="${esc(x.id)}" style="margin-bottom:1.5rem"><h3 class="h3">${esc(x.title)}</h3><p class="mut">${esc(x.meta)}</p><p>${esc(x.text)}</p><div class="grid">${x.imgs.map((u, k) => `<div class="card"><a class="im gimg" href="/${esc(u)}" data-full="${esc(u)}" role="button">${gridImg(u, x.title, false)}</a></div>`).join('')}</div></article>`).join(''); })()}<h2>Despre cursurile de grafică și muzică asistată de IA</h2>${(D.coursesPage?.intro || []).map(t => `<p>${esc(t)}</p>`).join('')}${D.coursesPage ? `<h2>De ce te-ar interesa un astfel de curs?</h2><ul>${D.coursesPage.why.map(t => `<li>${esc(t)}</li>`).join('')}</ul><h2>Ce vei învăța din acest curs?</h2><ul>${D.coursesPage.learn.map(t => `<li>${esc(t)}</li>`).join('')}</ul>` : ''}${(() => { const P = D.workshops?.past; return P ? `<h2>${esc(P.title)}</h2>` + P.groups.map(g => `<h3>${esc(g[0])}</h3><ul>${g[1].map(t => `<li>${esc(t)}</li>`).join('')}</ul>`).join('') : ''; })()}<p><a class="btn" href="#/cerere">Cere ofertă</a></p></div></section>`
});
// Contact
page('contact/', {
  title: 'Contact — artED', desc: 'Scrie-i lui Eugen Demetercă pentru o ofertă, un print personalizat sau un curs.', pri: '0.5',
  body: `<section><div class="wrap prose">${crumbs(['Acasă', './'], ['Contact'])}<h1>Contact</h1><p>E-mail: <a href="mailto:${esc(S.email)}">${esc(S.email)}</a></p><p><a href="${esc(S.facebook)}" rel="noopener">Facebook</a> · <a href="${esc(S.instagram)}" rel="noopener">Instagram</a></p><p><a class="btn" href="#/contact">Formular de contact</a></p></div></section>`
});

// Categorii portofoliu (URL unic + imagine OG proprie)
for (const c of D.categories.filter(c => c.kind !== 'page')) {
  const its = D.items.filter(i => i.cat === c.id);
  page(`portofoliu/${c.id}/`, {
    title: `${c.title} — artED`, desc: c.desc, img: c.cover, type: 'website', pri: '0.8',
    body: `<section><div class="wrap">${crumbs(['Acasă', './'], ['Portofoliu', 'portofoliu/'], [c.title])}<h1>${esc(c.title)}</h1><p>${esc(c.desc)}</p><div class="grid">${its.map((i2, k) => card(i2, !k)).join('')}</div><p><a class="btn" href="#/portofoliu/${c.id}">Deschide interactiv</a></p></div></section>`
  });
}
// Pagini simple
const legalHtml = D.legalHtml(REC), legNote = (LC !== 'ro' || REC) ? D.legNote() : '';   // conținutul și nota vin din js/data.js (comune cu aplicația)
page('legal/', { title: 'Confidențialitate și cookie-uri — artED', desc: 'Politica de confidențialitate și de cookie-uri a site-ului artED.', pri: '0.3', body: `<section><div class="wrap prose">${crumbs(['Acasă', './'], ['Legal'])}<h1>Confidențialitate și cookie-uri</h1>${legNote}${legalHtml}</div></section>` });
page('calitate/', { title: 'Calitate și securitate — artED', desc: 'Scoruri Lighthouse, accesibilitate și securitate pentru site-ul artED.', pri: '0.3', body: `<section><div class="wrap prose">${crumbs(['Acasă', './'], ['Calitate'])}<h1>Calitate și securitate</h1>${legNote}<p>Site static, fără cookie-uri de urmărire, fără resurse de la terți. <a href="#/calitate">Vezi raportul complet</a>.</p></div></section>` });
page('cerere/', { title: 'Cerere de ofertă — artED', desc: 'Alege lucrările dorite și trimite o cerere de ofertă lui Eugen Demetercă.', pri: '0.5', body: `<section><div class="wrap prose">${crumbs(['Acasă', './'], ['Cerere de ofertă'])}<h1>Cerere de ofertă</h1><p>Adaugă lucrările în coș din portofoliu și trimite cererea pe e-mail.</p><p><a class="btn" href="#/cerere">Deschide formularul</a> <a class="btn" href="portofoliu/">Portofoliul</a></p></div></section>` });
// Social: listă + pe surse + câte o pagină pentru fiecare postare (doar pentru distribuire, noindex)
const SRCN = { facebook: 'Facebook', instagram: 'Instagram', youtube: 'YouTube' };
const clean = t => { t = (t || '').trim(); return (/Vezi mai mult|See more/.test(t) || /https?:\/\/\S*\.\.\./.test(t)) ? '' : t; };
const socOk = SOC.map(x => ({ ...x, text: clean(x.text) })).filter(x => x.text || x.img || x.full);
const firstImg = src => (socOk.find(x => (!src || x.src === src) && (x.full || x.img)) || {}).full || (socOk.find(x => (!src || x.src === src) && x.img) || {}).img || null;
page('social/', { title: 'Din social — artED', desc: 'Postări recente ale lui Eugen Demetercă de pe Facebook, Instagram și YouTube.', img: firstImg(), pri: '0.6', body: `<section><div class="wrap">${crumbs(['Acasă', './'], ['Din social'])}<h1>Din social</h1><p>Postări de pe Facebook, Instagram și YouTube.</p><p>${Object.keys(SRCN).map(k => `<a class="btn" href="social/${k}/">${SRCN[k]}</a>`).join(' ')} <a class="btn" href="#/social">Deschide interactiv</a></p></div></section>` });
for (const k of Object.keys(SRCN)) page(`social/${k}/`, { title: `${SRCN[k]} — artED`, desc: `Postările recente ale lui Eugen Demetercă de pe ${SRCN[k]}, adunate pe site-ul artED.`, img: firstImg(k), pri: '0.5', body: `<section><div class="wrap">${crumbs(['Acasă', './'], ['Din social', 'social/'], [SRCN[k]])}<h1>${SRCN[k]}</h1><p><a class="btn" href="#/social/${k}">Deschide interactiv</a></p></div></section>` });
if (LC === 'ro') for (const x of socOk) {
  const im0 = x.full || x.img, im = im0 && !im0.startsWith('http') ? im0 : null, tx = x.text, ttl = (tx.split(/\n/)[0] || `Postare ${SRCN[x.src] || ''}`).slice(0, 80);
  page(`social/p/${x.id}/`, {
    title: `${ttl} — ${SRCN[x.src] || 'Social'} — artED`, desc: (tx || ttl).replace(/\s+/g, ' ').slice(0, 200), img: im, type: 'article', noindex: true,
    body: `<section><div class="wrap prose">${crumbs(['Acasă', './'], ['Din social', 'social/'], [SRCN[x.src] || 'Postare'])}<h1 class="h3">${esc(ttl)}</h1>${im ? `<p>${mainImg(im, ttl)}</p>` : ''}${tx ? `<p>${esc(tx).replace(/\n/g, '<br>')}</p>` : ''}<p>${x.url ? `<a class="btn" href="${esc(x.url)}" rel="noopener">Postarea originală</a> ` : ''}<a class="btn" href="#/social">Toate postările</a></p></div></section>`
  });
}
// 404
if (LC === 'ro') page('404.html', { title: 'Pagină negăsită — artED', desc: 'Pagina nu există.', noindex: true, nf: true, body: '<section><div class="wrap"><h1>Pagină negăsită</h1><p>Adresa nu există sau a fost mutată.</p><p><a class="btn" href="./">Înapoi acasă</a> <a class="btn" href="portofoliu/">Portofoliu</a></p></div></section>' });

// Pagina de start statică, în toate limbile. În română este rădăcina prerandată (_site/index.html, doar în ieșire; index.html din git rămâne cochilia aplicației):
// aplicația o preia fără licărire (hydrate() din js/app.js păstrează hero-ul, banda și rândul social și înlocuiește restul).
{
  const A0 = D.about;
  /* același hero ca în aplicație: canvas cu mozaic, litere animate, pătrățele în culorile siglei, sigla și banda de categorii */
  const NM = 'Eugen Demetercă'; let ci = 0;
  const letters = NM.split(' ').map(w => '<span class="wd">' + w.split('').map(ch => `<span class="lt" style="--i:${ci++}">${esc(ch)}</span>`).join('') + '</span>').join(' ');
  const PAL = ['#ff9b3d', '#ffc247', '#ee6f72', '#c978c9', '#f29be9', '#ffb06b'];
  const pxl = PAL.map((c, i) => `<i class="pxl" style="--c:${c};--d:${i * 1.3}s;--x:${[8, 86, 4, 92, 18, 78][i]}%;--y:${[14, 8, 72, 66, 92, 90][i]}%"></i>`).join('');
  const mqNames = D.categories.map(c => c.short), mq = mqNames.concat(mqNames).map(t => `<span>${esc(t)}</span><b></b>`).join('');
  /* rândul social: același marcaj ca în aplicație (pageHomeAtelier), dar fără .reveal (ar rămâne invizibil fără JS); rămâne pe loc la hidratare */
  const SOCIAL_HTML = `<section class="ath-soc"><div class="wrap"><span class="rule"></span><h2>Urmărește-mă în social media:</h2><p class="row"><a class="soc-i" href="${esc(S.facebook)}" rel="noopener" aria-label="Facebook">f</a><a class="soc-i" href="${esc(S.instagram)}" rel="noopener" aria-label="Instagram">◎</a><a class="soc-i" href="https://www.youtube.com/@eugend5463" rel="noopener" aria-label="YouTube">▶</a></p></div></section>`;
  /* lucrări în evidență: primele 3 din fiecare categorie activă (datele din js/data.js; categoriile dezactivate lipsesc deja) */
  const feat = D.categories.filter(c => c.kind !== 'page').flatMap(c => D.items.filter(i => i.cat === c.id).slice(0, 3));
  const FEATURED_HTML = feat.length ? `<section><div class="wrap"><h2>Lucrări în evidență</h2><p>Câteva lucrări din fiecare categorie, cu mărimea și prețul lor.</p><div class="grid">${feat.map(i => card(i)).join('')}</div><p><a class="btn pill" href="portofoliu/">Tot portofoliul</a></p></div></section>` : '';
  /* contact și legături către paginile statice (pentru cine nu are JavaScript și pentru motoarele de căutare); fără formular, fiindcă acela cere JS */
  const HOME_TAIL = `<section><div class="wrap"><h2>Contact</h2><p>Scrie-mi pentru o ofertă, un print personalizat al unei lucrări de pe Facebook sau Instagram, sau pentru cursuri.</p><p><a href="mailto:${esc(S.email)}">${esc(S.email)}</a><br><a href="${esc(S.facebook)}" rel="noopener">Facebook</a> · <a href="${esc(S.instagram)}" rel="noopener">Instagram</a></p><p class="row"><a class="btn pill" href="cursuri/">Cursuri</a><a class="btn pill" href="articole/">Articole</a><a class="btn pill" href="social/">Din social</a><a class="btn pill" href="despre/">Despre mine</a><a class="btn pill" href="contact/">Contact</a></p></div></section>` +
    (LC === 'ro' ? '<noscript data-notr><p class="wrap">Acest site funcționează cel mai bine cu JavaScript: fără el nu merg căutarea, setările de aspect și cererea de ofertă, dar paginile de mai sus se pot citi normal. Versiunea originală: <a href="https://edart.ro/">edart.ro</a>. Contact: <a href="mailto:eugen@edart.ro">eugen@edart.ro</a>.</p></noscript>' : '');
  page('', {
    title: 'artED — arta lui Eugen Demetercă', desc: HOME_DESC, img: null, pri: '1.0',
    root: LC === 'ro', tail: HOME_TAIL, ld: { '@context': 'https://schema.org', '@type': 'WebSite', name: 'artED', url: U(''), inLanguage: TAG(LC), publisher: { '@type': 'Person', name: 'Eugen Demetercă' } },
    body: `<section class="hero ath"><canvas id="hero" aria-hidden="true"></canvas><div class="wrap ath-grid"><div class="ath-tx"><p class="kick">Pasiune pentru artă</p><h1 data-hb="1" aria-label="${NM}">${letters}</h1><p class="lead">${esc(A0.lead)}</p><p class="mut sm">${esc(A0.studies)}</p><div class="cta"><a class="btn pill mag" href="despre/">Află mai multe…</a> <a class="btn pill mag" href="portofoliu/">Portofoliu</a> <a class="btn pill mag" href="cerere/">Cerere de ofertă</a></div></div><div class="ath-pic"><div class="blob cut"><img src="media/portret.webp" width="800" height="800" alt="Portretul lui Eugen Demetercă" fetchpriority="high" decoding="async"></div>${pxl}</div></div></section>` +
      `<div class="marq" aria-hidden="true"><div class="marq-in">${mq}${mq}</div></div>` +
      SOCIAL_HTML +
      `<section><div class="wrap"><h2>Portofoliu</h2><p>${esc(PORT_DESC)}</p><div class="grid">${D.categories.filter(c => c.kind !== 'page').map(c => `<article class="card"><a href="portofoliu/${c.id}/">${c.cover ? gridImg(c.cover, c.title) : ''}</a><div class="tx"><h2 class="h3"><a href="portofoliu/${c.id}/">${esc(c.title)}</a></h2></div></article>`).join('')}</div><p><a class="btn pill" href="#/">Deschide portofoliul interactiv</a></p></div></section>` +
      FEATURED_HTML +
      `<section><div class="wrap"><h2>Articole utile</h2><div class="grid">${D.posts.map(p => `<article class="card"><a href="articol/${p.id}/">${p.img ? gridImg(p.img, p.title) : ''}</a><div class="tx"><h2 class="h3"><a href="articol/${p.id}/">${esc(p.title)}</a></h2><p>${esc(p.excerpt || '')}</p></div></article>`).join('')}</div></div></section>`
  });
}
}

/* ro întâi (rădăcina = SPA), apoi fiecare limbă disponibilă */
for (const c of AVAIL) { LC = c; I.use(c, DICT[c]); curRel = ''; gen(); }
LC = 'ro'; I.use('ro');
/* sitemap: doar adresele (alternativele hreflang sunt în <head>-ul fiecărei pagini; Google le tratează la fel din HTML sau din sitemap, iar duplicarea ar umfla fișierul de la ~0,3 MB la ~5 MB).
   lastmod = data ultimei schimbări reale a conținutului paginii (amprentă din tools/seo-lastmod.json); fără registru sau cu pagină nouă/schimbată → data construirii */
const smItem = (c, u) => `<url><loc>${UL(c, u.rel)}</loc><lastmod>${lastmod(c, u.rel)}</lastmod><priority>${u.pri}</priority></url>`;
fs.writeFileSync(path.join(out, 'sitemap.xml'), '<?xml version="1.0" encoding="UTF-8"?>\n<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">\n' + AVAIL.flatMap(c => urls.map(u => smItem(c, u))).join('\n') + '\n</urlset>\n');
const stale = Object.keys(SEM).filter(k => !LEDGER[k] || LEDGER[k].split(':')[0] !== SEM[k]).length;
if (!REC && process.env.SEO_LASTMOD === 'update') {
  const L2 = {}; for (const k of Object.keys(SEM).sort()) L2[k] = SEM[k] + ':' + lastmod(...k.split('|'));
  fs.writeFileSync(LEDGER_F, '{\n' + Object.keys(L2).map(k => JSON.stringify(k) + ': ' + JSON.stringify(L2[k])).join(',\n') + '\n}\n');
  console.log('lastmod: registru actualizat (' + stale + ' pagini noi sau schimbate din ' + Object.keys(SEM).length + ') → ' + LEDGER_F + ' (comite-l)');
} else if (!REC && stale) console.log('lastmod: ' + stale + ' din ' + Object.keys(SEM).length + ' pagini sunt noi sau schimbate față de ' + LEDGER_F + ' (primesc data de azi); înainte de publicare: SEO_LASTMOD=update node tools/prerender.mjs <director> și comite registrul');
/* rădăcina ar putea fi cochilia aplicației (dacă pagina de start nu a fost generată): primește și ea lista de limbi și hreflang */
const rootF = path.join(out, 'index.html');
if (fs.existsSync(rootF) && AVAIL.length > 1) { let r = fs.readFileSync(rootF, 'utf8'); const r0 = r; r = r.replace('<ul id="lgFoot" data-notr></ul>', () => '<ul id="lgFoot" data-notr>' + lgList('') + '</ul>'); if (!/<link rel="alternate" hreflang/.test(r)) { r = r.replace('</head>', () => AVAIL.map(c => `<link rel="alternate" hreflang="${TAG(c)}" href="${UL(c, '')}">`).join('\n') + `\n<link rel="alternate" hreflang="x-default" href="${UL('ro', '')}">\n</head>`); } if (r !== r0) fs.writeFileSync(rootF, r); }
if (REC && process.env.I18N_REC_OUT) { fs.writeFileSync(process.env.I18N_REC_OUT, JSON.stringify({ rec: I.state.rec, grp: GRP })); }
console.log('prerender:', urls.length, 'URL-uri ×', AVAIL.length, 'limbi:', AVAIL.join(','));
