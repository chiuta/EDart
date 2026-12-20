// Prerandare statică: generează pagini HTML reale (indexabile) + sitemap.xml + 404.html în _site/, în română și în fiecare limbă disponibilă (/<cod>/…).
// Rulează după copierea site-ului: node tools/prerender.mjs _site
// Mod colectare (inventar de texte): EDART_REC=1 I18N_REC_OUT=fisier.json node tools/prerender.mjs /tmp/x
import fs from 'node:fs'; import path from 'node:path'; import vm from 'node:vm'; import { createRequire } from 'node:module';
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
const tr = s => (LC === 'ro' && !REC) ? s : I.T(String(s));
const urls = [{ rel: '', pri: '1.0' }];
let curRel = '', GRP = {};
/* JSON-LD: traduce doar câmpurile de text, restul rămâne neschimbat */
const LDT = /^(name|headline|jobTitle|alternateName)$/;
function ldTr(o) {
  if (Array.isArray(o)) return o.map(ldTr);
  if (o && typeof o === 'object') { const r = {}; for (const k in o) { const v = o[k]; r[k] = typeof v === 'string' ? (LDT.test(k) ? tr(v) : k === 'description' ? cutW(tr(v), 300) : v) : ldTr(v); } return r; }
  return o;
}
const ldBlock = o => `<script type="application/ld+json">${JSON.stringify(o).replace(/</g, '\\u003c')}</script>`;
function page(rel, o) {
  const url = U(rel);
  const dsrc = (LC === 'ro' && o.cut) ? cutW(o.desc, o.cut) : o.desc;       // în română tăiem direct; în alte limbi tăiem după traducere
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
    .replace('<meta charset="utf-8">', '<meta charset="utf-8">\n<base href="/">');
  h = h.replace(/(<meta property="og:type" content=")[^"]*/, `$1${o.type || 'website'}`);
  if (o.img) h = h.replace(/<meta property="og:image:(type|width|height)"[^>]*>\n?/g, '').replace(/(<meta property="og:image:alt" content=")[^"]*/, `$1${esc(o.imgAlt || o.title)}`);
  if (o.noindex) h = h.replace(/(<meta name="robots" content=")[^"]*/, '$1noindex, follow');
  h = h.replace('<body>', '<body data-static="1">');
  /* sub <base href="/"> un „#app” simplu ar duce la rădăcină (SPA); linkul de salt trebuie să arate spre pagina curentă (verificat de tools/link-check.mjs) */
  h = h.replace('<a class="skip" href="#app">', () => `<a class="skip" href="/${encodeURI(LP() + rel)}#app">`);
  /* titlurile h1/h2 primesc de la început fontul pensulat (ca în aplicație); h2.h3 rămân simple */
  const hbBody = o.body.replace(/<(h[12])((?:\s[^>]*)?)>/g, (m, t, a) => /\bclass="[^"]*\bh3\b/.test(a) ? m : /\bclass="/.test(a) ? `<${t}${a.replace(/\bclass="/, 'class="hb ')}>` : `<${t} class="hb"${a}>`);
  h = h.replace(/<main id="app"[^>]*>[\s\S]*?<\/main>/, () => `<main id="app" tabindex="-1">${hbBody}</main>`);
  if (LC !== 'ro') {
    /* legăturile interne către pagini statice rămân în limba curentă */
    h = h.replace(/(<a\s[^>]*?href=")([^"#][^"]*)(")/g, (m, a, href, z) => (/^(?:[a-z][a-z0-9+.-]*:|\/|\.\.)/i.test(href) ? m : a + LC + '/' + (href === './' ? '' : href.replace(/^\.\//, '')) + z));
  }
  const ldAll = [];
  h = h.replace(/<script type="application\/ld\+json">([\s\S]*?)<\/script>\n?/g, (m, j) => { try { ldAll.push(JSON.parse(j)); } catch (e) { } return ''; });
  if (o.ld) ldAll.push(o.ld);
  if (!GRP.__cur) GRP.__cur = rel;
  const before = REC ? new Set(Object.keys(I.state.rec)) : null;
  if (!o.noindex && (LC !== 'ro' || REC)) { const th = I.H(h); if (LC !== 'ro') h = th; }
  if (REC) for (const id in I.state.rec) if (!before.has(id) && !GRP[id]) GRP[id] = 'static:' + rel;
  const lds = ldAll.map(x => { const y = ldTr(x); if (LC === 'ro' && !REC) return y; return y; });
  if (LC !== 'ro') {
    const L = I.BY[LC];
    h = h.replace(/<html lang="ro"/, `<html lang="${LC}"${L.dir === 'rtl' ? ' dir="rtl"' : ''}`)
      .replace(/(<meta property="og:locale" content=")[^"]*/, `$1${L.og}`);
    if (o.cut) h = h.replace(/(<meta (?:name="(?:description|twitter:description)"|property="og:description") content=")([^"]*)/g, (m, a, v) => a + esc(cutW(unesc(v), o.cut)));
  }
  let tail = lds.map(ldBlock).join('\n');
  if (!o.noindex && !o.nomap && AVAIL.length > 1) {
    tail += '\n' + AVAIL.map(c => `<link rel="alternate" hreflang="${c}" href="${UL(c, rel)}">`).join('\n') + `\n<link rel="alternate" hreflang="x-default" href="${UL('ro', rel)}">`;
  }
  h = h.replace('</head>', () => tail + '\n</head>');
  h = h.replace('<ul id="lgFoot" data-notr></ul>', () => '<ul id="lgFoot" data-notr>' + lgList(!o.noindex && !o.nomap ? rel : '') + '</ul>');
  const orel = LP() + rel;
  const file = orel.endsWith('.html') ? path.join(out, orel) : path.join(out, orel, 'index.html');
  fs.mkdirSync(path.dirname(file), { recursive: true }); fs.writeFileSync(file, h);
  if (LC === 'ro' && !o.noindex && !o.nomap) urls.push({ rel, pri: o.pri || '0.6' });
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
const card = (it, hi) => `<article class="card"><a href="lucrare/${slug(it)}/">${itemImg(it) ? gridImg(itemImg(it), it.title, hi) : ''}</a><div class="tx"><h2 class="h3"><a href="lucrare/${slug(it)}/">${esc(it.title)}</a></h2><p class="mut">${esc(it.size || '')} ${price(it) ? '· ' + price(it) : ''}</p></div></article>`;

function gen() {
// Portofoliu
page('portofoliu/', {
  title: 'Portofoliu — artED', desc: 'Tablouri în serie limitată și deschisă, fotografii, căni, tricouri, ceasuri și calendare cu lucrări de Eugen Demetercă.', img: cat('limitata')?.cover, pri: '0.9',
  body: `<section><div class="wrap">${crumbs(['Acasă', './'], ['Portofoliu'])}<h1>Portofoliu</h1>` + D.categories.filter(c => c.kind !== 'page').map((c, ci) => `<h2 class="h3">${esc(c.title)}</h2><p>${esc(c.desc)}</p><div class="grid">${D.items.filter(i => i.cat === c.id).map((i2, k) => card(i2, !ci && !k)).join('')}</div>`).join('') + `<p><a class="btn" href="#/portofoliu">Deschide portofoliul interactiv</a></p></div></section>`
});
// Lucrări
for (const it of D.items) {
  const c = cat(it.cat), lo = minP(it);
  const ld = { '@context': 'https://schema.org', '@type': 'Product', name: it.title, image: abs(itemImg(it)), description: c?.desc || '', brand: { '@type': 'Brand', name: 'artED' }, creator: { '@type': 'Person', name: 'Eugen Demetercă' } };
  if (isFinite(lo)) ld.offers = { '@type': 'AggregateOffer', priceCurrency: 'RON', lowPrice: lo, highPrice: Math.max(...it.options.map(o => o.p)), offerCount: it.options.length, availability: 'https://schema.org/InStock', url: U('lucrare/' + slug(it) + '/') };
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
    ld: { '@context': 'https://schema.org', '@type': 'Article', headline: p.title, datePublished: p.date, image: abs(p.img), author: { '@type': 'Person', name: 'Eugen Demetercă' }, mainEntityOfPage: U('articol/' + p.id + '/') },
    body: `<section><div class="wrap prose">${crumbs(['Acasă', './'], ['Articole', 'articole/'], [p.title])}<h1${roN ? ' lang="ro" dir="ltr"' : ''}>${esc(p.title)}</h1><p class="mut">${esc(p.date)} · Eugen Demetercă</p>${roN ? '<p class="note artro">Acest articol este disponibil integral doar în limba română; textul de mai jos este cel original.</p>' : ''}${(!roN && I.ARTM && I.ARTM.includes(LC)) ? `<p class="note artmt">Acest articol a fost tradus automat (model NLLB-200, cu completări de la Claude) și nu a fost revizuit de un vorbitor nativ; pot exista greșeli.</p><p class="note artmt"><a href="/articol/${p.id}/" data-lgro="1">Citește originalul în română</a></p>` : ''}${p.img ? `<p>${mainImg(p.img, p.title)}</p>` : ''}<div id="readable"${roN ? ' lang="ro" dir="ltr"' : ''}>${paras}</div><p><a href="${esc(p.orig || '')}" rel="noopener">Articolul pe edart.ro</a></p></div></section>`
  });
}
// Despre
const A = D.about;
page('despre/', {
  title: 'Despre Eugen Demetercă — artED', desc: A.lead, img: A.img, pri: '0.7',
  body: `<section><div class="wrap prose">${crumbs(['Acasă', './'], ['Despre'])}<h1>Despre Eugen Demetercă</h1><p>${esc(A.lead)}</p>${(A.full || []).map(t => `<p>${esc(t)}</p>`).join('')}<p>${esc(A.studies)}</p>${A.timeline ? `<h2 class="h3">Parcurs</h2><ul>${A.timeline.map(([a, b]) => `<li><b>${esc(a)}</b> — ${esc(b)}</li>`).join('')}</ul>` : ''}${A.awards ? `<h2 class="h3">Premii</h2><ul>${A.awards.map(a => `<li>${esc(a)}</li>`).join('')}</ul>` : ''}</div></section>`
});
// Cursuri
page('cursuri/', {
  title: 'Cursuri de grafică asistată de IA — artED', cut: 200, desc: (D.coursesPage?.intro || []).slice(0, 2).join(' ') || 'Cursuri de grafică asistată de inteligența artificială.', img: cat('cursuri')?.cover, pri: '0.7',
  body: `<section><div class="wrap prose">${crumbs(['Acasă', './'], ['Cursuri'])}<h1>Cursuri</h1>${(D.coursesPage?.intro || []).map(t => `<p>${esc(t)}</p>`).join('')}${D.courses.map(c => `<h2 class="h3">${esc(c.title)}</h2><p class="mut">${esc(c.level || '')}</p><p>${esc(c.text)}</p>${c.topics ? `<ul>${c.topics.map(t => `<li>${esc(t)}</li>`).join('')}</ul>` : ''}`).join('')}<p><a class="btn" href="#/cerere">Cere ofertă</a></p></div></section>`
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
const legalHtml = (D.legal || []).map(t => (t.length < 70 && !/[.!?]$/.test(t)) ? `<h2 class="h3">${esc(t)}</h2>` : `<p>${esc(t)}</p>`).join('');
page('legal/', { title: 'Confidențialitate și cookie-uri — artED', desc: 'Politica de confidențialitate și de cookie-uri a site-ului artED.', pri: '0.3', body: `<section><div class="wrap prose">${crumbs(['Acasă', './'], ['Legal'])}<h1>Confidențialitate și cookie-uri</h1>${(LC !== 'ro' || REC) ? '<p class="note legro">Traducerea are caracter informativ; în caz de diferențe, prevalează versiunea în limba română.</p>' : ''}${legalHtml}</div></section>` });
page('calitate/', { title: 'Calitate și securitate — artED', desc: 'Scoruri Lighthouse, accesibilitate și securitate pentru site-ul artED.', pri: '0.3', body: `<section><div class="wrap prose">${crumbs(['Acasă', './'], ['Calitate'])}<h1>Calitate și securitate</h1><p>Site static, fără cookie-uri de urmărire, fără resurse de la terți. <a href="#/calitate">Vezi raportul complet</a>.</p></div></section>` });
page('cerere/', { title: 'Cerere de ofertă — artED', desc: 'Alege lucrările dorite și trimite o cerere de ofertă lui Eugen Demetercă.', pri: '0.5', body: `<section><div class="wrap prose">${crumbs(['Acasă', './'], ['Cerere de ofertă'])}<h1>Cerere de ofertă</h1><p>Adaugă lucrările în coș din portofoliu și trimite cererea pe e-mail.</p><p><a class="btn" href="#/cerere">Deschide formularul</a> <a class="btn" href="portofoliu/">Portofoliul</a></p></div></section>` });
// Social: listă + pe surse + câte o pagină pentru fiecare postare (doar pentru distribuire, noindex)
const SRCN = { facebook: 'Facebook', instagram: 'Instagram', youtube: 'YouTube' };
const clean = t => { t = (t || '').trim(); return (/Vezi mai mult|See more/.test(t) || /https?:\/\/\S*\.\.\./.test(t)) ? '' : t; };
const socOk = SOC.map(x => ({ ...x, text: clean(x.text) })).filter(x => x.text || x.img || x.full);
const firstImg = src => (socOk.find(x => (!src || x.src === src) && (x.full || x.img)) || {}).full || (socOk.find(x => (!src || x.src === src) && x.img) || {}).img || null;
page('social/', { title: 'Din social — artED', desc: 'Postări recente ale lui Eugen Demetercă de pe Facebook, Instagram și YouTube.', img: firstImg(), pri: '0.6', body: `<section><div class="wrap">${crumbs(['Acasă', './'], ['Din social'])}<h1>Din social</h1><p>Postări de pe Facebook, Instagram și YouTube.</p><p>${Object.keys(SRCN).map(k => `<a class="btn" href="social/${k}/">${SRCN[k]}</a>`).join(' ')} <a class="btn" href="#/social">Deschide interactiv</a></p></div></section>` });
for (const k of Object.keys(SRCN)) page(`social/${k}/`, { title: `${SRCN[k]} — artED`, desc: `Postările lui Eugen Demetercă de pe ${SRCN[k]}.`, img: firstImg(k), pri: '0.5', body: `<section><div class="wrap">${crumbs(['Acasă', './'], ['Din social', 'social/'], [SRCN[k]])}<h1>${SRCN[k]}</h1><p><a class="btn" href="#/social/${k}">Deschide interactiv</a></p></div></section>` });
if (LC === 'ro') for (const x of socOk) {
  const im0 = x.full || x.img, im = im0 && !im0.startsWith('http') ? im0 : null, tx = x.text, ttl = (tx.split(/\n/)[0] || `Postare ${SRCN[x.src] || ''}`).slice(0, 80);
  page(`social/p/${x.id}/`, {
    title: `${ttl} — ${SRCN[x.src] || 'Social'} — artED`, desc: (tx || ttl).replace(/\s+/g, ' ').slice(0, 200), img: im, type: 'article', noindex: true,
    body: `<section><div class="wrap prose">${crumbs(['Acasă', './'], ['Din social', 'social/'], [SRCN[x.src] || 'Postare'])}<h1 class="h3">${esc(ttl)}</h1>${im ? `<p>${mainImg(im, ttl)}</p>` : ''}${tx ? `<p>${esc(tx).replace(/\n/g, '<br>')}</p>` : ''}<p>${x.url ? `<a class="btn" href="${esc(x.url)}" rel="noopener">Postarea originală</a> ` : ''}<a class="btn" href="#/social">Toate postările</a></p></div></section>`
  });
}
// 404
if (LC === 'ro') page('404.html', { title: 'Pagină negăsită — artED', desc: 'Pagina nu există.', noindex: true, body: '<section><div class="wrap"><h1>Pagină negăsită</h1><p>Adresa nu există sau a fost mutată.</p><p><a class="btn" href="./">Înapoi acasă</a> <a class="btn" href="portofoliu/">Portofoliu</a></p></div></section>' });

// Pagina de start statică pentru limbile ≠ română (în română, rădăcina este aplicația interactivă)
if (LC !== 'ro' || REC) {
  const A0 = D.about;
  /* același hero ca în aplicație: canvas cu mozaic, litere animate, pătrățele în culorile siglei, sigla și banda de categorii */
  const NM = 'Eugen Demetercă'; let ci = 0;
  const letters = NM.split(' ').map(w => '<span class="wd">' + w.split('').map(ch => `<span class="lt" style="--i:${ci++}">${esc(ch)}</span>`).join('') + '</span>').join(' ');
  const PAL = ['#ff9b3d', '#ffc247', '#ee6f72', '#c978c9', '#f29be9', '#ffb06b'];
  const pxl = PAL.map((c, i) => `<i class="pxl" style="--c:${c};--d:${i * 1.3}s;--x:${[8, 86, 4, 92, 18, 78][i]}%;--y:${[14, 8, 72, 66, 92, 90][i]}%"></i>`).join('');
  const mqNames = D.categories.map(c => c.short), mq = mqNames.concat(mqNames).map(t => `<span>${esc(t)}</span><b></b>`).join('');
  page('', {
    title: 'artED — arta lui Eugen Demetercă', desc: 'artED: portofoliul și magazinul artistului vizual Eugen Demetercă — tablouri în serie limitată și deschisă, fotografie, căni, tricouri, ceasuri, calendare și cursuri de grafică asistată de IA.', img: null, pri: '1.0',
    body: `<section class="hero ath"><canvas id="hero" aria-hidden="true"></canvas><div class="wrap ath-grid"><div class="ath-tx"><p class="kick">Pasiune pentru artă</p><h1 data-hb="1" aria-label="${NM}">${letters}</h1><p class="lead">${esc(A0.lead)}</p><p class="mut sm">${esc(A0.studies)}</p><div class="cta"><a class="btn pill mag" href="despre/">Află mai multe…</a> <a class="btn pill mag" href="portofoliu/">Portofoliu</a> <a class="btn pill mag" href="cerere/">Cerere de ofertă</a></div></div><div class="ath-pic"><div class="blob cut"><img src="media/portret.webp" width="800" height="534" alt="Portretul lui Eugen Demetercă" fetchpriority="high" decoding="async"></div>${pxl}<img class="hero-logo" src="media/logo-320.webp" width="150" height="150" alt="artED" decoding="async"></div></div></section>` +
      `<div class="marq" aria-hidden="true"><div class="marq-in">${mq}${mq}</div></div>` +
      `<section><div class="wrap"><h2>Portofoliu</h2><div class="grid">${D.categories.filter(c => c.kind !== 'page').map(c => `<article class="card"><a href="portofoliu/${c.id}/">${c.cover ? gridImg(c.cover, c.title) : ''}</a><div class="tx"><h2 class="h3"><a href="portofoliu/${c.id}/">${esc(c.title)}</a></h2></div></article>`).join('')}</div><p><a class="btn pill" href="#/">Deschide portofoliul interactiv</a></p></div></section>` +
      `<section><div class="wrap"><h2>Articole utile</h2><div class="grid">${D.posts.map(p => `<article class="card"><a href="articol/${p.id}/">${p.img ? gridImg(p.img, p.title) : ''}</a><div class="tx"><h2 class="h3"><a href="articol/${p.id}/">${esc(p.title)}</a></h2><p>${esc(p.excerpt || '')}</p></div></article>`).join('')}</div></div></section>`
  });
}
}

/* ro întâi (rădăcina = SPA), apoi fiecare limbă disponibilă */
for (const c of AVAIL) { LC = c; I.use(c, DICT[c]); curRel = ''; gen(); }
LC = 'ro'; I.use('ro');
const today = new Date().toISOString().slice(0, 10);
const smItem = (c, u) => `<url><loc>${UL(c, u.rel)}</loc><lastmod>${today}</lastmod><priority>${u.pri}</priority>${AVAIL.map(x => `<xhtml:link rel="alternate" hreflang="${x}" href="${UL(x, u.rel)}"/>`).join('')}<xhtml:link rel="alternate" hreflang="x-default" href="${UL('ro', u.rel)}"/></url>`;
fs.writeFileSync(path.join(out, 'sitemap.xml'), '<?xml version="1.0" encoding="UTF-8"?>\n<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9" xmlns:xhtml="http://www.w3.org/1999/xhtml">\n' + AVAIL.flatMap(c => urls.map(u => smItem(c, u))).join('\n') + '\n</urlset>\n');
/* rădăcina (SPA) primește și ea alternativele hreflang */
const rootF = path.join(out, 'index.html');
if (fs.existsSync(rootF) && AVAIL.length > 1) { let r = fs.readFileSync(rootF, 'utf8'); const r0 = r; r = r.replace('<ul id="lgFoot" data-notr></ul>', () => '<ul id="lgFoot" data-notr>' + lgList('') + '</ul>'); if (!/<link rel="alternate" hreflang/.test(r)) { r = r.replace('</head>', () => AVAIL.map(c => `<link rel="alternate" hreflang="${c}" href="${UL(c, '')}">`).join('\n') + `\n<link rel="alternate" hreflang="x-default" href="${UL('ro', '')}">\n</head>`); } if (r !== r0) fs.writeFileSync(rootF, r); }
if (REC && process.env.I18N_REC_OUT) { fs.writeFileSync(process.env.I18N_REC_OUT, JSON.stringify({ rec: I.state.rec, grp: GRP })); }
console.log('prerender:', urls.length, 'URL-uri ×', AVAIL.length, 'limbi:', AVAIL.join(','));
