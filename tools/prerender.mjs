// Prerandare statică: generează pagini HTML reale (indexabile) + sitemap.xml + 404.html în _site/
// Rulează după copierea site-ului: node tools/prerender.mjs _site
import fs from 'node:fs'; import path from 'node:path'; import vm from 'node:vm';
const out = process.argv[2] || '_site', ORIGIN = 'https://edart.fediverse.ro';
const ctx = { window: {} }; ctx.window.window = ctx.window; vm.createContext(ctx);
for (const f of ['js/data.js', 'js/articles.js']) vm.runInContext(fs.readFileSync(f, 'utf8'), ctx, { filename: f });
const D = ctx.window.EDART, S = D.site;
const tpl = fs.readFileSync('index.html', 'utf8');
const esc = s => String(s ?? '').replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
const slug = it => (it.title || '').normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '') + '-' + it.id;
const cat = id => D.categories.find(c => c.id === id);
const abs = p => p ? (p.startsWith('http') ? p : ORIGIN + '/' + p) : ORIGIN + '/og-default.jpg';
const minP = it => Math.min(...(it.options || []).map(o => o.p).filter(Boolean));
const urls = [{ loc: '/', pri: '1.0' }];
function page(rel, o) {
  let h = tpl;
  const url = ORIGIN + '/' + rel;
  h = h.replace(/<title>[\s\S]*?<\/title>/, `<title>${esc(o.title)}</title>`)
    .replace(/(<meta name="description" content=")[^"]*/, `$1${esc(o.desc)}`)
    .replace(/(<link rel="canonical" href=")[^"]*/, `$1${url}`)
    .replace(/(<meta property="og:url" content=")[^"]*/, `$1${url}`)
    .replace(/(<meta property="og:title" content=")[^"]*/, `$1${esc(o.title)}`)
    .replace(/(<meta name="twitter:title" content=")[^"]*/, `$1${esc(o.title)}`)
    .replace(/(<meta property="og:description" content=")[^"]*/, `$1${esc(o.desc)}`)
    .replace(/(<meta name="twitter:description" content=")[^"]*/, `$1${esc(o.desc)}`)
    .replace(/(<meta property="og:image" content=")[^"]*/, `$1${abs(o.img)}`)
    .replace(/(<meta name="twitter:image" content=")[^"]*/, `$1${abs(o.img)}`)
    .replace('<meta charset="utf-8">', '<meta charset="utf-8">\n<base href="/">');
  if (o.noindex) h = h.replace(/(<meta name="robots" content=")[^"]*/, '$1noindex, follow');
  if (o.ld) h = h.replace('</head>', `<script type="application/ld+json">${JSON.stringify(o.ld).replace(/</g, '\\u003c')}</script>\n</head>`);
  h = h.replace('<body>', '<body data-static="1">');
  h = h.replace(/<main id="app"[^>]*>[\s\S]*?<\/main>/, `<main id="app" tabindex="-1">${o.body}</main>`);
  const f = path.join(out, rel, rel.endsWith('.html') ? '' : 'index.html'); const file = rel.endsWith('.html') ? path.join(out, rel) : f;
  fs.mkdirSync(path.dirname(file), { recursive: true }); fs.writeFileSync(file, h);
  if (!o.noindex) urls.push({ loc: '/' + rel, pri: o.pri || '0.6' });
}
const crumbs = (...a) => '<div class="crumbs">' + a.map(([t, h]) => h ? `<a href="${h}">${esc(t)}</a>` : esc(t)).join(' › ') + '</div>';
const price = it => isFinite(minP(it)) ? `de la ${minP(it)} lei` : '';
const itemImg = it => it.img || cat(it.cat)?.cover || null;
const card = it => `<article class="card"><a href="lucrare/${slug(it)}/">${itemImg(it) ? `<img src="${esc(itemImg(it))}" alt="${esc(it.title)}" loading="lazy" decoding="async">` : ''}</a><div class="tx"><h2 class="h3"><a href="lucrare/${slug(it)}/">${esc(it.title)}</a></h2><p class="mut">${esc(it.size || '')} ${price(it) ? '· ' + price(it) : ''}</p></div></article>`;

// Portofoliu
page('portofoliu/', {
  title: 'Portofoliu — artED', desc: 'Tablouri în serie limitată și deschisă, fotografii, căni, tricouri, ceasuri și calendare cu lucrări de Eugen Demetercă.', pri: '0.9',
  body: `<section><div class="wrap">${crumbs(['Acasă', './'], ['Portofoliu'])}<h1>Portofoliu</h1>` + D.categories.filter(c => c.kind !== 'page').map(c => `<h2 class="h3">${esc(c.title)}</h2><p>${esc(c.desc)}</p><div class="grid">${D.items.filter(i => i.cat === c.id).map(card).join('')}</div>`).join('') + `<p><a class="btn" href="#/portofoliu">Deschide portofoliul interactiv</a></p></div></section>`
});
// Lucrări
for (const it of D.items) {
  const c = cat(it.cat), lo = minP(it);
  const ld = { '@context': 'https://schema.org', '@type': 'Product', name: it.title, image: abs(itemImg(it)), description: (c?.desc || '').slice(0, 300), brand: { '@type': 'Brand', name: 'artED' }, creator: { '@type': 'Person', name: 'Eugen Demetercă' } };
  if (isFinite(lo)) ld.offers = { '@type': 'AggregateOffer', priceCurrency: 'RON', lowPrice: lo, highPrice: Math.max(...it.options.map(o => o.p)), offerCount: it.options.length, availability: 'https://schema.org/InStock', url: ORIGIN + '/lucrare/' + slug(it) + '/' };
  page(`lucrare/${slug(it)}/`, {
    title: `${it.title} — ${c?.short || 'Lucrare'} — artED`, desc: `${it.title}${it.size ? ', ' + it.size : ''} — ${c?.short || ''} de Eugen Demetercă${isFinite(lo) ? ', ' + price(it) : ''}.`, img: itemImg(it), ld,
    body: `<section><div class="wrap prose">${crumbs(['Acasă', './'], ['Portofoliu', 'portofoliu/'], [it.title])}<h1>${esc(it.title)}</h1>${itemImg(it) ? `<p><img src="${esc(itemImg(it))}" alt="${esc(it.title)}" style="max-width:100%;max-height:75vh;width:auto;height:auto"></p>` : ''}<p class="mut">${esc(c?.title || '')}${it.series ? ' · ex. ' + esc(it.series) : ''}</p><p>${esc(c?.desc || '')}</p><h2 class="h3">Variante și prețuri</h2><ul>${(it.options || []).map(o => `<li>${esc(o.l)} — ${o.p} lei</li>`).join('')}</ul>${it.extras ? `<p>${esc(it.extras)}</p>` : ''}<p><a class="btn" href="#/portofoliu/${it.cat}">Alege și cere ofertă</a> <a class="btn" href="portofoliu/">Tot portofoliul</a></p></div></section>`
  });
}
// Articole
page('articole/', {
  title: 'Articole — artED', desc: 'Articole despre fotografie, grafică digitală și crearea lucrărilor, de Eugen Demetercă.', pri: '0.7',
  body: `<section><div class="wrap">${crumbs(['Acasă', './'], ['Articole'])}<h1>Articole</h1><div class="grid">${D.posts.map(p => `<article class="card"><a href="articol/${p.id}/">${p.img ? `<img src="${esc(p.img)}" alt="${esc(p.title)}" loading="lazy">` : ''}</a><div class="tx"><h2 class="h3"><a href="articol/${p.id}/">${esc(p.title)}</a></h2><p class="mut">${esc(p.date)}</p><p>${esc(p.excerpt || '')}</p></div></article>`).join('')}</div></div></section>`
});
for (const p of D.posts) {
  const paras = (p.full || []).map(b => b.h ? `<h2 class="h3">${esc(b.h)}</h2>` : b.t ? `<p>${esc(b.t)}</p>` : '').join('');
  page(`articol/${p.id}/`, {
    title: `${p.title} — artED`, desc: p.excerpt || p.title, img: p.img, pri: '0.7',
    ld: { '@context': 'https://schema.org', '@type': 'Article', headline: p.title, datePublished: p.date, image: abs(p.img), author: { '@type': 'Person', name: 'Eugen Demetercă' }, mainEntityOfPage: ORIGIN + '/articol/' + p.id + '/' },
    body: `<section><div class="wrap prose">${crumbs(['Acasă', './'], ['Articole', 'articole/'], [p.title])}<h1>${esc(p.title)}</h1><p class="mut">${esc(p.date)} · Eugen Demetercă</p>${p.img ? `<p><img src="${esc(p.img)}" alt="${esc(p.title)}" style="max-width:100%;max-height:75vh;width:auto;height:auto"></p>` : ''}${paras}<p><a href="${esc(p.orig || '')}" rel="noopener">Articolul pe edart.ro</a></p></div></section>`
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
  title: 'Cursuri de grafică asistată de IA — artED', desc: (D.coursesPage?.intro || []).slice(0, 2).join(' ').slice(0, 200) || 'Cursuri de grafică asistată de inteligența artificială.', pri: '0.7',
  body: `<section><div class="wrap prose">${crumbs(['Acasă', './'], ['Cursuri'])}<h1>Cursuri</h1>${(D.coursesPage?.intro || []).map(t => `<p>${esc(t)}</p>`).join('')}${D.courses.map(c => `<h2 class="h3">${esc(c.title)}</h2><p class="mut">${esc(c.level || '')}</p><p>${esc(c.text)}</p>${c.topics ? `<ul>${c.topics.map(t => `<li>${esc(t)}</li>`).join('')}</ul>` : ''}`).join('')}<p><a class="btn" href="#/cerere">Cere ofertă</a></p></div></section>`
});
// Contact
page('contact/', {
  title: 'Contact — artED', desc: 'Scrie-i lui Eugen Demetercă pentru o ofertă, un print personalizat sau un curs.', pri: '0.5',
  body: `<section><div class="wrap prose">${crumbs(['Acasă', './'], ['Contact'])}<h1>Contact</h1><p>E-mail: <a href="mailto:${esc(S.email)}">${esc(S.email)}</a></p><p><a href="${esc(S.facebook)}" rel="noopener">Facebook</a> · <a href="${esc(S.instagram)}" rel="noopener">Instagram</a></p><p><a class="btn" href="#/contact">Formular de contact</a></p></div></section>`
});
// 404
page('404.html', { title: 'Pagină negăsită — artED', desc: 'Pagina nu există.', noindex: true, body: '<section><div class="wrap"><h1>Pagină negăsită</h1><p>Adresa nu există sau a fost mutată.</p><p><a class="btn" href="./">Înapoi acasă</a> <a class="btn" href="portofoliu/">Portofoliu</a></p></div></section>' });
const today = new Date().toISOString().slice(0, 10);
fs.writeFileSync(path.join(out, 'sitemap.xml'), '<?xml version="1.0" encoding="UTF-8"?>\n<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">\n' + urls.map(u => `<url><loc>${ORIGIN}${u.loc}</loc><lastmod>${today}</lastmod><priority>${u.pri}</priority></url>`).join('\n') + '\n</urlset>\n');
console.log('prerender:', urls.length, 'URL-uri');
