window.I18N.boot(function () {
  'use strict';
  var I = window.I18N, HT = I.H, TX = I.T;
  /* note de limbă: în română nu apar; în modul de colectare apar mereu, ca să intre în inventar */
  function recMode() { return !!(I.state && I.state.rec); }
  function artNote() { var c = I.cur().c; return (recMode() || (c !== 'ro' && I.ARTL.indexOf(c) < 0)) ? '<p class="note artro">Acest articol este disponibil integral doar în limba română; textul de mai jos este cel original.</p>' : ''; }
  function artMt(id) { var c = I.cur().c; return (recMode() || (c !== 'ro' && I.ARTM && I.ARTM.indexOf(c) > -1)) ? '<p class="note artmt">Acest articol a fost tradus automat (model NLLB-200, cu completări de la Claude) și nu a fost revizuit de un vorbitor nativ; pot exista greșeli.</p><p class="note artmt"><a href="' + esc(langHref('ro')) + '" data-lgro="1">Citește originalul în română</a></p>' : ''; }
  function legNote() { return (recMode() || I.cur().c !== 'ro') ? window.EDART.legNote() : ''; } /* același text pentru toate limbile ≠ ro (definit în js/data.js; îl folosește și prerandarea) */
  var D = window.EDART, S = D.site;
  var $ = function (s, r) { return (r || document).querySelector(s); };
  var $$ = function (s, r) { return Array.prototype.slice.call((r || document).querySelectorAll(s)); };
  var root = document.documentElement, app = $('#app');

  /* ---------- stocare (try/catch: poate lipsi) ---------- */
  function load(k, d) { try { var v = localStorage.getItem('edart.' + k); return v === null ? d : JSON.parse(v); } catch (e) { return d; } }
  function save(k, v) { try { localStorage.setItem('edart.' + k, JSON.stringify(v)); } catch (e) { } }
  function drop(k) { try { localStorage.removeItem('edart.' + k); } catch (e) { } }
  drop('remote'); /* setare scoasă (imaginile sunt locale); cheia rămasă de la vizite mai vechi se șterge */

  var prefs = { theme: load('theme', 'atelier'), font: load('font', 'verdana'), fs: load('fs', 100), motion: load('motion', !matchMedia('(prefers-reduced-motion:reduce)').matches), hero: load('hero', null), auto: load('auto', false) }; /* hero = alegerea explicită a vizitatorului pentru mișcarea din hero (butonul Pauză/Redare): null = urmează „Animații” și setarea de sistem „mișcare redusă” */
  var cart = load('cart', []).filter(function (l) { return l && itemOf(l.id); }); /* lucrările din secțiunile dezactivate temporar (window.EDART_OFF) ies din coș */

  function esc(s) { return String(s == null ? '' : s).replace(/[&<>"']/g, function (c) { return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]; }); }
  function lei(n) { return n == null ? TX('preț la cerere') : n.toLocaleString('ro-RO') + ' lei'; }
  function applyPrefs() {
    root.dataset.theme = prefs.theme; root.dataset.font = prefs.font; root.dataset.motion = prefs.motion ? 'on' : 'off'; root.dataset.hero = heroOn() ? 'on' : 'off';
    root.style.setProperty('--fs', prefs.fs);
    $$('input[name=theme]').forEach(function (i) { i.checked = i.value === prefs.theme; });
    $$('input[name=font]').forEach(function (i) { i.checked = i.value === prefs.font; });
    $('#fsize').value = prefs.fs; $('#optMotion').checked = prefs.motion;
    startHero(); /* hotărăște singur: tema „contrast” nu are mișcare */
  }

  /* ---------- coperți generate ---------- */
  function hash(s) { var h = 2166136261; for (var i = 0; i < s.length; i++) { h ^= s.charCodeAt(i); h = Math.imul(h, 16777619); } return h >>> 0; }
  function cover(title) {
    var h = hash(title), a = h % 360, b = (a + 70 + (h >> 8) % 120) % 360, c = (b + 90) % 360;
    var shapes = '';
    for (var i = 0; i < 6; i++) { var x = (h >> (i * 3)) % 400, y = (h >> (i * 2 + 1)) % 300, r = 40 + (h >> (i + 4)) % 120; shapes += '<circle cx="' + x + '" cy="' + y + '" r="' + r + '" fill="hsl(' + ((a + i * 47) % 360) + ' 80% 60% / .35)"/>'; }
    var t = String(title).slice(0, 28).replace(/[&<>"]/g, '');
    var svg = '<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 400 300"><defs><linearGradient id="g" x1="0" y1="0" x2="1" y2="1"><stop offset="0" stop-color="hsl(' + a + ' 70% 28%)"/><stop offset="1" stop-color="hsl(' + b + ' 70% 38%)"/></linearGradient></defs><rect width="400" height="300" fill="url(#g)"/>' + shapes + '<path d="M0 220 Q100 160 200 210 T400 190 V300 H0Z" fill="hsl(' + c + ' 60% 20% / .6)"/><text x="20" y="278" fill="#fff" font-family="Verdana,sans-serif" font-size="20" opacity=".9">' + t + '</text></svg>';
    return 'data:image/svg+xml;charset=utf-8,' + encodeURIComponent(svg);
  }
  function img(src, title, cls, notr) {
    var real = !!src, th = real && /^media\/(20\d\d)\//.test(src) ? 'media/t/' + src.slice(6) + '.webp' : null;
    return '<img ' + (cls ? 'class="' + cls + '" ' : '') + 'src="' + esc(th || (real ? src : cover(title))) + '" alt="' + esc(title) + '"' + (notr ? ' data-notr' : '') + ' loading="lazy" decoding="async" data-t="' + esc(title) + '"' + (th ? ' data-o="' + esc(src) + '" srcset="' + esc(th.replace('media/t/', 'media/t2/')) + ' 420w, ' + esc(th) + ' 640w" sizes="(max-width:860px) 50vw, 33vw"' : '') + (function () { var d = window.EDART_DIM && window.EDART_DIM[th || src]; return d ? ' width="' + d[0] + '" height="' + d[1] + '"' : ' width="400" height="300"'; })() + (real ? ' referrerpolicy="no-referrer"' : '') + '>';
  }
  document.addEventListener('error', function (e) { var t = e.target; if (t && t.tagName === 'IMG' && t.dataset.t && !t.dataset.fbk) { if (t.dataset.o && !t.dataset.o2) { t.dataset.o2 = '1'; t.removeAttribute('srcset'); t.src = t.dataset.o; return; } t.dataset.fbk = '1'; t.src = cover(t.dataset.t); } }, true);

  /* ---------- preț ---------- */
  function unit(item, oi, cotton) {
    var p = item.options[oi] && item.options[oi].p; if (p == null) return null;
    var canvas = item.canvasChoice && /Pânză|pânză/.test(item.options[oi].l);
    return Math.round(p * (cotton && canvas ? 1 + S.cottonExtra : 1));
  }
  function disc(q) { var d = 0; S.discounts.forEach(function (x) { if (q >= x.qty) d = x.off; }); return d; }
  function lineTotal(u, q) { return u == null ? null : Math.round(u * q * (1 - disc(q) / 100)); }
  function minPrice(it) { var m = null; it.options.forEach(function (o) { if (o.p != null && (m == null || o.p < m)) m = o.p; }); return m; }
  function catOf(id) { return D.categories.filter(function (c) { return c.id === id; })[0]; }
  function itemOf(id) { return D.items.filter(function (i) { return i.id === id; })[0]; }

  /* ---------- coș / cerere ---------- */
  function cartCount() { return cart.reduce(function (n, l) { return n + l.q; }, 0); }
  function okLine(it, l) { var o = it.options[l.oi]; return !!o && (l.v == null || l.v === o.l); } /* varianta salvată nu mai există sau s-a schimbat → linia e indisponibilă */
  function syncCart() { $('#cartN').textContent = cartCount(); if (cart.length) save('cart', cart); else drop('cart'); } /* cheia se scrie doar cât timp coșul are conținut */
  function addToCart(id, oi, cotton, q, extra) {
    var f = cart.filter(function (l) { return l.id === id && l.oi === oi && l.cotton === cotton && l.extra === extra; })[0];
    if (f) f.q += q; else cart.push({ id: id, oi: oi, v: itemOf(id).options[oi].l, cotton: cotton, q: q, extra: extra || '' });
    syncCart();
  }
  function cartText() {
    var tot = 0, onreq = false, ln = cart.map(function (l) {
      var it = itemOf(l.id); if (!it || !okLine(it, l)) return ''; var u = unit(it, l.oi, l.cotton), t = lineTotal(u, l.q); if (t != null) tot += t; else onreq = true;
      return '• ' + it.title + ' — ' + it.options[l.oi].l + (l.cotton ? ' (pânză de bumbac)' : '') + (l.extra ? ' [' + l.extra + ']' : '') + ' × ' + l.q + (disc(l.q) ? ' (-' + disc(l.q) + '%)' : '') + ' = ' + (t == null ? 'preț la cerere' : t + ' lei');
    }).filter(Boolean);
    return 'Bună ziua,\n\nAș dori o ofertă pentru:\n' + ln.join('\n') + '\n\nTotal estimat: ' + (onreq ? 'preț la cerere' : tot + ' lei') + ' (fără eventuale taxe de livrare).\n';
  }
  /* ---------- trimitere prin e-mail și copiere (fără server) ---------- */
  var MAIL_MAX = 1800; /* lungimea maximă a linkului mailto: codat; unele programe de e-mail taie tăcut la ~2000 */
  function say(el, msg) { if (!el) return; el.textContent = ''; setTimeout(function () { el.textContent = msg; }, 60); } /* regiune aria-live: se golește întâi, ca același mesaj să fie anunțat din nou */
  /* copiere în clipboard: API-ul Clipboard, cu rezervă prin selecția unui textarea ascuns (execCommand); done(true|false) se apelează o singură dată */
  function copyText(t, done) {
    var fb = function () {
      var ok = false, prev = document.activeElement, ta = document.createElement('textarea');
      ta.value = t; ta.setAttribute('readonly', ''); ta.setAttribute('aria-hidden', 'true'); ta.style.cssText = 'position:fixed;top:0;left:0;width:1px;height:1px;opacity:0';
      document.body.appendChild(ta); ta.focus({ preventScroll: true }); ta.select();
      try { ta.setSelectionRange(0, t.length); ok = document.execCommand('copy'); } catch (e) { ok = false; }
      ta.remove(); try { if (prev && prev.focus) prev.focus({ preventScroll: true }); } catch (e) { }
      return ok;
    };
    if (navigator.clipboard && navigator.clipboard.writeText) navigator.clipboard.writeText(t).then(function () { done(true); }, function () { done(fb()); });
    else done(fb());
  }
  /* dacă nici așa nu se poate copia, textul apare într-o casetă numai-citire, deja selectată: rămâne doar Ctrl+C */
  function manualCopy(box, t) { if (!box) return; box.value = t; box.hidden = false; box.focus(); box.select(); }
  function copyReport(t, box, st, done) { /* copiază, anunță rezultatul în regiunea live `st` și, la eșec, arată caseta */
    copyText(t, function (ok) { if (ok) { if (box) box.hidden = true; } else manualCopy(box, t); say(st, ok ? TX('Textul a fost copiat în clipboard.') : TX('Nu s-a putut copia automat. Textul este selectat în caseta de mai jos: apasă Ctrl+C.')); if (done) done(ok); });
  }
  /* cel mai lung început al textului (fără a tăia o pereche surogat) al cărui cod URL încape în `room` caractere */
  function mailFit(body, room) {
    var ok = function (m) { var s = body.slice(0, m), c = s.charCodeAt(m - 1); if (c >= 0xD800 && c <= 0xDBFF) s = s.slice(0, -1); return s; }, lo = 0, hi = body.length;
    while (lo < hi) { var m = (lo + hi + 1) >> 1; if (encodeURIComponent(ok(m)).length <= room) lo = m; else hi = m - 1; }
    return ok(lo);
  }
  /* link mailto: dacă depășește MAIL_MAX, în corp intră doar începutul (tăiat la capăt de rând/cuvânt) + nota */
  function mailUrl(subject, body, note) {
    var head = 'mailto:' + S.email + '?subject=' + encodeURIComponent(subject) + '&body=', full = head + encodeURIComponent(body);
    if (full.length <= MAIL_MAX) return { url: full, cut: false };
    var tail = '\n\n' + (note || ''), s = mailFit(body, MAIL_MAX - head.length - encodeURIComponent(tail).length), nl = s.lastIndexOf('\n'), k = nl > s.length - 160 ? nl : s.lastIndexOf(' '); /* de preferat la capăt de rând (fără „•” rămas singur) */
    if (k > 0 && k > s.length - 160) s = s.slice(0, k);
    return { url: head + encodeURIComponent(s + tail), cut: true };
  }
  /* deschide aplicația de e-mail; pentru texte lungi copiază întâi textul complet și spune asta în mesaj; confirmările merg în regiunea aria-live `st` */
  function mailOut(subject, body, st, box) {
    if (!mailUrl(subject, body, '').cut) { location.href = mailUrl(subject, body, '').url; say(st, TX('Se deschide aplicația ta de e-mail. Dacă nu s-a deschis, apasă „Copiază textul” sau scrie la {0}.', S.email)); return; }
    var fin = false, go = function (ok) {
      if (fin) return; fin = true;
      location.href = mailUrl(subject, body, ok ? TX('[Textul continuă — este prea lung pentru acest link. Textul complet a fost copiat în clipboard: lipește-l aici cu Ctrl+V.]') : TX('[Textul continuă — este prea lung pentru acest link. Textul complet rămâne în pagina artED, în fila din care ai trimis mesajul.]')).url;
      if (!ok) manualCopy(box, body);
      say(st, TX('Textul este prea lung pentru linkul de e-mail: în mesaj intră doar începutul.') + ' ' + (ok ? TX('Textul a fost copiat în clipboard.') : TX('Nu s-a putut copia automat. Textul este selectat în caseta de mai jos: apasă Ctrl+C.')));
    };
    copyText(body, go); setTimeout(function () { go(false); }, 1500);
  }

  /* ---------- meniu ---------- */
  var NAV = [['#/', 'Acasă'], ['#/portofoliu', 'Portofoliu'], ['#/expozitii', 'Expoziții'], ['#/cursuri', 'Cursuri'], ['#/blog', 'Articole'], ['#/social', 'Din social'], ['#/despre', 'Despre mine'], ['#/contact', 'Contact']];
  function renderNav(cur) {
    $('#nav').innerHTML = HT(NAV.map(function (n) { var on = cur === n[0] || (n[0] !== '#/' && cur.indexOf(n[0]) === 0); return '<a href="' + n[0] + '"' + (on ? ' aria-current="page"' : '') + '>' + n[1] + '</a>'; }).join('') + '<button type="button" class="navlang" id="navLang" aria-haspopup="dialog"><span aria-hidden="true">🌐</span> <span class="nl">Limba</span> <b lang="' + I.cur().c + '" data-notr>' + esc(I.cur().n) + '</b></button>');
    $('#nav').classList.remove('open'); $('#btnMenu').setAttribute('aria-expanded', 'false');
  }

  /* ---------- carduri ---------- */
  function itemCard(it) {
    var c = catOf(it.cat), p = minPrice(it);
    return '<div class="card reveal"><button class="pick" data-open="' + it.id + '"><div class="im">' + img(it.img, it.title) + (it.series ? '<span class="badge">' + esc(it.series) + '</span>' : '') + '</div><div class="tx"><h2 class="h3">' + esc(it.title) + '</h2><div class="mut">' + esc(c.short) + (it.size ? ' · ' + esc(it.size) : '') + '</div><div class="pr">' + (p == null ? TX('preț la cerere') : (it.options.length > 1 || (it.canvasChoice && it.cat !== 'limitata') ? 'de la ' : '') + lei(p)) + '</div></div></button></div>';
  }
  function catCard(c) {
    var n = D.items.filter(function (i) { return i.cat === c.id; }).length;
    return '<a class="card reveal" href="' + (c.id === 'cursuri' ? '#/cursuri' : '#/portofoliu/' + c.id) + '"><div class="im">' + img(c.cover, c.short) + '</div><div class="tx"><h2 class="h3">' + esc(c.title) + '</h2><div class="mut">' + esc(n ? TX('{0} lucrări / modele', n) : TX('cursuri și ateliere')) + '</div></div></a>';
  }
  function postCard(p) {
    return '<a class="card reveal" href="#/blog/' + p.id + '"><div class="im">' + img(p.img, p.title) + '</div><div class="tx"><h2 class="h3">' + esc(p.title) + '</h2><div class="mut">' + esc(p.date) + '</div><p>' + esc(p.excerpt) + '</p></div></a>';
  }

  /* ---------- pagini ---------- */
  function pageHome() {
    if (root.dataset.theme === 'atelier') return pageHomeAtelier();
    var A = D.about, n = D.items.length;
    return '<section class="hero"><canvas id="hero" aria-hidden="true"></canvas><div class="wrap"><p class="mut">Artist vizual · director de imagine · formator IA</p><h1><span class="grad">artED</span></h1><p class="lead">' + esc(S.tagline) + '.</p><div class="cta"><a class="btn pri" href="#/portofoliu">Vezi portofoliul</a><a class="btn" href="#/cerere">Cerere de ofertă</a><a class="btn" href="#/cursuri">Cursuri IA</a></div><div class="stats"><div><b>' + n + '</b><span>lucrări și modele</span></div><div><b>' + (D.categories.length - 1) + '</b><span>categorii de produse</span></div><div><b>2</b><span>expoziții personale în 2024</span></div><div><b>2</b><span>premii</span></div></div></div></section>' +
      '<section><div class="wrap two"><div class="reveal"><h2>Eugen Demetercă</h2><p>' + esc(A.lead) + '</p><p class="mut">' + esc(A.studies) + '</p><p><a class="btn" href="#/despre">Află mai multe…</a></p></div><div class="panel reveal">' + img(A.img, A.name) + '<p class="mut">Semnează <b>artED</b>.</p></div></div></section>' +
      '<section><div class="wrap"><h2 class="reveal">Portofoliu</h2><div class="grid">' + D.categories.map(catCard).join('') + '</div></div></section>' +
      '<section><div class="wrap two"><div class="reveal"><h2>Reduceri la cantitate</h2><p>La 5 bucăți din același produs primești <b>5%</b> reducere, iar la 10 bucăți <b>10%</b>.</p><p class="mut">Calculatorul de mai jos folosește aceleași reguli ca <a href="#/cerere">cererea de ofertă</a>.</p></div><div class="panel reveal"><label for="dq">Cantitate</label><input id="dq" type="number" min="1" value="5"><label for="dp">Preț unitar (lei)</label><input id="dp" type="number" min="1" value="50"><p class="sum" id="dout"></p></div></div></section>' +
      '<section><div class="wrap"><h2 class="reveal">Articole utile</h2><div class="grid">' + D.posts.map(postCard).join('') + '</div></div></section>' +
      socialHomeSec() + contactBlock();
  }

  /* ---------- ATELIER: tema implicită, inspirată de edart.ro ---------- */
  var BL = ['M60,120 C40,70 110,30 170,45 C230,10 300,30 340,70 C390,90 395,170 370,210 C400,260 380,340 330,370 C300,420 220,425 170,400 C110,420 50,390 55,330 C20,290 30,230 50,200 C25,170 40,140 60,120 Z',
    'M70,100 C60,50 130,15 185,55 C240,25 320,20 355,85 C400,120 380,180 365,225 C395,280 360,350 320,385 C280,430 210,410 160,415 C100,425 40,380 60,320 C30,300 45,240 40,195 C20,160 50,130 70,100 Z',
    'M55,135 C30,85 95,40 160,35 C225,20 305,45 345,60 C385,100 400,160 375,200 C395,250 390,325 345,360 C310,405 235,430 175,405 C115,410 55,400 50,340 C25,305 25,225 55,205 C30,180 45,155 55,135 Z'];
  function heroImgSrc(src, title) { return src ? src : cover(title); }
  var HOME_REST = null;
  function pageHomeAtelier() {
    var A = D.about, n = D.items.length, name = 'Eugen Demetercă';
    var ci = 0, letters = name.split(' ').map(function (w) { return '<span class="wd">' + w.split('').map(function (c) { return '<span class="lt" style="--i:' + (ci++) + '">' + esc(c) + '</span>'; }).join('') + '</span>'; }).join(' ');
    var dur = '10s', vals = BL[0] + ';' + BL[1] + ';' + BL[2] + ';' + BL[0];
    var blob = '<div class="blob cut"><img src="media/portret.webp" width="800" height="800" alt="Portretul lui ' + name + '" fetchpriority="high" decoding="async"></div>';
    var logo = '<img class="hero-logo" src="media/logo-320.webp" width="150" height="150" alt="artED" decoding="async">';
    var sq = PAL.map(function (c, i) { return '<i class="pxl" style="--c:' + c + ';--d:' + (i * 1.3) + 's;--x:' + [8, 86, 4, 92, 18, 78][i] + '%;--y:' + [14, 8, 72, 66, 92, 90][i] + '%"></i>'; }).join('');
    var hero = '<section class="hero ath"><canvas id="hero" aria-hidden="true"></canvas><div class="wrap ath-grid"><div class="ath-tx"><p class="kick">Pasiune pentru artă</p><h1 data-hb="1" aria-label="' + name + '">' + letters + '</h1><p class="lead">' + esc(A.lead) + '</p><p class="mut sm">' + esc(A.studies) + '</p><div class="cta"><a class="btn pill mag" href="#/despre">Află mai multe…</a><a class="btn pill mag" href="#/portofoliu">Portofoliu</a><a class="btn pill mag" href="#/cerere">Cerere de ofertă</a></div></div><div class="ath-pic">' + blob + sq + '</div></div></section>';
    var names = D.categories.map(function (c) { return c.short; }), mq = names.concat(names).map(function (t) { return '<span>' + esc(t) + '</span><b></b>'; }).join('');
    var marquee = '<div class="marq" aria-hidden="true"><div class="marq-in">' + mq + mq + '</div></div>';
    var rule = '<span class="rule"></span>';
    var social = '<section class="ath-soc"><div class="wrap">' + rule + '<h2 class="reveal">Urmărește-mă în social media:</h2><p class="row reveal"><a class="soc-i" href="' + S.facebook + '" rel="noopener" aria-label="Facebook">f</a><a class="soc-i" href="' + S.instagram + '" rel="noopener" aria-label="Instagram">◎</a><a class="soc-i" href="https://www.youtube.com/@eugend5463" rel="noopener" aria-label="YouTube">▶</a></p></div></section>';
    var cats = D.categories.filter(function (c) { return c.id !== 'cursuri'; });
    var chips = '<div class="chips fchips"><button class="chip" aria-pressed="true" data-f="">Toate</button>' + cats.map(function (c) { return '<button class="chip" aria-pressed="false" data-f="' + c.id + '">' + esc(c.short) + '</button>'; }).join('') + '<a class="chip" href="#/expozitii">Expoziții</a><a class="chip" href="#/cursuri">Cursuri</a></div>';
    var tiles = D.items.map(function (it) { var c = catOf(it.cat); return '<figure class="tile reveal" data-c="' + it.cat + '"><button class="pick" data-open="' + it.id + '">' + img(it.img, it.title) + '<figcaption><b>' + esc(it.title) + '</b><span>' + esc(c.short) + '</span></figcaption></button></figure>'; }).join('');
    var gal = '<section class="ath-gal"><div class="wrap"><h2 class="reveal">Portofoliu</h2>' + chips + '</div><div class="tiles">' + tiles + '</div><p class="row" style="justify-content:center;margin-top:1.4rem"><a class="btn pill" href="#/portofoliu">Toate categoriile</a></p></section>';
    var rest = '<section><div class="wrap two"><div class="reveal"><h2>Reduceri la cantitate</h2><p>La 5 bucăți din același produs primești <b>5%</b> reducere, iar la 10 bucăți <b>10%</b>.</p><p class="mut">Calculatorul folosește aceleași reguli ca <a href="#/cerere">cererea de ofertă</a>.</p></div><div class="panel reveal"><label for="dq">Cantitate</label><input id="dq" type="number" min="1" value="5"><label for="dp">Preț unitar (lei)</label><input id="dp" type="number" min="1" value="50"><p class="sum" id="dout"></p></div></div></section>' +
      '<section><div class="wrap"><h2 class="reveal">Articole utile</h2><div class="grid">' + D.posts.map(postCard).join('') + '</div></div></section>' +
      socialHomeSec() + contactBlock();
    var tm = (D.testimonials && D.testimonials.length) ? '<section><div class="wrap"><h2 class="reveal">Ce spun clienții</h2><div class="grid">' + D.testimonials.map(function (u, k) { return '<div class="card reveal"><div class="im gimg tm" data-full="' + esc(u) + '" role="button" tabindex="0">' + img(u, 'Testimonial ' + (k + 1)) + '</div></div>'; }).join('') + '</div></div></section>' : '';
    HOME_REST = gal + tm + rest;
    return hero + marquee + social;
  }
  function contactBlock() {
    return '<section><div class="wrap two"><div class="reveal"><h2>Contact</h2><p>Scrie-mi pentru o ofertă, un print personalizat al unei lucrări de pe Facebook sau Instagram, sau pentru cursuri.</p><p><a href="mailto:' + S.email + '">' + S.email + '</a><br><a href="' + S.facebook + '" rel="noopener">Facebook</a> · <a href="' + S.instagram + '" rel="noopener">Instagram</a></p></div>' + contactForm() + '</div></section>';
  }
  function contactForm() {
    return '<form class="panel reveal" id="cform"><label for="cn">Nume</label><input id="cn" autocomplete="name" required><label for="ce">E-mail</label><input id="ce" type="email" autocomplete="email" required><label for="cm">Mesaj</label><textarea id="cm" rows="5" required></textarea><p class="row"><button class="btn pri" type="submit">Trimite prin e-mail</button><button class="btn" type="button" id="copyMsg">Copiază textul</button></p><p class="mut" id="cstat" role="status" aria-live="polite"></p><textarea class="fulltxt" id="cfull" rows="8" readonly hidden aria-label="Textul complet, pentru copiere manuală"></textarea><p class="mut">Formularul deschide aplicația ta de e-mail; nu trimitem date către niciun server. Dacă nu se deschide, scrie direct la <a href="mailto:' + S.email + '">' + S.email + '</a> (selectează și copiază adresa).</p></form>';
  }
  function pagePortfolio(cid) {
    var cats = D.categories.filter(function (c) { return c.id !== 'cursuri'; });
    var cur = cid ? catOf(cid) : null, list = D.items.filter(function (i) { return !cid || i.cat === cid; });
    var chips = '<div class="chips"><a class="chip" aria-current="' + !cid + '" href="#/portofoliu">Toate</a>' + cats.map(function (c) { return '<a class="chip" aria-current="' + (cid === c.id) + '" href="#/portofoliu/' + c.id + '">' + esc(c.short) + '</a>'; }).join('') + '<a class="chip" href="#/expozitii">Expoziții</a><a class="chip" href="#/cursuri">Cursuri</a></div>';
    INF = { list: list, render: itemCard, n: Math.min(list.length, 24), step: 18 };
    var gal = '';
    if (cid && D.gallery[cid] && cid !== 'cursuri') gal = '<h2>Galerie foto</h2><div class="grid reveal" style="margin:1rem 0">' + D.gallery[cid].map(function (u, i) { return '<div class="card"><div class="im gimg" data-full="' + esc(u) + '" role="button" tabindex="0">' + img(u, cur.short + ' ' + (i + 1)) + '</div></div>'; }).join('') + '</div>';
    return '<section><div class="wrap"><div class="crumbs"><a href="#/">Acasă</a> › Portofoliu' + (cur ? ' › ' + esc(cur.short) : '') + '</div><h1>' + (cur ? esc(cur.title) : 'Portofoliu') + '</h1>' + (cur ? '<div class="prose mut" style="max-width:48rem">' + (cur.long || [cur.desc]).map(function (t) { return '<p>' + esc(t) + '</p>'; }).join('') + '</div>' : '<p class="mut">Alege o categorie sau răsfoiește toate lucrările.</p>') + chips +
      '<div class="grid" id="infGrid">' + list.slice(0, INF.n).map(itemCard).join('') + '</div>' + infSentinel() + gal + (cur ? '<p class="note">Culorile de pe ecran pot diferi puțin de cele tipărite. Nu există plată online: adaugă lucrările în <a href="#/cerere">cererea de ofertă</a> și trimite-o artistului. Pagina originală: <a href="' + cur.orig + '" rel="noopener">' + cur.orig.replace('https://', '') + '</a>.</p>' : '') + '</div></section>';
  }
  function workshopsHtml() {
    var W = D.workshops; if (!W) return '';
    return '<div class="prose" style="max-width:52rem">' + W.intro.map(function (t) { return '<p>' + esc(t) + '</p>'; }).join('') + '<h2>Ce pot susține</h2>' + W.offers.map(function (o) { return '<h3>' + esc(o[0]) + '</h3><p>' + esc(o[1]) + '</p>'; }).join('') + W.tail.map(function (o) { return '<h2>' + esc(o[0]) + '</h2><p>' + esc(o[1]) + '</p>'; }).join('') + '<h2>Contact</h2><p><a href="mailto:' + esc(S.email) + '">' + esc(S.email) + '</a></p></div><h2 style="margin-top:2.5rem">Evenimente și ateliere susținute</h2>' + W.events.map(function (x) {
      return '<article class="panel reveal" id="' + esc(x.id) + '" style="margin-bottom:1.5rem"><h3 class="h3">' + esc(x.title) + '</h3><p class="mut">' + esc(x.meta) + '</p><p>' + esc(x.text) + '</p><div class="grid">' + x.imgs.map(function (u, i) { return '<div class="card"><div class="im gimg" data-full="' + esc(u) + '" role="button" tabindex="0">' + img(u, x.title + ' ' + (i + 1)) + '</div></div>'; }).join('') + '</div></article>';
    }).join('');
  }
  function pageCourses() {
    var c = catOf('cursuri');
    return '<section><div class="wrap"><div class="crumbs"><a href="#/">Acasă</a> › Cursuri / ateliere</div><h1>Cursuri și ateliere</h1>' + workshopsHtml() + (D.coursesPage ? '<h2 style="margin-top:2.5rem">Despre cursurile de grafică și muzică asistată de IA</h2><div class="prose" style="max-width:52rem">' + D.coursesPage.intro.map(function (t) { return '<p>' + esc(t) + '</p>'; }).join('') + '<h2>De ce te-ar interesa un astfel de curs?</h2><ul>' + D.coursesPage.why.map(function (t) { return '<li>' + esc(t) + '</li>'; }).join('') + '</ul><h2>Ce vei învăța din acest curs?</h2><ul>' + D.coursesPage.learn.map(function (t) { return '<li>' + esc(t) + '</li>'; }).join('') + '</ul></div>' : '') + '<div class="two"><div>' + D.courses.map(function (k) {
      return '<div class="panel reveal" style="margin-bottom:1rem"><h2>' + esc(k.title) + '</h2><p class="mut">' + esc(k.level) + '</p><p>' + esc(k.text) + '</p>' + (k.topics.length ? '<ul>' + k.topics.map(function (t) { return '<li>' + esc(t) + '</li>'; }).join('') + '</ul>' : '') + '</div>';
    }).join('') + '<p class="note">Nu sunt anunțate date sau prețuri pentru sesiuni viitoare. Pentru înscrieri sau o ofertă, scrie la <a href="mailto:' + S.email + '">' + S.email + '</a>, sau prin <a href="#/contact">pagina de contact</a>. Ateliere anterioare: ' + D.pastEvents.join(', ') + '.</p></div><div class="panel">' + img(c.cover, 'Cursuri artED') + '</div></div><h2 style="margin-top:2rem">Din ateliere</h2><div class="grid">' + D.gallery.cursuri.map(function (u, i) { return '<div class="card reveal"><div class="im">' + img(u, 'Atelier ' + (i + 1)) + '</div></div>'; }).join('') + '</div></div></section>';
  }
  function pageExpos() {
    return '<section><div class="wrap"><div class="crumbs"><a href="#/">Acasă</a> › Expoziții</div><h1>Expoziții</h1><p class="mut" style="max-width:52rem">Expoziții personale și de grup la care a participat Eugen Demetercă.</p>' + (D.expos || []).map(function (x) {
      return '<article class="panel reveal" id="' + esc(x.id) + '" style="margin-bottom:1.5rem"><h2>' + esc(x.title) + '</h2><p class="mut">' + esc(x.meta) + '</p><p>' + esc(x.text) + '</p><div class="grid">' + x.imgs.map(function (u) { return '<div class="card"><div class="im gimg" data-full="' + esc(u) + '" role="button" tabindex="0">' + img(u, x.title) + '</div></div>'; }).join('') + '</div></article>';
    }).join('') + '</div></section>';
  }
  var SRC = { facebook: 'Facebook', instagram: 'Instagram', youtube: 'YouTube' }, socialShown = 18;
  function socialHomeSec() {
    var n = socialItems().length;
    return '<section id="socialHome" style="min-height:' + (n ? 'auto' : '28rem') + '">' + (n ? '<div class="wrap"><h2 class="reveal">Din social</h2><div class="grid">' + socialItems().slice(0, 6).map(socialCard).join('') + '</div><p><a class="btn pill" href="#/social">Toate postările (' + n + ')</a></p></div>' : '') + '</section>';
  }
  var EDIT = false;
  function hideSet() { var a = (window.EDART_HIDDEN || []).slice(); try { a = a.concat(JSON.parse(localStorage.getItem('edart.hide') || '[]')); } catch (e) { } var o = {}; a.forEach(function (i) { o[i] = 1; }); return o; }
  var SOCP = null;
  function socialClean(a) {
    var seen = {}, out = [];
    a.forEach(function (x) {
      var t = (x.text || '').trim();
      if (/Vezi mai mult|See more/.test(t) || /https?:\/\/\S*\.\.\./.test(t)) t = '';
      else { var k = x.src + '|' + t.toLowerCase().replace(/\W+/g, '').slice(0, 120); if (t.length > 40) { if (seen[k]) t = ''; else seen[k] = 1; } }
      if (!t && !x.img && !x.full && !x.embed && !x.video) return;
      out.push(t === (x.text || '').trim() ? x : Object.assign({}, x, { text: t }));
    });
    return out;
  }
  function socialItems() { var a = (window.EDART_SOCIAL && window.EDART_SOCIAL.items) || []; if (EDIT) return a; if (!SOCP || SOCP.n !== a.length) SOCP = { n: a.length, l: socialClean(a) }; var h = hideSet(); return SOCP.l.filter(function (x) { return !h[x.id]; }); }
  function socialCard(x) {
    var txt = x.text || '', short = txt.length > 320 ? txt.slice(0, 320).replace(/\s+\S*$/, '') + '…' : txt;
    var media = x.full ? '<div class="im gimg" data-sid="' + esc(x.id) + '" data-full="' + esc(x.full) + '"' + (x.lo ? ' data-lo="1"' : '') + (x.url ? ' data-orig="' + esc(x.url) + '"' : '') + ' role="button" tabindex="0" aria-label="Deschide imaginea">' + img(x.img, (txt.slice(0, 90).replace(/\s+/g, ' ') || SRC[x.src] + ' ' + x.date), null, 1) + '</div>' : x.fb ? '<div class="im fbp" data-fb="' + esc(x.fb) + '" role="button" tabindex="0" aria-label="Încarcă postarea Facebook">' + img(null, 'Facebook · postare cu foto/video') + '<span class="play">⤓</span></div>' : x.embed && x.full ? '<div class="im gimg" data-full="' + esc(x.full) + '" role="button" tabindex="0" aria-label="Deschide imaginea">' + img(x.img, (txt.slice(0, 90).replace(/\s+/g, ' ') || TX('Postare Instagram {0}', x.date)), null, 1) + '</div>' : x.embed ? '<div class="im ig" data-embed="' + esc(x.embed) + '" role="button" tabindex="0" aria-label="Încarcă postarea Instagram">' + img(x.img, TX('Postare Instagram {0}', x.date)) + '<span class="play">⤓</span></div>' : x.video ? '<div class="im yt" data-yt="' + esc(x.video) + '" role="button" tabindex="0" aria-label="Redă videoclipul">' + img(x.img, txt.slice(0, 40) || 'Video', null, 1) + '<span class="play">▶</span></div>' : (x.img ? '<div class="im">' + img(x.img, txt.slice(0, 40) || SRC[x.src], null, 1) + '</div>' : '');
    var hb = ''; if (EDIT) { var hid = !!hideSet()[x.id]; hb = '<button type="button" class="btn hidebtn" data-hide="' + esc(x.id) + '" aria-pressed="' + hid + '">' + (hid ? 'Ascunsă — arată' : 'Ascunde') + '</button>'; }
    return '<article class="card reveal' + (EDIT && hideSet()[x.id] ? ' ishid' : '') + '">' + hb + media + '<div class="tx"><div class="mut"><span class="badge2">' + esc(SRC[x.src] || x.src) + '</span> ' + esc(x.date) + '</div>' + (short ? '<p class="soc"' + xlAttr(short) + ' dir="auto" data-pid="' + esc(x.id) + '" data-notr>' + esc(short) + '</p>' : '') + '<a href="' + esc(x.url) + '" rel="noopener">Deschide originalul →</a> <button type="button" class="lnk" data-sharep="' + esc(x.id) + '">↗ Distribuie</button></div></article>';
  }

  var INF = null, infIO = null;
  function infSentinel() { if (!INF || INF.n >= INF.list.length) return ''; return '<div id="infSent" class="infs" role="status" aria-live="polite"><button type="button" class="btn" id="moreSoc">Mai multe (' + (INF.list.length - INF.n) + ')</button></div>'; }
  function infMore() {
    var g = $('#infGrid'), st = $('#infSent'); if (!INF || !g || !st) return;
    var from = INF.n, to = Math.min(INF.list.length, from + INF.step); INF.n = to;
    g.insertAdjacentHTML('beforeend', HT(INF.list.slice(from, to).map(INF.render).join('')));
    if (INF.social) { socialShown = INF.n; setTimeout(function () { try { xlSocial(); } catch (e) { console.warn('artED: xlSocial() a eșuat la încărcarea postărilor', e); } }, 0); }
    if (to >= INF.list.length) { st.remove(); if (infIO) infIO.disconnect(); } else { var b = st.querySelector('button'); if (b) b.textContent = TX('Mai multe ({0})', INF.list.length - to); }
    reveal();
  }
  function initInf() {
    if (infIO) { infIO.disconnect(); infIO = null; }
    var st = $('#infSent'); if (!st) return;
    var b = st.querySelector('button'); if (b) b.onclick = infMore;
    if (!('IntersectionObserver' in window)) return;
    var busy = false;
    infIO = new IntersectionObserver(function (en) { if (en[0].isIntersecting && !busy) { busy = true; requestAnimationFrame(function () { infMore(); busy = false; var s2 = $('#infSent'); if (s2) { infIO.unobserve(st); st = s2; infIO.observe(st); } }); } }, { rootMargin: '1400px 0px' });
    infIO.observe(st);
  }
  function firstEager() { var im = document.querySelector('main .grid img[loading=lazy]'); if (im) { im.loading = 'eager'; im.fetchPriority = 'high'; } }
  function pageSocial(f) {
    var all = socialItems(), list = all.filter(function (x) { return !f || x.src === f; });
    var chips = '<div class="chips"><a class="chip" aria-current="' + !f + '" href="#/social">Toate</a>' + Object.keys(SRC).map(function (k) { return '<a class="chip" aria-current="' + (f === k) + '" href="#/social/' + k + '">' + SRC[k] + '</a>'; }).join('') + '</div>';
    INF = { social: 1, list: list, render: socialCard, n: Math.min(socialShown, list.length), step: 18 };
    var body = list.length ? '<div class="grid" id="infGrid">' + list.slice(0, INF.n).map(socialCard).join('') + '</div>' + infSentinel() : '<p class="note">Încă nu au fost importate postări. Urmărește artistul pe <a href="' + S.facebook + '" rel="noopener">Facebook</a> și <a href="' + S.instagram + '" rel="noopener">Instagram</a>.</p>';
    var bar = EDIT ? '<div class="editbar" role="region" aria-label="Mod editare"><b>Mod editare</b> · <span id="hidN">' + Object.keys(hideSet()).length + '</span> postări ascunse <button type="button" class="btn" id="hidCopy">Copiază lista de ascunse</button> <a class="btn" href="#/social">Ieși din editare</a></div>' : '';
    return '<section><div class="wrap">' + bar + '<div class="crumbs"><a href="#/">Acasă</a> › Din social</div><h1>Din social</h1><p class="mut">Postări de pe Facebook, Instagram și YouTube.</p>' + chips + body + '</div></section>';
  }
  function pageBlog() { return '<section><div class="wrap"><div class="crumbs"><a href="#/">Acasă</a> › Articole</div><h1>Articole utile</h1><div class="grid">' + D.posts.map(postCard).join('') + '</div></div></section>'; }
  function pagePost(id) {
    var p = D.posts.filter(function (x) { return x.id === id; })[0]; if (!p) return page404();
    var roA = artNote() ? ' lang="ro" dir="ltr"' : '';
    return '<section><div class="wrap prose"><div class="crumbs"><a href="#/">Acasă</a> › <a href="#/blog">Articole</a></div><h1' + roA + '>' + esc(p.title) + '</h1><p class="mut">' + esc(p.date) + ' · Eugen Demetercă</p>' + artNote() + artMt(p.id) + '<p class="row"><button class="btn" data-read="1">🔊 Ascultă</button><a class="btn" href="' + p.orig + '" rel="noopener">Articolul complet pe edart.ro</a></p><div class="post-hero">' + img(p.img, p.title) + '</div><div id="readable"' + roA + '>' + (p.full ? p.full.map(function (b) { return b.h ? '<h2>' + esc(b.t) + '</h2>' : b.li ? '<p class="li">• ' + esc(b.t) + '</p>' : '<p>' + esc(b.t) + '</p>'; }) : p.body.map(function (t) { return '<p>' + esc(t) + '</p>'; })).join('') + '</div><p class="note">' + (p.full ? 'Text integral importat de pe edart.ro, © Eugen Demetercă.' : 'Rezumat pe scurt al articolului; textul integral, cu toate ilustrațiile, este pe site-ul original.') + '</p></div>' + (p.imgs ? '<h2>Ilustrațiile articolului (' + p.imgs.length + ')</h2><div class="pgal">' + p.imgs.map(function (u, k) { return '<figure class="gimg" data-full="' + esc(u) + '" role="button" tabindex="0">' + img(u, p.title + ' · ' + (k + 1)) + '</figure>'; }).join('') + '</div>' : '') + '</section>';
  }
  function pageAbout() {
    var A = D.about;
    return '<section><div class="wrap prose"><div class="crumbs"><a href="#/">Acasă</a> › Despre mine</div><h1>' + esc(A.name) + '</h1><p class="row"><button class="btn" data-read="1">🔊 Ascultă</button></p><div class="two"><div id="readable">' + (A.full || [A.lead, A.studies]).map(function (t) { return '<p>' + esc(t) + '</p>'; }).join('') + '<h2>Expoziții și evenimente</h2><ul class="tl">' + A.timeline.map(function (t) { return '<li><b>' + esc(t[0]) + '</b><br>' + esc(t[1]) + '</li>'; }).join('') + '</ul><h2>Premii</h2><ul>' + A.awards.map(function (a) { return '<li>' + esc(a) + '</li>'; }).join('') + '</ul></div><div class="panel">' + img(A.img, A.name) + '</div></div><h2>În presă</h2>' + (A.pressLinks ? '<p>' + A.pressLinks.map(function (l) { return '<a href="' + esc(l[1]) + '" rel="noopener">' + esc(l[0]) + '</a>'; }).join(' · ') + '</p>' : '') + '<div class="grid">' + A.press.map(function (p) { return '<div class="card"><div class="im">' + img(p.i, p.t) + '</div><div class="tx"><h3>' + esc(p.t) + '</h3></div></div>'; }).join('') + '</div><p class="note">Au mai apărut trei clipuri pe YouTube și un clip pe Facebook; vezi <a href="https://edart.ro/despre-mine/" rel="noopener">pagina originală</a>.</p></div></section>';
  }
  function pageContact() { return '<section><div class="wrap"><div class="crumbs"><a href="#/">Acasă</a> › Contact</div><h1>Contact</h1></div></section>' + contactBlock(); }
  function pageLegal() {
    return '<section><div class="wrap prose"><div class="crumbs"><a href="#/">Acasă</a> › Confidențialitate</div><h1>Confidențialitate, cookie-uri, termeni</h1>' + legNote() + D.legalHtml(recMode()) + '</div></section>'; /* conținutul și datele de identificare (S.seller) sunt în js/data.js, comune cu prerandarea */
  }
  /* ---------- Calitate și securitate (ca pe fan.fediverse.ro) ---------- */
  var QL = window.EDART_QUALITY || null;
  function pageQuality() {
    var sc = QL ? '<section aria-labelledby="qh1"><h2 id="qh1">Scoruri Lighthouse</h2><div class="qscores">' + [['perf', 'Performanță'], ['a11y', 'Accesibilitate'], ['bp', 'Bune practici'], ['seo', 'SEO']].map(function (k) { var v = QL.scores[k[0]], c = v >= 90 ? '#16a34a' : v >= 50 ? '#d97706' : '#dc2626'; return '<div class="qs" role="img" aria-label="' + k[1] + ': ' + v + '/100"><svg viewBox="0 0 36 36" aria-hidden="true"><circle cx="18" cy="18" r="15.9" fill="none" stroke="#8883" stroke-width="3"/><circle cx="18" cy="18" r="15.9" fill="none" stroke="' + c + '" stroke-width="3" stroke-linecap="round" stroke-dasharray="' + v + ' 100" transform="rotate(-90 18 18)"/></svg><b>' + v + '</b><span>' + k[1] + '</span></div>'; }).join('') + '</div><p class="mut">Măsurat la ' + esc(QL.date) + ' · ' + esc(QL.tool) + ' · ' + esc(QL.note) + '</p></section>' : '';
    return '<section><div class="wrap prose qpage"><div class="crumbs"><a href="#/">Acasă</a> › Calitate și securitate</div><h1>Calitate și securitate</h1>' + legNote() + '<p>Indicatorii de performanță și de securitate ai acestui site: măsurători făcute la construire și verificări făcute chiar acum, în browserul tău.</p>' + sc +
      '<section aria-labelledby="qh2"><h2 id="qh2">Performanță în direct (această vizită)</h2><ul class="qlist" id="qperf"><li>Se măsoară…</li></ul></section>' +
      '<section aria-labelledby="qh3"><h2 id="qh3">Securitate verificată acum, în browserul tău</h2><ul class="qlist" id="qsec"><li>Se verifică…</li></ul></section>' +
      '<section aria-labelledby="qh4"><h2 id="qh4">Măsuri aplicate</h2><ul><li>Politică de securitate a conținutului (CSP): scripturi doar de pe acest domeniu, fără script inline</li><li>Fără cookie-uri, fără urmărire, fără analiză, fără scripturi sau fonturi de la terți</li><li>Stocare locală: doar alegerile tale (limba, aspectul, cererea de ofertă), în browserul tău; nu sunt trimise nicăieri (detalii la <a href="#/legal">Confidențialitate, cookie-uri, termeni</a>)</li><li>Referrer: strict-origin-when-cross-origin; legăturile externe au rel=noopener</li><li>base-uri și form-action limitate la acest domeniu; iframe-uri doar către Facebook, Instagram și YouTube (nocookie), încărcate la cerere</li><li>Imagini în format WebP, miniaturi pentru liste, încărcare leneșă; textele sociale și articolele se încarcă după prima afișare</li><li>Accesibilitate: linkul „Sari la conținut”, navigare de la tastatură, temă cu contrast ridicat, dimensiune text reglabilă, citire cu voce; animațiile pot fi oprite, iar site-ul respectă setarea sistemului de reducere a mișcării</li><li>Fără biblioteci sau cadre la rulare; la fiecare publicare, site-ul se construiește automat (se generează paginile statice, iar JavaScript-ul și CSS-ul se micșorează)</li><li>Raportare vulnerabilități: <a href="https://github.com/chiuta/EDart/security" rel="noopener">GitHub</a> · <a href="https://edart.fediverse.ro/.well-known/security.txt">security.txt</a></li></ul><p class="mut">Conținut: ' + D.items.length + ' lucrări, ' + D.posts.length + ' articole, ' + socialItems().length + ' postări din rețele sociale.</p></section></div></section>';
  }
  function runQuality() {
    var perf = $('#qperf'), sec = $('#qsec'); if (!perf || !sec) return;
    var li = function (ok, label, val) { return '<li class="' + (ok === true ? 'ok' : ok === false ? 'no' : 'in') + '"><span>' + esc(label) + '</span><b>' + (ok === true ? '✓ ' : ok === false ? '✗ ' : 'ℹ ') + esc(val) + '</b></li>'; };
    var nav = performance.getEntriesByType('navigation')[0] || {}, res = performance.getEntriesByType('resource');
    var fcp = (performance.getEntriesByName('first-contentful-paint')[0] || {}).startTime, lcp = 0, cls = 0, rows = [];
    try { new PerformanceObserver(function (l) { l.getEntries().forEach(function (e) { lcp = e.startTime; }); }).observe({ type: 'largest-contentful-paint', buffered: true }); new PerformanceObserver(function (l) { l.getEntries().forEach(function (e) { if (!e.hadRecentInput) cls += e.value; }); }).observe({ type: 'layout-shift', buffered: true }); } catch (e) { }
    setTimeout(function () {
      var sz = res.reduce(function (a, r) { return a + (r.transferSize || 0); }, 0) + (nav.transferSize || 0), s1 = function (ms) { return ms >= 1000 ? (ms / 1000).toFixed(2) + ' s' : Math.round(ms) + ' ms'; };
      rows.push(li(nav.responseStart < 800, 'Timp până la primul octet', nav.responseStart != null ? s1(nav.responseStart) : '—'));
      rows.push(li(fcp ? fcp < 1800 : null, 'Prima afișare (FCP)', fcp ? s1(fcp) : '—'));
      rows.push(li(lcp ? lcp < 2500 : null, 'Cel mai mare element (LCP)', lcp ? s1(lcp) : '—'));
      rows.push(li(cls < 0.1, 'Salturi de aspect (CLS)', cls.toFixed(3)));
      rows.push(li(nav.loadEventEnd ? nav.loadEventEnd < 3000 : null, 'Încărcare completă', nav.loadEventEnd ? s1(nav.loadEventEnd) : '—'));
      rows.push(li(null, 'Date transferate', sz ? (sz / 1024).toFixed(0) + ' KiB (fără cache; 0 înseamnă din memoria browserului)' : 'din cache sau fără măsurare'));
      rows.push(li(null, 'Cereri de rețea', String(res.length + 1)));
      perf.innerHTML = HT(rows.join(''));
      var hosts = {}; res.forEach(function (r) { try { var h = new URL(r.name).host; if (h && h !== location.host) hosts[h] = 1; } catch (e) { } });
      var hl = Object.keys(hosts), ck = document.cookie ? document.cookie.split(';').length : 0, ls = 0; try { ls = localStorage.length; } catch (e) { }
      var csp = !!document.querySelector('meta[http-equiv="Content-Security-Policy"]'), ext = $$('script[src],link[rel=stylesheet]').filter(function (n) { var u = n.src || n.href; try { return new URL(u).host !== location.host; } catch (e) { return false; } });
      sec.innerHTML = HT([
        li(location.protocol === 'https:' || location.hostname === 'localhost', 'Conexiune criptată (HTTPS)', location.protocol === 'https:' ? 'HTTPS' : location.protocol),
        li(csp, 'Politică de securitate a conținutului (CSP)', csp ? 'activă (scripturi doar de pe acest domeniu)' : 'neactivă în această variantă'),
        li(ck === 0, 'Cookie-uri', ck === 0 ? 'niciunul' : TX('{0} găsite', ck)),
        li(ext.length === 0, 'Scripturi și stiluri de la terți', ext.length === 0 ? 'niciunul (tot codul vine de pe acest domeniu)' : TX('{0} externe', ext.length)),
        li(null, 'Gazde externe contactate', hl.length ? hl.join(', ') + ' ' + TX('(imagini/inserări, la cerere)') : 'niciuna'),
        li(null, 'Date salvate local', ls ? TX('doar în browserul tău (limba, aspectul, cererea de ofertă); elemente salvate: {0}', ls) : 'nimic'),
        li(true, 'Urmărire și analiză', 'fără analiză, fără pixeli de urmărire, fără fingerprinting')
      ].join(''));
    }, 800);
  }
  function page404() { return '<section><div class="wrap"><h1>Pagină negăsită</h1><p>Adresa nu există sau a fost mutată.</p><p><a class="btn" href="#/">Înapoi acasă</a> <a class="btn" href="#/portofoliu">Portofoliu</a></p></div></section>'; }
  function pageCart() {
    var h = '<section><div class="wrap"><div class="crumbs"><a href="#/">Acasă</a> › Cerere de ofertă</div><h1>Cerere de ofertă</h1>';
    if (!cart.length) return h + '<p>Cererea este goală. <a href="#/portofoliu">Alege lucrări din portofoliu</a>.</p></div></section>';
    var tot = 0, onreq = false;
    h += '<table><thead><tr><th>Lucrare</th><th>Variantă</th><th>Cant.</th><th>Total</th><th><span class="vh">Acțiuni</span></th></tr></thead><tbody>' + cart.map(function (l, i) {
      var it = itemOf(l.id); if (!it) return ''; if (!okLine(it, l)) return '<tr><td>' + esc(it.title) + '</td><td colspan="3">' + esc(l.v) + ' — indisponibilă</td><td><button class="chip" data-del="' + i + '" aria-label="Șterge">✕</button></td></tr>'; var t = lineTotal(unit(it, l.oi, l.cotton), l.q); if (t != null) tot += t; else onreq = true;
      return '<tr><td>' + esc(it.title) + '</td><td>' + esc(it.options[l.oi].l) + (l.cotton ? ' · bumbac' : '') + (l.extra ? '<br><small>' + esc(l.extra) + '</small>' : '') + '</td><td><input type="number" min="1" value="' + l.q + '" data-q="' + i + '" style="width:5rem" aria-label="Cantitate"></td><td>' + (t == null ? TX('preț la cerere') : lei(t)) + (disc(l.q) ? ' <small>(-' + disc(l.q) + '%)</small>' : '') + '</td><td><button class="chip" data-del="' + i + '" aria-label="Șterge">✕</button></td></tr>';
    }).join('') + '</tbody></table><p class="sum">' + (onreq ? TX('Total estimat: {0}', TX('preț la cerere')) : 'Total estimat: ' + lei(tot)) + '</p><p class="mut">Estimare orientativă; livrarea și eventualele personalizări se stabilesc cu artistul. Reduceri: 5 buc. = 5%, 10 buc. = 10%.</p><p class="mut">Mesajul către artist este scris în română; îl poți modifica înainte de a-l trimite.</p><div class="cta"><button type="button" class="btn pri" id="mailCart">Trimite prin e-mail</button><button type="button" class="btn" id="copyCart">Copiază textul</button><button type="button" class="btn" id="clearCart">Golește</button></div><p class="mut" id="cartStat" role="status" aria-live="polite"></p><textarea class="fulltxt" id="cartFull" rows="10" readonly hidden aria-label="Textul complet, pentru copiere manuală"></textarea></div></section>';
    return h;
  }

  /* ---------- lightbox ---------- */
  var lightList = [], lightIdx = 0;
  function openLight(id) {
    lightList = $$('[data-open]').map(function (b) { return b.dataset.open; });
    lightIdx = Math.max(0, lightList.indexOf(id)); showLight();
    var d = $('#dlgLight'); if (!d.open) d.showModal();
  }
  function showLight() {
    var it = itemOf(lightList[lightIdx]), c = catOf(it.cat);
    var opts = it.options.map(function (o, i) { return '<option value="' + i + '">' + esc(o.l) + (o.p != null ? ' — ' + o.p + ' lei' : '') + '</option>'; }).join('');
    $('#lightBody').innerHTML = HT('<div class="lgrid"><div class="lim">' + img(it.img, it.title) + '</div><div class="lt"><div class="dform"><b>' + esc(c.short) + '</b><button class="ico" data-close="1" aria-label="Închide">✕</button></div><h2>' + esc(it.title) + '</h2>' + (it.note ? '<p class="mut">' + esc(it.note) + '</p>' : '') + (it.extras ? '<p class="mut">' + esc(it.extras) + '</p>' : '') +
      '<label for="lo">Variantă</label><select id="lo">' + opts + '</select>' + (it.canvasChoice ? '<label><input type="checkbox" id="lc" style="width:auto"> Pânză de bumbac (+30%)</label>' : '') + '<label for="lq">Cantitate</label><input id="lq" type="number" min="1" value="1"><label for="lx">Text / nume personalizat (opțional, +5 lei unde se aplică)</label><input id="lx" maxlength="60"><p class="sum" id="lp"></p><div class="row"><button class="btn pri" id="lad">🛒 Îl vreau — adaugă la cerere</button><a class="btn" href="#/cerere" data-close="1">Vezi cererea</a></div></div></div><div class="lnav"><button class="btn" data-lp="-1">← Anterioară</button><span class="mut">' + (lightIdx + 1) + ' / ' + lightList.length + '</span><button class="btn" data-lp="1">Următoarea →</button></div>');
    var upd = function () { var oi = +$('#lo').value, co = $('#lc') && $('#lc').checked, q = Math.max(1, +$('#lq').value || 1), u = unit(it, oi, co), t = lineTotal(u, q); $('#lp').textContent = TX(t == null ? 'Preț: vezi tabelul din categorie / la cerere' : lei(t) + (disc(q) ? ' (reducere ' + disc(q) + '%)' : '')); };
    $$('#lo,#lc,#lq').forEach(function (e) { e.addEventListener('input', upd); }); upd();
    $('#lad').onclick = function () { addToCart(it.id, +$('#lo').value, !!($('#lc') && $('#lc').checked), Math.max(1, +$('#lq').value || 1), $('#lx').value.trim()); $('#lad').textContent = TX('✓ Adăugat'); };
  }


  /* ---------- încărcare leneșă: textele sociale (2 MB) și articolele nu blochează prima afișare ---------- */
  function lazyJs(src, flag, then) {
    if (window[flag]) return; window[flag] = 1;
    var sc = document.createElement('script'); sc.src = src; sc.async = true; sc.onload = then; document.head.appendChild(sc);
  }
  var SOCX = { c: '', d: null, st: '', w: [], m: null }; /* starea dicționarului de postări (declarată devreme: loadSocial() rulează la încărcarea scriptului, pe #/social) */
  function loadArticles() { if ((window.EDART.posts || []).some(function (p) { return p.full; })) return; lazyJs('js/articles.js', '_artReq', function () { if (/^#\/blog/.test(location.hash)) route(true); }); }
  function loadSocial() {
    socPrep(null);
    lazyJs('js/social.js', '_socReq', function () {
      socPrep(function () {
        var h = location.hash || '#/';
        if (/^#\/?$/.test(h)) { var e = $('#socialHome'); if (e) { var t = document.createElement('div'); t.innerHTML = HT(socialHomeSec()); e.replaceWith(t.firstChild); reveal(); setTimeout(function () { try { xlSocial(); } catch (x) { } }, 0); } }
        else if (/^#\/social/.test(h)) route(true);
      }, 700);
    });
  }
  function watchSocial() { if (window.EDART_SOCIAL || window._socReq) return; var e = $('#socialHome'); if (!e) return; if (!('IntersectionObserver' in window)) { loadSocial(); return; } var io = new IntersectionObserver(function (en) { if (en[0].isIntersecting) { io.disconnect(); loadSocial(); } }, { rootMargin: '900px' }); io.observe(e); }
  if (/^#\/social/.test(location.hash) && !window.EDART_SOCIAL) loadSocial();
  if (!(window.EDART.posts || []).some(function (p) { return p.full; })) { if (/^#\/blog\//.test(location.hash)) loadArticles(); else window.addEventListener('load', function () { setTimeout(loadArticles, 600); }); }
  window.addEventListener('hashchange', function () { if (/^#\/blog\//.test(location.hash)) loadArticles(); if (/^#\/social/.test(location.hash) && !window.EDART_SOCIAL) loadSocial(); });

  /* ---------- căutare ---------- */
  function doSearch(q) {
    q = q.trim().toLowerCase(); var out = $('#qres'); if (q.length < 2) { out.innerHTML = '<p class="mut">' + esc(TX('Scrie cel puțin două litere.')) + '</p>'; return; }
    var norm = function (s) { return String(s).toLowerCase().normalize('NFD').replace(/[\u0300-\u036f]/g, ''); }, nq = norm(q), r = [];
    D.items.forEach(function (i) { if (norm(i.title + ' ' + TX(i.title) + ' ' + catOf(i.cat).title + ' ' + TX(catOf(i.cat).title)).indexOf(nq) > -1) r.push(['#/portofoliu/' + i.cat, TX(i.title), TX(catOf(i.cat).short)]); });
    D.posts.forEach(function (p) { if (norm(p.title + ' ' + TX(p.title) + ' ' + p.body.join(' ') + ' ' + p.body.map(function (b) { return TX(b); }).join(' ')).indexOf(nq) > -1) r.push(['#/blog/' + p.id, TX(p.title), TX('Articol')]); });
    var sd = socDict(); /* dacă dicționarul de postări e încărcat, se caută și în textul tradus, iar fragmentul arătat e cel tradus */
    socialItems().forEach(function (x) { var t = x.text || '', tt = sd ? socFull(x, sd) : null; if (norm(t + ' ' + (tt || '')).indexOf(nq) > -1) r.push(['#/social/' + x.src, (tt || t).slice(0, 70), SRC[x.src]]); });
    D.categories.forEach(function (c) { if (norm(c.title + ' ' + TX(c.title) + ' ' + c.desc + ' ' + TX(c.desc)).indexOf(nq) > -1) r.push([c.id === 'cursuri' ? '#/cursuri' : '#/portofoliu/' + c.id, TX(c.title), TX('Categorie')]); });
    out.innerHTML = r.length ? r.slice(0, 40).map(function (x) { return '<a href="' + x[0] + '">' + esc(x[1]) + ' <small>· ' + esc(x[2]) + '</small></a>'; }).join('') : '<p class="mut">' + esc(TX('Niciun rezultat.')) + '</p>';
  }

  /* ---------- cititor audio ---------- */
  /* detectare automată a limbii + alegerea vocii potrivite */
  var LG = {
    ro: 'și de la în cu pe pentru este sunt care să nu un o mai dar sau ce din prin sa lui ale fost foarte acest această aceasta ca se la au fi cum și',
    en: 'the and of to in is that for it with as was on are be this by at from or an have not but they you which their has were will can your more about',
    fr: 'le la les des du de et est un une que qui dans pour pas sur au avec ce il elle nous vous sont plus par mais ou où été cette ses leur comme aux',
    de: 'der die das und ist nicht ein eine zu den mit von auf für im dem sich des auch es dass als wie aber oder wir sie ich bei nach über wird sind',
    es: 'el la los las de que y en un una es por con para no se su al lo como más pero sus le ya o este sí porque esta entre cuando muy sin sobre',
    it: 'il lo la i gli le di che e un una è per con non si da in del della dei delle più come ma anche sono nel alla questo quello suo loro tra',
    pt: 'o a os as de que e do da em um uma para com não se na no por mais como mas foi ao ele ela seu sua ou ser quando muito já também nos pelo',
    hu: 'a az és hogy nem egy is van volt meg de ez azt mint csak már vagy még el ki be fel le át rá igen sem ha',
    nl: 'de het een en van ik te dat die in is niet zijn op aan met ook als maar voor er om dan nog wel naar door over',
    tr: 've bir bu için ile da de çok daha gibi ne kadar ama en olarak olan veya var her sonra sadece kendi ben sen biz',
    cs: 'a je se na že to s v do jako ale pro který tak jsou byl by si ve nebo když jen už také aby tím od po při',
    sk: 'a je sa na že to s v do ako ale pre ktorý tak sú bol by si vo alebo keď len už tiež aby tým od po pri',
    pl: 'i w nie na to się że z do jest jak ale dla co po tak przez od czy tylko są był które być może też już',
    hr: 'i u je na da se za su od s kao ali koji što bi biti sve nije ili samo već više će bio',
    sq: 'dhe të e në që për me nga është një janë nuk si do ka më por ose këtë kjo ky',
    eo: 'la kaj de en estas por kun ne al sur ke ĉi tio mi vi li ŝi ni ili ĉar sed aŭ pli tre',
    la: 'et in est non ad cum ut quod qui quae sed ab de ex per sunt esse hoc ita'
  }, LGW = null;
  function detectLang(t, dflt) {
    t = String(t || ''); var n = t.length;
    var sc = function (re) { var m = t.match(re); return m ? m.length : 0; };
    var cy = sc(/[\u0400-\u04FF]/g), gr = sc(/[\u0370-\u03FF]/g), ar = sc(/[\u0600-\u06FF]/g), he = sc(/[\u0590-\u05FF]/g), ka = sc(/[\u3040-\u30FF]/g), han = sc(/[\u4E00-\u9FFF]/g), ko = sc(/[\uAC00-\uD7AF]/g);
    var hy = sc(/[\u0530-\u058F]/g), lat = sc(/[A-Za-zÀ-ž]/g), top = Math.max(cy, gr, ar, he, ka, han, ko, hy), PR = I.cur().sp;
    if (hy && hy === top && top > lat && top > 3) return 'hy-AM';
    if (top > lat && top > 3) { if (top === ka || (ka && han)) return 'ja-JP'; if (top === han) return 'zh-CN'; if (top === ko) return 'ko-KR'; if (top === gr) return 'el-GR'; if (top === ar) return 'ar-SA'; if (top === he) return 'he-IL'; if (/^(ru|uk|bg|sr|mk)-/.test(PR)) return PR; return /[іїєґ]/i.test(t) ? 'uk-UA' : 'ru-RU'; }
    if (!LGW) { LGW = {}; Object.keys(LG).forEach(function (k) { var o = {}; LG[k].split(' ').forEach(function (w) { o[w] = 1; }); LGW[k] = o; }); }
    var words = t.toLowerCase().match(/[a-zà-ž]+/g) || [], score = {};
    Object.keys(LG).forEach(function (k) { score[k] = 0; });
    words.forEach(function (w) { Object.keys(LGW).forEach(function (k) { if (LGW[k][w]) score[k]++; }); });
    var bonus = function (k, re, m) { score[k] += sc(re) * m; };
    bonus('ro', /[ăășțţşâî]/gi, 3); bonus('de', /[äöüß]/gi, 2); bonus('es', /[ñ¿¡]/gi, 3); bonus('pt', /[ãõ]/gi, 3); bonus('fr', /[èêëùûœçà]/gi, 1); bonus('hu', /[őű]/gi, 4); bonus('it', /[ìò]/gi, 1); bonus('tr', /[ğışİ]/gi, 3); bonus('pl', /[ąęłńśźż]/gi, 3); bonus('cs', /[ěřůťďň]/gi, 3); bonus('sk', /[ľĺŕôä]/gi, 3); bonus('sq', /[ëç]/gi, 1); bonus('eo', /[ĉĝĥĵŝŭ]/gi, 4);
    var priorKey = { 'tr-TR': 'tr', 'cs-CZ': 'cs', 'sk-SK': 'sk', 'pl-PL': 'pl', 'hr-HR': 'hr', 'sq-AL': 'sq', 'it-IT': I.cur().c === 'eo' ? 'eo' : I.cur().c === 'la' ? 'la' : null }[PR]; if (priorKey && score[priorKey] != null) score[priorKey] += 1;
    var best = null, bv = 0; Object.keys(score).forEach(function (k) { if (score[k] > bv) { bv = score[k]; best = k; } });
    if (!best || bv < 2) return dflt || PR || 'ro-RO';
    return { ro: 'ro-RO', en: 'en-GB', fr: 'fr-FR', de: 'de-DE', es: 'es-ES', it: 'it-IT', pt: 'pt-PT', hu: 'hu-HU', nl: 'nl-NL', tr: 'tr-TR', cs: 'cs-CZ', sk: 'sk-SK', pl: 'pl-PL', hr: 'hr-HR', sq: 'sq-AL', eo: 'it-IT', la: 'it-IT' }[best];
  }
  var VOICES = [];
  function loadVoices() { try { VOICES = speechSynthesis.getVoices() || []; } catch (e) { VOICES = []; } }
  if (window.speechSynthesis) { loadVoices(); try { speechSynthesis.addEventListener('voiceschanged', loadVoices); } catch (e) { } }
  function pickVoice(lang) {
    if (!VOICES.length) loadVoices();
    var base = lang.slice(0, 2).toLowerCase(), best = null, bs = -1;
    VOICES.forEach(function (v) { var vl = (v.lang || '').replace('_', '-'); if (vl.slice(0, 2).toLowerCase() !== base) return; var sc = 1 + (vl.toLowerCase() === lang.toLowerCase() ? 3 : 0) + (v.localService ? 1 : 0) + (/natural|neural|google|online/i.test(v.name) ? 1 : 0); if (sc > bs) { bs = sc; best = v; } });
    return best;
  }
  /* citește un text pe bucăți, cu limba detectată pentru fiecare bucată */
  function speakAuto(text, rate, onend) {
    var s = window.speechSynthesis; if (!s) return;
    s.cancel();
    var parts = String(text).replace(/\s+/g, ' ').match(/[^.!?…]+[.!?…]*\s*/g) || [String(text)], chunks = [], cur = '';
    parts.forEach(function (p) { if ((cur + p).length > 220 && cur) { chunks.push(cur); cur = p; } else cur += p; });
    if (cur.trim()) chunks.push(cur);
    var whole = detectLang(text), prev = whole, i = 0;
    SPEAK_TOK++; var tok = SPEAK_TOK;
    (function next() {
      if (tok !== SPEAK_TOK) return;
      if (i >= chunks.length) { if (onend) onend(); return; }
      var c = chunks[i++], lg = c.length < 40 ? prev : detectLang(c, whole); prev = lg;
      var u = new SpeechSynthesisUtterance(c), v = pickVoice(lg); u.lang = lg; if (v) u.voice = v; if (rate) u.rate = rate;
      u.onend = next; u.onerror = function (e) { if (e && (e.error === 'canceled' || e.error === 'interrupted')) return; next(); };
      s.speak(u);
    })();
  }
  var SPEAK_TOK = 0;
  function stopSpeak() { SPEAK_TOK++; if (window.speechSynthesis) speechSynthesis.cancel(); }
  function readAloud(btn) {
    var s = window.speechSynthesis; if (!s) { btn.textContent = TX('Indisponibil'); return; }
    if (s.speaking) { stopSpeak(); btn.textContent = TX('🔊 Ascultă'); return; }
    btn.textContent = TX('⏹ Oprește');
    speakAuto($('#readable').innerText, 0, function () { btn.textContent = TX('🔊 Ascultă'); });
  }

  /* ---------- hero animat ---------- */
  /* paleta siglei (portocaliu, chihlimbar, roșu, violet, roz), în variantă pastel; fără negru și fără nuanțe care nu apar în siglă */
  var PAL = ['#ff9b3d', '#ffc247', '#ee6f72', '#c978c9', '#f29be9', '#ffb06b'];
  var HERO = null; /* animația hero pornită acum: { cv, key, stop } */
  function reduceMo() { try { return matchMedia('(prefers-reduced-motion:reduce)').matches; } catch (e) { return false; } }
  /* Mișcarea din hero rulează doar dacă vizitatorul a ales-o (butonul Pauză/Redare sau „Animații”) sau, implicit, dacă „Animații” e bifat și sistemul nu cere „mișcare redusă”.
     Altfel (mișcare redusă, animații oprite sau pauză) se pictează UN SINGUR cadru static, fără buclă; mouse-ul îl mai influențează doar dacă sistemul nu cere „mișcare redusă”. */
  function heroOn() { return prefs.hero != null ? !!prefs.hero : (!!prefs.motion && !reduceMo()); }
  /* mozaic de pătrate pastel în culorile siglei; animat = buclă rAF care se oprește cât timp fila e ascunsă sau hero-ul e în afara ecranului */
  function startMosaic(cv, live) {
    var cx; try { cx = cv.getContext('2d'); } catch (e) { } if (!cx) return null;
    var lite = !!(window.matchMedia && matchMedia('(max-width:1100px), (pointer:coarse)').matches), w, h, cols, rows, S = lite ? 78 : 54, fr = 0, t = live ? 0 : 2.4, mx = -999, my = -999, C = PAL, raf = 0, pend = 0, seen = true, io = null, ptr = live || !reduceMo();
    function draw() {
      cx.clearRect(0, 0, w, h);
      for (var y = 0; y < rows; y++) for (var x = 0; x < cols; x++) {
        var n = Math.sin(x * .55 + t * 1.3) * Math.cos(y * .6 - t) + Math.sin((x + y) * .3 + t * .7), a = Math.max(0, n - .55) * .22;
        var dx = x * S + S / 2 - mx, dy = y * S + S / 2 - my, d = Math.sqrt(dx * dx + dy * dy); if (d < 170) a += (1 - d / 170) * .42;
        if (a > .01) { cx.globalAlpha = Math.min(a * 1.25, .72); cx.fillStyle = C[(x * 7 + y * 3) % C.length]; var k = 3 + (a > .2 ? 0 : 3); cx.fillRect(x * S + k, y * S + k, S - 2 * k, S - 2 * k); }
      }
      cx.globalAlpha = 1;
    }
    function size() { var r = cv.getBoundingClientRect(); w = cv.width = Math.max(1, Math.round(r.width)); h = cv.height = Math.max(1, Math.round(r.height)); cols = Math.ceil(w / S); rows = Math.ceil(h / S); draw(); }
    function loop() { raf = 0; if (!seen || document.hidden || !document.body.contains(cv)) return; if (!lite || (fr++ & 1)) { t += lite ? .024 : .012; draw(); } raf = requestAnimationFrame(loop); } /* pe mobil/tabletă: celule mai mari, ~30 cadre/s */
    function wake() { if (live && !raf && seen && !document.hidden && document.body.contains(cv)) raf = requestAnimationFrame(loop); }
    function sleep() { cancelAnimationFrame(raf); raf = 0; }
    function redraw() { if (!live && !pend) pend = requestAnimationFrame(function () { pend = 0; draw(); }); } /* cadrul static se redesenează doar la mișcarea mouse-ului */
    function move(e) { var r = cv.getBoundingClientRect(); mx = e.clientX - r.left; my = e.clientY - r.top; redraw(); }
    function off() { mx = my = -999; redraw(); }
    function vis() { if (document.hidden) sleep(); else wake(); }
    size(); addEventListener('resize', size);
    if (ptr) { addEventListener('pointermove', move, { passive: true }); addEventListener('mousemove', move, { passive: true }); document.addEventListener('mouseleave', off); }
    if (live) {
      document.addEventListener('visibilitychange', vis);
      if ('IntersectionObserver' in window) { io = new IntersectionObserver(function (en) { seen = en[en.length - 1].isIntersecting; if (seen) wake(); else sleep(); }); io.observe(cv); }
      wake();
    }
    return function () { sleep(); cancelAnimationFrame(pend); pend = 0; removeEventListener('resize', size); removeEventListener('pointermove', move); removeEventListener('mousemove', move); document.removeEventListener('mouseleave', off); document.removeEventListener('visibilitychange', vis); if (io) io.disconnect(); };
  }
  /* temele cu fundal închis sau „Hârtie”: câmp de particule; în varianta statică traseele se desenează dintr-o dată, fără buclă */
  function startFlow(cv, live) {
    var cx; try { cx = cv.getContext('2d'); } catch (e) { } if (!cx) return null;
    var w, h, P = [], t = 0, raf = 0, seen = true, io = null, light = root.dataset.theme === 'hartie';
    function step() {
      t += .004; cx.fillStyle = light ? 'rgba(241,235,221,.06)' : 'rgba(7,5,13,.06)'; cx.fillRect(0, 0, w, h);
      P.forEach(function (p, i) {
        var ang = Math.sin(p.x * .004 + t * 3) + Math.cos(p.y * .005 - t * 2) + p.a * .02; p.x += Math.cos(ang * 2) * 1.6; p.y += Math.sin(ang * 2) * 1.6;
        if (p.x < 0 || p.x > w || p.y < 0 || p.y > h) { p.x = Math.random() * w; p.y = Math.random() * h; }
        cx.fillStyle = 'hsl(' + ((t * 120 + i * 4) % 360) + ' 85% ' + (light ? 40 : 65) + '% / .8)'; cx.fillRect(p.x, p.y, 2.4, 2.4);
      });
    }
    function size() { w = cv.width = cv.clientWidth; h = cv.height = cv.clientHeight; P = []; for (var i = 0; i < 90; i++) P.push({ x: Math.random() * w, y: Math.random() * h, a: Math.random() * 6.28 }); cx.fillStyle = light ? 'rgb(241,235,221)' : 'rgb(7,5,13)'; cx.fillRect(0, 0, w, h); if (!live) for (var k = 0; k < 260; k++) step(); }
    function loop() { raf = 0; if (!seen || document.hidden || !document.body.contains(cv)) return; step(); raf = requestAnimationFrame(loop); }
    function wake() { if (live && !raf && seen && !document.hidden && document.body.contains(cv)) raf = requestAnimationFrame(loop); }
    function sleep() { cancelAnimationFrame(raf); raf = 0; }
    function vis() { if (document.hidden) sleep(); else wake(); }
    size(); addEventListener('resize', size);
    if (live) {
      document.addEventListener('visibilitychange', vis);
      if ('IntersectionObserver' in window) { io = new IntersectionObserver(function (en) { seen = en[en.length - 1].isIntersecting; if (seen) wake(); else sleep(); }); io.observe(cv); }
      wake();
    }
    return function () { sleep(); removeEventListener('resize', size); document.removeEventListener('visibilitychange', vis); if (io) io.disconnect(); };
  }
  /* buton Pauză/Redare pentru mișcarea din hero (WCAG 2.2.2): oprește mozaicul și animațiile decorative din hero; alegerea se memorează în prefs.hero */
  function heroCtl(cv) {
    var sec = cv.closest ? cv.closest('.hero') : null; if (!sec) return;
    var b = sec.querySelector('.hero-ctl'), moving = root.dataset.theme !== 'contrast' || !!sec.querySelector('.pxl');
    if (!moving) { if (b) b.remove(); return; }
    if (!b) {
      b = document.createElement('button'); b.type = 'button'; b.className = 'ico hero-ctl'; var nm = TX('Pauză animație fundal'); b.setAttribute('aria-label', nm); b.title = nm;
      b.innerHTML = '<svg viewBox="0 0 24 24" width="20" height="20" aria-hidden="true" focusable="false"><g class="i-pause" fill="currentColor"><rect x="6" y="5" width="4" height="14" rx="1"/><rect x="14" y="5" width="4" height="14" rx="1"/></g><path class="i-play" fill="currentColor" d="M8 5.2v13.6a1 1 0 0 0 1.5.86l11-6.8a1 1 0 0 0 0-1.72l-11-6.8A1 1 0 0 0 8 5.2z"/></svg>';
      b.onclick = function () { prefs.hero = !heroOn(); save('hero', prefs.hero); applyPrefs(); };
      sec.appendChild(b);
    }
    b.setAttribute('aria-pressed', heroOn() ? 'false' : 'true');
  }
  function stopHero() { if (HERO) { if (HERO.stop) HERO.stop(); HERO = null; } }
  function startHero() {
    var cv = $('#hero'); if (!cv) { stopHero(); return; }
    heroCtl(cv);
    var th = root.dataset.theme, live = heroOn(), key = th + '|' + live;
    if (HERO && HERO.cv === cv && HERO.key === key && document.body.contains(cv)) return; /* deja pornit în acest mod */
    stopHero(); if (th === 'contrast') return;
    HERO = { cv: cv, key: key, stop: null }; HERO.stop = th === 'atelier' ? startMosaic(cv, live) : startFlow(cv, live);
  }

  /* ---------- router ---------- */
  /* mută focusul pe <main> și derulează la începutul conținutului (link „Sari la conținut”, navigări în aplicație); adresa rămâne neschimbată */
  function focusMain() { var hd = $('.top'), y = Math.max(0, Math.round(app.getBoundingClientRect().top + scrollY - (hd ? hd.offsetHeight : 0))); app.focus({ preventScroll: true }); try { scrollTo({ top: y, behavior: 'instant' }); } catch (e) { scrollTo(0, y); } }
  /* „Sari la conținut”: href="#app" ar duce în afara paginii pe paginile statice (au <base href="/">) și la „Pagină negăsită” în aplicație, deci click/Enter se tratează aici */
  document.addEventListener('click', function (e) { var a = e.target.closest && e.target.closest('a.skip'); if (a) { e.preventDefault(); focusMain(); } });
  var ROUTED = ''; /* ruta afișată ultima oară ('' = încă nimic: prima randare) */
  var META_TX = null; /* [[element meta, text original]…] — vezi route() */
  /* prima pagină de start prerandată (doar „/”, în română, tema implicită): hero-ul, banda și rândul social rămân neatinse, ca animațiile să nu repornească și să nu apară salturi; restul se înlocuiește pe loc */
  function hydrate(html) {
    var t = document.createElement('template'); t.innerHTML = html;
    var n = t.content.querySelectorAll('.ath-tx a[href]'), o = app.querySelectorAll('.ath-tx a[href]');
    if (n.length === o.length) for (var i = 0; i < n.length; i++) o[i].setAttribute('href', n[i].getAttribute('href'));
    var s = app.querySelector('.ath-soc'); while (s && s.nextElementSibling) s.nextElementSibling.remove();
    if (HOME_REST) { var hr = HOME_REST; HOME_REST = null; app.insertAdjacentHTML('beforeend', HT(hr)); watchSocial(); }
  }
  function route(soft) {
    if (location.hash === '#app') { /* ancora linkului „Sari la conținut” nu e o rută: rămâne pagina curentă (la o încărcare directă pe /#app, se afișează prima pagină) */
      try { history.replaceState(null, '', location.pathname + location.search + (ROUTED && ROUTED !== '#/' ? ROUTED : '')); } catch (e) { }
      if (ROUTED) { focusMain(); return; }
    }

    var hy = app.hasAttribute('data-pre') && !location.hash.replace(/^#\/?$/, '') && root.dataset.theme === 'atelier' && I.cur().c === 'ro' && !!app.querySelector('.hero.ath');
    if (!hy) stopHero();
    var h = location.hash || '#/', p = h.replace(/^#\/?/, '').split('/'), html;
    var k = p[0] || '';
    if (k === '') html = pageHome();
    else if (k === 'portofoliu') html = pagePortfolio(p[1] && catOf(p[1]) ? p[1] : null);
    else if (k === 'expozitii') html = pageExpos();
    else if (k === 'cursuri') html = pageCourses();
    else if (k === 'blog') html = p[1] ? pagePost(p[1]) : pageBlog();
    else if (k === 'social') { socialShown = 18; EDIT = p[1] === 'edit'; html = pageSocial(SRC[p[1]] ? p[1] : null); }
    else if (k === 'despre') html = pageAbout();
    else if (k === 'contact') html = pageContact();
    else if (k === 'cerere') html = pageCart();
    else if (k === 'legal') html = pageLegal();
    else if (k === 'calitate') html = pageQuality();
    else html = page404();
    var y = scrollY, first = !ROUTED; if (hy) hydrate(HT(html)); else app.innerHTML = HT(html); app.removeAttribute('data-pre'); renderNav(h); ROUTED = h; if (soft === true || hy) scrollTo(0, y); else { scrollTo(0, 0); if (!first) app.focus({ preventScroll: true }); } /* focusul trece pe <main> doar după o navigare făcută de vizitator, nu la încărcarea inițială (altfel primul Tab ar sări peste antet și peste „Sari la conținut”) */
    var TT = { portofoliu: 'Portofoliu', expozitii: 'Expoziții', cursuri: 'Cursuri', blog: 'Articole', social: 'Rețele sociale', despre: 'Despre mine', contact: 'Contact', cerere: 'Cerere de ofertă', legal: 'Confidențialitate', calitate: 'Calitate și securitate' };
    var known = !k || TT[k]; document.title = TX(!k ? 'artED — arta lui Eugen Demetercă' : (known ? TT[k] + ' — artED' : 'Pagină negăsită — artED'));
    /* metaetichetele de descriere și partajare urmează limba aleasă (în pagina rădăcină sunt scrise în română; textul original se reține o dată, ca cheie de traducere) */
    if (!META_TX) META_TX = ['meta[name=description]', 'meta[property="og:description"]', 'meta[name="twitter:description"]', 'meta[property="og:image:alt"]', 'meta[name="twitter:image:alt"]'].map(function (q) { var m = document.querySelector(q); return m && [m, m.getAttribute('content') || '']; }).filter(Boolean);
    META_TX.forEach(function (x) { x[0].setAttribute('content', TX(x[1])); });
    ['meta[property="og:title"]', 'meta[name="twitter:title"]'].forEach(function (q) { var m = document.querySelector(q); if (m) m.setAttribute('content', document.title); });
    var rb = document.querySelector('meta[name=robots]'); if (rb) rb.setAttribute('content', known ? 'index, follow, max-image-preview:large' : 'noindex, follow');
    bindPage(); reveal(); try { xlScan(); } catch (e) { console.warn('artED: xlScan() a eșuat în route()', e); } if (HOME_REST) { var hr = HOME_REST; HOME_REST = null; setTimeout(function () { if (!/^#\/?$/.test(location.hash || '#/')) return; app.insertAdjacentHTML('beforeend', HT(hr)); bindPage(); reveal(); watchSocial(); }, 0); } if (k === 'calitate') runQuality(); startHero(); /* startHero hotărăște singur modul (animat sau un singur cadru static) după „Animații”, butonul Pauză/Redare din hero și setarea de sistem „mișcare redusă” */
  }
  function reveal() {
    var els = $$('.reveal'); if (!('IntersectionObserver' in window) || !prefs.motion) { els.forEach(function (e) { e.classList.add('in'); }); return; }
    var io = new IntersectionObserver(function (en) { en.forEach(function (x) { if (x.isIntersecting) { x.target.classList.add('in'); io.unobserve(x.target); } }); }, { rootMargin: '0px 0px -5% 0px' });
    els.forEach(function (e) { io.observe(e); });
  }
  (function(){var b=document.createElement('button');b.id='totop';b.type='button';b.setAttribute('aria-label',window.I18N.T('Sus'));b.textContent='↑';b.onclick=function(){scrollTo({top:0,behavior:'smooth'});};document.body.appendChild(b);addEventListener('scroll',function(){b.classList.toggle('show',scrollY>600);},{passive:true});})();
  /* ---------- slideshow (ca pe fan.fediverse.ro) ---------- */
  var SS = null;
  function ssOpen(list, idx, from) {
    var op = from || (SS && SS.from) || document.activeElement; /* elementul care a deschis prezentarea: primește focusul înapoi la închidere */
    var dl = $('#dlgLight'); if (dl && dl.open) dl.close(); /* un <dialog> modal stă peste orice alt strat: se închide înainte de prezentare */
    ssClose(); if (!list.length) return;
    list = list.map(function (x) { return typeof x === 'string' ? { u: x } : x; });
    var o = document.createElement('div'); o.className = 'viewer ss'; o.setAttribute('role', 'dialog'); o.setAttribute('aria-modal', 'true'); o.setAttribute('aria-label', TX('Slideshow imagini')); o.tabIndex = -1;
    o.innerHTML = HT('<img alt="" referrerpolicy="no-referrer"><button type="button" class="ssb ssx" data-ss="x" aria-label="Închide">✕</button><button type="button" class="ssb ssp" data-ss="prev" aria-label="Anterioara">‹</button><button type="button" class="ssb ssn" data-ss="next" aria-label="Următoarea">›</button><div class="sscap" aria-live="polite"></div><div class="ssbar"><span class="ssc"></span><button type="button" class="ssb2" data-ss="play">▶ Redare</button><button type="button" class="ssb2" data-ss="snd" aria-pressed="true">🔊 Sunet</button><button type="button" class="ssb2" data-ss="say" aria-pressed="false">🗣 Citește</button><span class="sszm" role="group" aria-label="Zoom"><button type="button" class="ssb2" data-ss="zout" aria-label="Micșorează">−</button><input type="range" class="ssz" min="100" max="300" step="10" value="100" aria-label="Zoom 100–300%"><button type="button" class="ssb2" data-ss="zin" aria-label="Mărește">+</button><button type="button" class="ssb2 sszv" data-ss="zreset" aria-label="Zoom 100%">100%</button></span><button type="button" class="ssb2" data-ss="gal">▦ Galerie</button><button type="button" class="ssb2" data-ss="share" aria-haspopup="true" aria-expanded="false">↗ Distribuie</button><button type="button" class="ssb2" data-ss="fs">⛶ Ecran complet</button></div>');
    document.body.appendChild(o);
    SS = { o: o, from: op, list: list, i: Math.max(0, idx), t: null, x0: null, dir: 1, ctx: ssCtx(list[Math.max(0, idx)]), snd: load('ssnd', true), say: false, z: 1, px: 0, py: 0 };
    ssBindZoom(o);
    o.addEventListener('click', function (e) {
      var a = e.target.closest('[data-ss]'); var k = a ? a.dataset.ss : (e.target === o ? 'x' : '');
      if (k === 'x') ssClose(); else if (k === 'prev') ssGo(-1); else if (k === 'next') ssGo(1);
      else if (k === 'play') ssPlay(!SS.t); else if (k === 'snd') ssSound(!SS.snd); else if (k === 'say') ssSay(!SS.say); else if (k === 'zin') ssZoom(SS.z + .25); else if (k === 'zout') ssZoom(SS.z - .25); else if (k === 'zreset') ssZoom(1); else if (k === 'share') ssShare(); else if (k === 'shclose') { var shm = SS.o.querySelector('.sshare'); if (shm) shm.remove(); var shb = SS.o.querySelector('[data-ss=share]'); shb.setAttribute('aria-expanded', 'false'); shb.focus(); } else if (k === 'gal') ssGallery(); else if (k === 'gi') { SS.i = +a.dataset.n; var gg = SS.o.querySelector('.ssgal'); if (gg) gg.remove(); ssShow(); var gb2 = SS.o.querySelector('.ssbar [data-ss=gal]'); if (gb2) gb2.focus(); } else if (k === 'sh') ssShareGo(a.dataset.n); else if (k === 'fs') { if (document.fullscreenElement) document.exitFullscreen(); else if (o.requestFullscreen) o.requestFullscreen().catch(function () {}); }
    });
    o.addEventListener('touchstart', function (e) { SS.x0 = e.touches[0].clientX; }, { passive: true });
    o.addEventListener('touchend', function (e) { if (SS.x0 == null) return; var d = e.changedTouches[0].clientX - SS.x0; SS.x0 = null; if (SS.z === 1 && Math.abs(d) > 40) ssGo(d < 0 ? 1 : -1); }, { passive: true });
    if (!SS.snd) { var sb = o.querySelector('[data-ss=snd]'); sb.textContent = TX('🔇 Sunet'); sb.setAttribute('aria-pressed', 'false'); }
    ssShow();
    SS.inert = []; Array.prototype.forEach.call(document.body.children, function (el) { if (el !== o && !el.inert && el.tagName !== 'SCRIPT') { el.inert = true; SS.inert.push(el); } }); /* restul paginii nu mai e accesibil (tastatură, cititor de ecran) cât timp prezentarea e deschisă */
    o.focus({ preventScroll: true });
  }
  function ssShow() {
    ssZoom(1);
    var cur = SS.list[SS.i], im = SS.o.querySelector('img'); im.src = cur.u; ssBuy(cur.id); ssFx(cur); ssLo(cur);
    SS.o.querySelector('.ssc').textContent = (SS.i + 1) + ' / ' + SS.list.length;
    [1, -1].forEach(function (d) { var q = SS.list[(SS.i + d + SS.list.length) % SS.list.length], n = new Image(); n.src = q.u; });
  }
  /* rezoluție mică: avertisment + legătură spre originalul de mare rezoluție */
  function ssLo(cur) {
    var o = SS.o, n = o.querySelector('.sslo'); if (n) n.remove();
    var im = o.querySelector('img');
    var chk = function () { return cur.lo || (im.naturalWidth && im.naturalWidth < 500 && cur.u.indexOf('media/fb/') === 0); };
    var show = function () { if (SS.list[SS.i] !== cur || !chk() || o.querySelector('.sslo')) return; var d = document.createElement('div'); d.className = 'sslo'; d.setAttribute('role', 'note'); d.innerHTML = HT('Rezoluție mică (miniatură)' + (cur.orig ? ' · <a href="' + esc(cur.orig) + '" target="_blank" rel="noopener">Vezi originalul pe Facebook ↗</a>' : '')); o.appendChild(d); };
    if (im.complete) show(); else im.addEventListener('load', show, { once: true });
  }
  function ssBuy(id) {
    var box = SS.o.querySelector('.ssbuy'); if (box) box.remove(); if (!id) return;
    var it = itemOf(id), c = catOf(it.cat), b = document.createElement('div'); b.className = 'ssbuy';
    var opts = it.options.map(function (o, i) { return '<option value="' + i + '">' + esc(o.l) + (o.p != null ? ' — ' + o.p + ' lei' : '') + '</option>'; }).join('');
    b.innerHTML = HT('<div class="sst"><b>' + esc(it.title) + '</b><span>' + esc(c.short) + '</span></div><select class="sso" aria-label="Variantă">' + opts + '</select>' + (it.canvasChoice ? '<label class="ssl"><input type="checkbox" class="ssc2"> bumbac +30%</label>' : '') + '<input class="ssq" type="number" min="1" value="1" aria-label="Cantitate"><span class="ssm"></span><button type="button" class="btn pri ssadd">🛒 Îl vreau — adaugă la cerere</button><a class="ssb2" href="#/cerere" data-ss="x">Vezi cererea</a><button type="button" class="ssb2" data-det="' + esc(id) + '">Detalii</button>');
    SS.o.appendChild(b);
    var upd = function () { var co = !!(b.querySelector('.ssc2') && b.querySelector('.ssc2').checked), q = Math.max(1, +b.querySelector('.ssq').value || 1), u = unit(it, +b.querySelector('.sso').value, co), t = lineTotal(u, q); b.querySelector('.ssm').textContent = TX(t == null ? 'la cerere' : lei(t) + (disc(q) ? ' (-' + disc(q) + '%)' : '')); };
    b.addEventListener('input', function () { upd(); b.querySelector('.ssadd').textContent = TX('🛒 Îl vreau — adaugă la cerere'); }); upd();
    b.querySelector('.ssadd').onclick = function () { addToCart(it.id, +b.querySelector('.sso').value, !!(b.querySelector('.ssc2') && b.querySelector('.ssc2').checked), Math.max(1, +b.querySelector('.ssq').value || 1), ''); this.textContent = TX('✓ Adăugat — mulțumim!'); this.classList.add('ok'); var me = this; setTimeout(function () { me.classList.remove('ok'); me.textContent = TX('🛒 Îl vreau — adaugă la cerere'); }, 3500); };
    b.querySelector('[data-det]').onclick = function () { var i = id; ssClose(); openLight(i); };
  }
  function ssProducts(id, from) {
    var ids = $$('[data-open]').map(function (b) { return b.dataset.open; }).filter(function (x, k, a) { return a.indexOf(x) === k; });
    ssOpen(ids.map(function (x) { return { id: x, u: itemOf(x).img }; }), Math.max(0, ids.indexOf(id)), from);
  }
  /* ---------- context: sunet + animații adaptate ---------- */
  var CTXS = {
    'cani-ceramica': { r: 196.0, sc: [0, 2, 4, 7, 9], w: 'triangle', kb: 'zin', tr: 'fade', ms: 4500, nm: 'cald, ceramic' },
    'cani-metal': { r: 220.0, sc: [0, 3, 5, 7, 10], w: 'sawtooth', kb: 'pl', tr: 'slide', ms: 4000, nm: 'metalic' },
    'ceasuri': { r: 174.6, sc: [0, 2, 4, 6, 8, 10], w: 'sine', kb: 'rot', tr: 'rot', ms: 4500, nm: 'timp, ceas' },
    'calendare': { r: 233.1, sc: [0, 2, 4, 5, 7, 9, 11], w: 'triangle', kb: 'pr', tr: 'flip', ms: 4500, nm: 'file de calendar' },
    'tricouri': { r: 207.7, sc: [0, 2, 4, 7, 9], w: 'triangle', kb: 'zout', tr: 'slide', ms: 4000, nm: 'vesel' },
    'foto': { r: 146.8, sc: [0, 2, 3, 5, 7, 9, 10], w: 'sine', kb: 'pr', tr: 'fade', ms: 6000, nm: 'fotografie, calm' },
    'deschisa': { r: 164.8, sc: [0, 2, 4, 6, 7, 9, 11], w: 'sine', kb: 'zin', tr: 'fade', ms: 5000, nm: 'galerie' },
    'limitata': { r: 164.8, sc: [0, 2, 4, 6, 7, 9, 11], w: 'sine', kb: 'zin', tr: 'fade', ms: 5500, nm: 'serie limitată' },
    'cursuri': { r: 261.6, sc: [0, 2, 4, 6, 7, 9, 11], w: 'triangle', kb: 'zout', tr: 'slide', ms: 4500, nm: 'curs' },
    'blog': { r: 130.8, sc: [0, 3, 5, 7, 10], w: 'sine', kb: 'zout', tr: 'fade', ms: 6000, nm: 'articol' },
    'def': { r: 196.0, sc: [0, 2, 4, 7, 9], w: 'sine', kb: 'zin', tr: 'fade', ms: 5000, nm: 'general' }
  };
  function ssCtx(first) {
    var h = location.hash || '', k = 'def';
    if (first && first.id) { var it = itemOf(first.id); if (it && CTXS[it.cat]) k = it.cat; }
    else if (/#\/blog/.test(h)) k = 'blog'; else if (/#\/cursuri/.test(h)) k = 'cursuri';
    else { var m = h.match(/#\/portofoliu\/([\w-]+)/); if (m && CTXS[m[1]]) k = m[1]; }
    return CTXS[k];
  }
  function ssFx(cur) {
    var im = SS.o.querySelector('img'), c = SS.ctx, mo = prefs.motion;
    if (cur.id) { var it = itemOf(cur.id); if (it && CTXS[it.cat]) SS.ctx = c = CTXS[it.cat]; }
    im.className = '';
    if (mo) { void im.offsetWidth; im.style.setProperty('--kbms', (c.ms + 1500) + 'ms'); im.style.setProperty('--dir', SS.dir); im.className = 'tr-' + c.tr + ' kb-' + c.kb; }
    var cap = cur.cap || (cur.id ? TX(itemOf(cur.id).title + ' — ' + catOf(itemOf(cur.id).cat).short) : '');
    SS.cap = cap; SS.o.querySelector('.sscap').textContent = cap;
    ssNote(); if (SS.say) ssSpeak();
  }
  function ssSpeak() { var sy = window.speechSynthesis; if (!sy || !SS || !SS.cap) return; speakAuto(SS.cap, 0.95); }
  function ssSay(on) { SS.say = on; var b = SS.o.querySelector('[data-ss=say]'); b.setAttribute('aria-pressed', on); b.textContent = TX(on ? '🗣 Citește: da' : '🗣 Citește'); if (on) ssSpeak(); else stopSpeak(); }
  function ssSound(on) { SS.snd = on; save('ssnd', on); var b = SS.o.querySelector('[data-ss=snd]'); b.setAttribute('aria-pressed', on); b.textContent = TX(on ? '🔊 Sunet' : '🔇 Sunet'); if (on) ssNote(); else if (AU) AU.m.gain.setTargetAtTime(0, AU.c.currentTime, .1); }
  var AU = null;
  function ssAudio() {
    if (AU) return AU; var AC = window.AudioContext || window.webkitAudioContext; if (!AC) return null;
    try {
      var c = new AC(), m = c.createGain(), f = c.createBiquadFilter(), d = c.createDelay(1), fb = c.createGain(), lfo = c.createOscillator(), lg = c.createGain();
      m.gain.value = 0; f.type = 'lowpass'; f.frequency.value = 1400; d.delayTime.value = .38; fb.gain.value = .38;
      lfo.frequency.value = .12; lg.gain.value = 500; lfo.connect(lg); lg.connect(f.frequency); lfo.start();
      f.connect(m); f.connect(d); d.connect(fb); fb.connect(d); d.connect(m); m.connect(c.destination);
      var v = []; for (var i = 0; i < 3; i++) { var o = c.createOscillator(), g = c.createGain(); o.frequency.value = 196; g.gain.value = .07; o.connect(g); g.connect(f); o.start(); v.push(o); }
      AU = { c: c, m: m, f: f, v: v, lfo: lfo };
    } catch (e) { AU = null; }
    return AU;
  }
  function ssNote() {
    if (!SS || !SS.snd) return; var a = ssAudio(); if (!a) return; var c = a.c, t = c.currentTime, x = SS.ctx, sc = x.sc, n = sc.length, i = SS.i, fr = function (k) { return x.r * Math.pow(2, (sc[k % n] + 12 * Math.floor(k / n)) / 12); };
    if (c.state === 'suspended') c.resume();
    a.m.gain.setTargetAtTime(.5, t, .4);
    a.v.forEach(function (o, k) { o.type = x.w === 'sawtooth' ? 'triangle' : x.w; o.frequency.setTargetAtTime(fr((i % n) + k * 2), t, .6); });
    var o = c.createOscillator(), g = c.createGain(); o.type = x.w === 'sawtooth' ? 'square' : 'sine'; o.frequency.value = fr(n + ((i * 3) % n));
    g.gain.setValueAtTime(0, t); g.gain.linearRampToValueAtTime(.16, t + .02); g.gain.exponentialRampToValueAtTime(.001, t + 1.6); o.connect(g); g.connect(a.f); o.start(t); o.stop(t + 1.7);
  }
  function ssStopAudio() { if (!AU) return; var a = AU; AU = null; a.m.gain.setTargetAtTime(0, a.c.currentTime, .15); setTimeout(function () { try { a.v.forEach(function (o) { o.stop(); }); a.lfo.stop(); a.c.close(); } catch (e) {} }, 800); }

  function ssApply() {
    var im = SS.o.querySelector('img'), z = SS.z;
    if (z > 1) { im.style.animation = 'none'; im.style.transition = 'none'; im.style.transform = 'translate(' + SS.px + 'px,' + SS.py + 'px) scale(' + z + ')'; im.style.cursor = 'grab'; }
    else { im.style.animation = ''; im.style.transition = ''; im.style.transform = ''; im.style.cursor = ''; SS.px = SS.py = 0; }
    SS.o.classList.toggle('zoomed', z > 1);
    var r = SS.o.querySelector('.ssz'); if (r) r.value = Math.round(z * 100);
    var v = SS.o.querySelector('.sszv'); if (v) { v.textContent = Math.round(z * 100) + '%'; v.setAttribute('aria-label', TX('Zoom {0}%, resetează', Math.round(z * 100))); }
  }
  function ssZoom(z) {
    if (!SS) return; z = Math.max(1, Math.min(3, Math.round(z * 100) / 100));
    if (z > 1 && SS.z === 1 && SS.t) ssPlay(false);
    SS.z = z; if (z === 1) { SS.px = SS.py = 0; } else ssClamp(); ssApply();
  }
  function ssClamp() {
    var im = SS.o.querySelector('img'), w = im.offsetWidth * SS.z, h = im.offsetHeight * SS.z, mx = Math.max(0, (w - innerWidth) / 2 / 1), my = Math.max(0, (h - innerHeight) / 2);
    mx = Math.max(mx, im.offsetWidth * (SS.z - 1) / 2); my = Math.max(my, im.offsetHeight * (SS.z - 1) / 2);
    SS.px = Math.max(-mx, Math.min(mx, SS.px)); SS.py = Math.max(-my, Math.min(my, SS.py));
  }
  function ssBindZoom(o) {
    var im = o.querySelector('img'), pts = {}, d0 = 0, z0 = 1, drag = null;
    o.querySelector('.ssz').addEventListener('input', function (e) { ssZoom(e.target.value / 100); });
    o.addEventListener('wheel', function (e) { if (e.target.closest('.ssbuy,.ssbar,.sshare')) return; e.preventDefault(); ssZoom(SS.z + (e.deltaY < 0 ? .2 : -.2)); }, { passive: false });
    im.addEventListener('dblclick', function (e) { e.preventDefault(); ssZoom(SS.z > 1 ? 1 : 2); });
    im.addEventListener('dragstart', function (e) { e.preventDefault(); });
    im.addEventListener('pointerdown', function (e) {
      pts[e.pointerId] = { x: e.clientX, y: e.clientY };
      var k = Object.keys(pts);
      if (k.length === 2) { d0 = Math.hypot(pts[k[0]].x - pts[k[1]].x, pts[k[0]].y - pts[k[1]].y); z0 = SS.z; drag = null; }
      else if (SS.z > 1) { drag = { x: e.clientX, y: e.clientY, px: SS.px, py: SS.py }; im.setPointerCapture(e.pointerId); im.style.cursor = 'grabbing'; }
    });
    im.addEventListener('pointermove', function (e) {
      if (!pts[e.pointerId]) return; pts[e.pointerId] = { x: e.clientX, y: e.clientY };
      var k = Object.keys(pts);
      if (k.length === 2 && d0) { ssZoom(z0 * Math.hypot(pts[k[0]].x - pts[k[1]].x, pts[k[0]].y - pts[k[1]].y) / d0); }
      else if (drag && SS.z > 1) { SS.px = drag.px + e.clientX - drag.x; SS.py = drag.py + e.clientY - drag.y; ssClamp(); ssApply(); }
    });
    function up(e) { delete pts[e.pointerId]; drag = null; d0 = 0; if (SS && SS.z > 1) im.style.cursor = 'grab'; }
    im.addEventListener('pointerup', up); im.addEventListener('pointercancel', up);
  }
  /* URL-uri unice, partajabile (pagini statice cu Open Graph propriu) */
  var ORIGIN = location.origin;
  function slugOf(it) { return (it.title || '').normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '') + '-' + it.id; }
  function staticUrl() {
    var h = location.hash.replace(/^#\/?/, '').split('?')[0];
    if (!h && document.body.dataset.static) return ORIGIN + location.pathname;
    var p = h.split('/'), k = p[0];
    if (!k) return ORIGIN + '/';
    if (k === 'blog') return ORIGIN + (p[1] ? '/articol/' + p[1] + '/' : '/articole/');
    if (k === 'social') return ORIGIN + '/social/' + (p[1] && p[1] !== 'edit' ? p[1] + '/' : '');
    if (k === 'portofoliu') return ORIGIN + '/portofoliu/' + (p[1] ? p[1] + '/' : '');
    return ORIGIN + '/' + k + '/';
  }
  function sharePage(title, url, btn) {
    if (navigator.share) { navigator.share({ title: title, url: url }).catch(function () { }); return; }
    var done = function () { if (btn) { var t = btn.textContent; btn.textContent = TX('✓ Link copiat'); setTimeout(function () { btn.textContent = t; }, 1800); } };
    if (navigator.clipboard && navigator.clipboard.writeText) navigator.clipboard.writeText(url).then(done, function () { window.prompt(TX('Copiază linkul:'), url); });
    else window.prompt(TX('Copiază linkul:'), url);
  }
  function ssShareData() {
    var cur = SS.list[SS.i], abs = new URL(cur.u, location.href).href, url = cur.id ? ORIGIN + '/lucrare/' + slugOf(itemOf(cur.id)) + '/' : cur.sid ? ORIGIN + '/social/p/' + cur.sid + '/' : staticUrl();
    var t = (cur.cap || (cur.id && itemOf(cur.id).title) || 'Eugen Demetercă — artED');
    return { url: url, img: abs, text: String(t).slice(0, 200) };
  }
  function ssShare() {
    var old = SS.o.querySelector('.sshare'); if (old) { old.remove(); SS.o.querySelector('[data-ss=share]').setAttribute('aria-expanded', 'false'); return; }
    var d = ssShareData();
    if (navigator.share) { navigator.share({ title: 'artED', text: d.text, url: d.url }).catch(function () {}); return; }
    ssShareMenu();
  }
  function ssShareMenu() {
    var b = document.createElement('div'); b.className = 'sshare'; b.setAttribute('role', 'menu');
    var N = ['Facebook', 'X', 'WhatsApp', 'Telegram', 'LinkedIn', 'Pinterest', 'Reddit', 'E-mail', 'Copiază linkul'];
    b.innerHTML = HT('<button type="button" role="menuitem" class="ssb2 shx" data-ss="shclose" aria-label="Închide meniul">✕</button>' + N.map(function (n) { return '<button type="button" role="menuitem" class="ssb2" data-ss="sh" data-n="' + n + '">' + n + '</button>'; }).join(''));
    SS.o.appendChild(b); SS.o.querySelector('[data-ss=share]').setAttribute('aria-expanded', 'true');
    var f = b.querySelector('[data-n]'); if (f) f.focus();
  }
  function ssShareGo(n) {
    var d = ssShareData(), u = encodeURIComponent(d.url), t = encodeURIComponent(d.text), m = encodeURIComponent(d.img), L = {
      'Facebook': 'https://www.facebook.com/sharer/sharer.php?u=' + u,
      'X': 'https://twitter.com/intent/tweet?url=' + u + '&text=' + t,
      'WhatsApp': 'https://wa.me/?text=' + t + '%20' + u,
      'Telegram': 'https://t.me/share/url?url=' + u + '&text=' + t,
      'LinkedIn': 'https://www.linkedin.com/sharing/share-offsite/?url=' + u,
      'Pinterest': 'https://pinterest.com/pin/create/button/?url=' + u + '&media=' + m + '&description=' + t,
      'Reddit': 'https://www.reddit.com/submit?url=' + u + '&title=' + t,
      'E-mail': 'mailto:?subject=' + t + '&body=' + u };
    if (n === 'Copiază linkul') {
      var done = function (ok) { var el = SS && SS.o.querySelector('[data-n="Copiază linkul"]'); if (el) el.textContent = ok ? TX('Link copiat ✓') : d.url; };
      if (navigator.clipboard && navigator.clipboard.writeText) navigator.clipboard.writeText(d.url).then(function () { done(true); }, function () { done(false); }); else done(false);
      return;
    }
    if (L[n]) { if (n === 'E-mail') location.href = L[n]; else window.open(L[n], '_blank', 'noopener,noreferrer,width=640,height=560'); }
  }

  function ssThumb(u) { var m = /^media\/(20\d\d)\/(.*)$/.exec(u); return m ? 'media/t2/' + m[1] + '/' + m[2] + '.webp' : u; }
  function ssGallery() {
    var old = SS.o.querySelector('.ssgal'); if (old) { old.remove(); var gb = SS.o.querySelector('.ssbar [data-ss=gal]'); if (gb) gb.focus(); return; }
    if (SS.t) ssPlay(false);
    var g = document.createElement('div'); g.className = 'ssgal'; g.setAttribute('role', 'dialog'); g.setAttribute('aria-modal', 'true'); g.setAttribute('aria-label', TX('Galerie'));
    g.innerHTML = HT('<div class="ssgh"><b>Galerie · ' + SS.list.length + ' imagini</b><button type="button" class="ssb2" data-ss="gal">✕ Închide galeria</button></div><div class="ssgg">' + SS.list.map(function (it, n) {
      return '<button type="button" class="ssgt' + (n === SS.i ? ' on' : '') + '" data-ss="gi" data-n="' + n + '" data-notr aria-label="' + esc(TX('Imaginea {0}', n + 1) + (it.cap ? ': ' + it.cap : '')) + '"><img loading="lazy" decoding="async" alt="" src="' + esc(ssThumb(it.u)) + '" data-o="' + esc(it.u) + '" ></button>';
    }).join('') + '</div>');
    g.addEventListener('error', function (e) { var t = e.target; if (!t || t.tagName !== 'IMG') return; if (!t.dataset.f && t.dataset.o && t.src.indexOf(t.dataset.o) < 0) { t.dataset.f = '1'; t.src = t.dataset.o; } else { var bt = t.closest('.ssgt'); if (bt) bt.style.display = 'none'; } }, true);
    SS.o.appendChild(g); var on = g.querySelector('.on'); if (on) { on.scrollIntoView({ block: 'center' }); on.focus(); }
  }
  /* Orice imagine de conținut deschide slideshow-ul */
  function contentImgClick(e) {
    var im = e.target.closest && e.target.closest('img'); if (!im || SS) return;
    if (im.closest('.brand,.ssbuy,.viewer,.gimg,.lim,header,nav,footer,button,dialog,.tile,.card,.marq')) { if (!im.closest('dialog,.card,.tile')) return; }
    var a = im.closest('a'); if (a && !/\.(jpe?g|png|webp|gif|avif)(\?|$)/i.test(a.getAttribute('href') || '')) return;
    var host = im.closest('dialog') || im.closest('main') || document;
    var imgs = Array.prototype.slice.call(host.querySelectorAll('img')).filter(function (x) { return !x.closest('.brand,.ssbuy,header,nav,footer,.marq,button') && (x.naturalWidth > 120 || x.width > 120); });
    var i = imgs.indexOf(im); if (i < 0) return;
    if (a && im.closest('.tile,.card')) return;
    e.preventDefault();
    ssOpen(imgs.map(function (x) { return { u: x.dataset.o || x.currentSrc || x.src, cap: x.alt || '' }; }), i, im.closest('a,button,[tabindex]') || im);
  }
  document.addEventListener('click', contentImgClick);
  addEventListener('hashchange', function () { if (SS) ssClose(); });
  /* Reîmprospătare automată */
  var VER = null, verTimer = null;
  function verSig() {
    var hs = function (r) { if (!r.ok) throw 0; return r.text(); };
    return Promise.all(['js/app.js', 'css/style.css', 'js/data.js'].map(function (u) { return fetch(u, { cache: 'no-store' }).then(hs); })).then(function (a) { var t = a.join('\u0001'), h = 0; for (var i = 0; i < t.length; i++) h = (h * 31 + t.charCodeAt(i)) | 0; return t.length + ':' + h; });
  }
  function toast(msg, act) { var t = document.createElement('div'); t.className = 'toast'; t.setAttribute('role', 'status'); t.textContent = TX(msg) + ' '; if (act) { var b = document.createElement('button'); b.type = 'button'; b.textContent = TX(act); b.onclick = function () { location.reload(); }; t.appendChild(b); } document.body.appendChild(t); setTimeout(function () { t.remove(); }, 9000); }
  function checkNew(manual) {
    verSig().then(function (v) {
      if (VER === null) { VER = v; if (manual) toast('Ești la zi.'); return; }
      if (v !== VER) { if (prefs.auto && !SS) location.reload(); else toast('Există o versiune nouă a site-ului.', 'Reîncarcă'); } else if (manual) toast('Ești la zi.');
    }).catch(function () { if (manual) toast('Nu pot verifica acum (fără conexiune sau versiune într-un singur fișier).'); });
  }
  function setAuto() { clearInterval(verTimer); verTimer = null; if (prefs.auto) { if (VER === null) checkNew(); verTimer = setInterval(function () { if (!document.hidden) checkNew(); }, 300000); } }
  document.addEventListener('visibilitychange', function () { if (!document.hidden && prefs.auto) checkNew(); });
  function ssGo(d) { if (!SS) return; SS.dir = d < 0 ? -1 : 1; SS.i = (SS.i + d + SS.list.length) % SS.list.length; ssShow(); }
  function ssPlay(on) {
    if (!SS) return; clearInterval(SS.t); SS.t = null;
    if (on) SS.t = setInterval(function () { ssGo(1); }, SS.ctx.ms);
    SS.o.querySelector('[data-ss=play]').textContent = TX(on ? '❚❚ Pauză' : '▶ Redare');
  }
  function ssClose() { if (!SS) return; clearInterval(SS.t); ssStopAudio(); stopSpeak(); if (document.fullscreenElement) document.exitFullscreen(); (SS.inert || []).forEach(function (el) { el.inert = false; }); var from = SS.from; SS.o.remove(); SS = null; restoreFocus(from); }
  /* focusul revine la elementul care a deschis fereastra; dacă nu mai există (sau nu poate primi focus), pe <main> */
  function restoreFocus(from) {
    try { if (from && from.isConnected && from !== document.body) { if (from.tabIndex < 0 && !from.hasAttribute('tabindex')) from.setAttribute('tabindex', '-1'); from.focus({ preventScroll: true }); } } catch (e) { }
    if (!document.activeElement || document.activeElement === document.body) app.focus({ preventScroll: true });
  }
  document.addEventListener('click', function (e) {
    var hb = e.target.closest && e.target.closest('[data-hide]');
    if (hb) { var id = hb.dataset.hide, a; try { a = JSON.parse(localStorage.getItem('edart.hide') || '[]'); } catch (x) { a = []; } var k = a.indexOf(id); if (k > -1) a.splice(k, 1); else a.push(id); localStorage.setItem('edart.hide', JSON.stringify(a)); var on = a.indexOf(id) > -1 || (window.EDART_HIDDEN || []).indexOf(id) > -1; hb.setAttribute('aria-pressed', on); hb.textContent = on ? TX('Ascunsă') + ' — ' + TX('arată') : TX('Ascunde'); hb.closest('.card').classList.toggle('ishid', on); var n = $('#hidN'); if (n) n.textContent = Object.keys(hideSet()).length; return; }
    var hc = e.target.closest && e.target.closest('#hidCopy');
    if (hc) { var txt = 'window.EDART_HIDDEN=' + JSON.stringify(Object.keys(hideSet())) + ';'; (navigator.clipboard ? navigator.clipboard.writeText(txt) : Promise.reject()).then(function () { toast('Lista a fost copiată. Trimite-o pentru a ascunde postările definitiv.'); }, function () { prompt(TX('Copiază lista:'), txt); }); return; }
    var spb = e.target.closest && e.target.closest('[data-sharep]'); if (spb) { sharePage('artED', ORIGIN + '/social/p/' + spb.dataset.sharep + '/', spb); return; }
    var pgb = e.target.closest && e.target.closest('#pgShare'); if (pgb) { sharePage(document.title, staticUrl(), pgb); return; }
    var g = e.target.closest && e.target.closest('.gimg');
    if (g) { if (g.tagName === 'A') e.preventDefault(); var all = $$('.gimg'), urls = all.map(function (x) { var m = x.querySelector('img'); return { u: x.dataset.full, cap: m ? m.alt : '', lo: x.dataset.lo, orig: x.dataset.orig, sid: x.dataset.sid }; }); ssOpen(urls, all.indexOf(g), g); return; }
    var lim = e.target.closest && e.target.closest('.lim');
    if (lim && !e.target.closest('button')) { var im = lim.querySelector('img'); if (!im) return; var items = lightList.map(function (id) { return { id: id, u: itemOf(id).img }; }); ssOpen(items, lightIdx, lim); }
  });
  /* capcană de focus: Tab/Shift+Tab rămân în fereastra deschisă (prezentare sau <dialog> modal) */
  function trapTab(e, box) {
    var f = $$('a[href],button:not([disabled]),input:not([disabled]),select:not([disabled]),textarea:not([disabled]),[tabindex]:not([tabindex="-1"])', box).filter(function (x) { return x.offsetParent !== null || x === document.activeElement; });
    if (!f.length) { e.preventDefault(); return; }
    var i = f.indexOf(document.activeElement);
    if (e.shiftKey ? i <= 0 : (i === -1 || i === f.length - 1)) { e.preventDefault(); f[e.shiftKey ? f.length - 1 : 0].focus(); }
  }
  /* Escape în prezentare închide întâi galeria sau meniul de distribuire (cu focusul înapoi pe butonul lor), apoi prezentarea */
  function ssEsc() {
    if (SS.o.querySelector('.ssgal')) { ssGallery(); return; }
    var sh = SS.o.querySelector('.sshare'); if (sh) { sh.remove(); var sb = SS.o.querySelector('[data-ss=share]'); sb.setAttribute('aria-expanded', 'false'); sb.focus(); return; }
    ssClose();
  }
  document.addEventListener('keydown', function (e) {
    if (SS) {
      if (e.key === 'Tab') { trapTab(e, SS.o.querySelector('.ssgal') || SS.o); return; }
      var tg = e.target.tagName || ''; if (/INPUT|SELECT|TEXTAREA/.test(tg) && e.key !== 'Escape') return;
      var sm = e.target.closest && e.target.closest('.sshare'); /* meniul de distribuire (role=menu): săgețile mută focusul între opțiuni */
      if (sm && /^Arrow(Up|Down|Left|Right)$/.test(e.key)) { e.preventDefault(); var it = $$('[role=menuitem]', sm), k = it.indexOf(document.activeElement); if (it.length) it[(k + (/Down|Right/.test(e.key) ? 1 : -1) + it.length) % it.length].focus(); return; }
      if (e.key === 'Escape') { e.preventDefault(); ssEsc(); } else if (e.key === '+' || e.key === '=') ssZoom(SS.z + .25); else if (e.key === '-') ssZoom(SS.z - .25); else if (e.key === '0') ssZoom(1); else if (e.key === 'ArrowRight') ssGo(1); else if (e.key === 'ArrowLeft') ssGo(-1); else if (e.key === ' ' && !/^(BUTTON|A)$/.test(tg)) { e.preventDefault(); ssPlay(!SS.t); } else if (e.key === 'f' || e.key === 'F') { SS.o.querySelector('[data-ss=fs]').click(); } return;
    }
    if (e.key === 'Tab') { var md = document.querySelector('dialog[open]'); if (md) { trapTab(e, md); return; } }
    if (e.key === 'Enter' && document.activeElement && document.activeElement.classList.contains('gimg')) document.activeElement.click();
  });
  (function () { if (!D.logo) return; var sv = $('.brand svg'); if (!sv) return; var im = new Image(); im.className = 'logo'; im.alt = ''; im.referrerPolicy = 'no-referrer'; im.onload = function () { sv.replaceWith(im); }; im.src = D.logo; })();
  function bindPage() {
    try { firstEager(); } catch (e) { }
    try { document.querySelectorAll('main h1,main h2').forEach(function (h) { h.classList.toggle('hb', (I.cur().hb || h.hasAttribute('data-hb')) && !h.classList.contains('h3')); }); } catch (e) { }
    $$('.fchips .chip[data-f]').forEach(function (b) { b.onclick = function () { $$('.fchips .chip[data-f]').forEach(function (x) { x.setAttribute('aria-pressed', x === b); }); var f = b.dataset.f; $$('.tile').forEach(function (t) { t.hidden = !!f && t.dataset.c !== f; }); }; });
    if (prefs.motion) {
      $$('.mag').forEach(function (m) { m.onpointermove = function (e) { var r = m.getBoundingClientRect(); m.style.transform = 'translate(' + ((e.clientX - r.left - r.width / 2) * .18) + 'px,' + ((e.clientY - r.top - r.height / 2) * .3) + 'px)'; }; m.onpointerleave = function () { m.style.transform = ''; }; });
      var pic = $('.ath-pic'); if (pic) { var py = function () { pic.style.setProperty('--sy', Math.min(scrollY, 700) * -.08 + 'px'); }; addEventListener('scroll', py, { passive: true }); py(); }
    }
    initInf();
    var dq = $('#dq'); if (dq) { var u = function () { var q = Math.max(1, +dq.value || 1), p = +$('#dp').value || 0, d = disc(q); $('#dout').textContent = TX(lei(Math.round(q * p * (1 - d / 100))) + (d ? ' (reducere ' + d + '%)' : '')); }; dq.oninput = $('#dp').oninput = u; u(); }
    var cf = $('#cform'); if (cf) {
      var cbody = function () { var n = $('#cn').value.trim(), m = $('#ce').value.trim(); return $('#cm').value + (n || m ? '\n\n' + n + ' <' + m + '>' : ''); };
      cf.onsubmit = function (e) { e.preventDefault(); mailOut('Mesaj de pe artED de la ' + $('#cn').value, cbody(), $('#cstat'), $('#cfull')); };
      $('#copyMsg').onclick = function () { var cm = $('#cm'); if (!cm.value.trim()) { cm.value = ''; cm.reportValidity(); return; } copyReport(cbody(), $('#cfull'), $('#cstat')); };
    }
    var mc = $('#mailCart'); if (mc) mc.onclick = function (e) { e.preventDefault(); mailOut('Cerere de ofertă artED', cartText(), $('#cartStat'), $('#cartFull')); };
    var cc = $('#copyCart'); if (cc) cc.onclick = function () { copyReport(cartText(), $('#cartFull'), $('#cartStat'), function (ok) { cc.textContent = TX(ok ? '✓ Copiat' : 'Nu s-a putut copia'); setTimeout(function () { if (cc.isConnected) cc.textContent = TX('Copiază textul'); }, 2500); }); };
    var cl = $('#clearCart'); if (cl) cl.onclick = function () { cart = []; syncCart(); route(); };
  }

  /* ---------- evenimente globale ---------- */
  document.addEventListener('click', function (e) {
    var fb = e.target.closest('[data-fb]'); if (fb) { fb.outerHTML = '<div class="igf"><iframe src="https://www.facebook.com/plugins/post.php?href=' + encodeURIComponent(fb.dataset.fb) + '&show_text=true&width=500" title="Facebook" loading="lazy" referrerpolicy="strict-origin-when-cross-origin" sandbox="allow-scripts allow-same-origin allow-popups allow-popups-to-escape-sandbox" allow="encrypted-media; picture-in-picture" style="width:100%;height:640px;border:0;background:#fff"></iframe></div>'; return; }
    var ig = e.target.closest('[data-embed]'); if (ig) { ig.outerHTML = '<div class="igf"><iframe src="https://www.instagram.com/p/' + encodeURIComponent(ig.dataset.embed) + '/embed/captioned/" title="Instagram" loading="lazy" referrerpolicy="strict-origin-when-cross-origin" sandbox="allow-scripts allow-same-origin allow-popups allow-popups-to-escape-sandbox" allowtransparency="true" style="width:100%;height:620px;border:0;background:#fff"></iframe></div>'; return; }
    var yt = e.target.closest('[data-yt]'); if (yt) { yt.outerHTML = '<div class="im"><iframe src="https://www.youtube-nocookie.com/embed/' + encodeURIComponent(yt.dataset.yt) + '?autoplay=1" title="YouTube" loading="lazy" referrerpolicy="strict-origin-when-cross-origin" sandbox="allow-scripts allow-same-origin allow-presentation allow-popups allow-popups-to-escape-sandbox" allow="autoplay; encrypted-media; picture-in-picture" allowfullscreen style="width:100%;height:100%;border:0"></iframe></div>'; return; }
    var t = e.target.closest('[data-open],[data-del],[data-close],[data-lp],[data-read]'); if (!t) return;
    if (t.dataset.open) { ssProducts(t.dataset.open, t); return; }
    else if (t.dataset.del) { cart.splice(+t.dataset.del, 1); syncCart(); route(); }
    else if (t.dataset.close) { $('#dlgLight').close(); }
    else if (t.dataset.lp) { lightIdx = (lightIdx + +t.dataset.lp + lightList.length) % lightList.length; showLight(); }
    else if (t.dataset.read) readAloud(t);
  });
  document.addEventListener('change', function (e) { if (e.target.dataset && e.target.dataset.q != null) { cart[+e.target.dataset.q].q = Math.max(1, +e.target.value || 1); syncCart(); route(); } });
  $('#btnMenu').onclick = function () { var o = $('#nav').classList.toggle('open'); this.setAttribute('aria-expanded', o); };
  $('#btnSearch').onclick = function () { $('#dlgSearch').showModal(); $('#q').focus(); };
  $('#q').oninput = function () { doSearch(this.value); };
  $('#qres').addEventListener('click', function (e) { if (e.target.closest('a')) $('#dlgSearch').close(); });
  $('#btnAspect').onclick = function () { $('#dlgAspect').showModal(); };
  $$('input[name=theme]').forEach(function (i) { i.onchange = function () { prefs.theme = i.value; save('theme', prefs.theme); applyPrefs(); }; });
  $$('input[name=font]').forEach(function (i) { i.onchange = function () { prefs.font = i.value; save('font', prefs.font); applyPrefs(); }; });
  $('#fsize').oninput = function () { prefs.fs = +this.value; save('fs', prefs.fs); applyPrefs(); };
  $('#optMotion').onchange = function () { prefs.motion = prefs.hero = this.checked; save('motion', prefs.motion); save('hero', prefs.hero); applyPrefs(); };
  if ($('#optAuto')) { $('#optAuto').checked = prefs.auto; $('#optAuto').onchange = function () { prefs.auto = this.checked; save('auto', prefs.auto); setAuto(); }; $('#btnRefresh').onclick = function () { checkNew(true); }; $('#btnHard').onclick = function () { try { if (window.caches) caches.keys().then(function (k) { k.forEach(function (n) { caches.delete(n); }); }); } catch (e) {} location.reload(); }; setAuto(); }
  document.addEventListener('keydown', function (e) {
    var d = $('#dlgLight');
    if (d.open && (e.key === 'ArrowRight' || e.key === 'ArrowLeft') && !/INPUT|SELECT|TEXTAREA/.test(e.target.tagName)) { lightIdx = (lightIdx + (e.key === 'ArrowRight' ? 1 : -1) + lightList.length) % lightList.length; showLight(); }
    if (e.key === '/' && !SS && !document.querySelector('dialog[open]') && !/INPUT|TEXTAREA|SELECT/.test(e.target.tagName)) { e.preventDefault(); $('#btnSearch').click(); }
  });
  addEventListener('hashchange', route);
  /* ---------- limbă ---------- */
  var STATIC = !!document.body.dataset.static;
  (function () { var m = /[?&]lang=([a-z]{2,3})(?:&|#|$)/.exec(location.search); if (m && I.BY[m[1]] && !STATIC) save('lang', m[1]); })();
  if (!STATIC && I.active()) I.tDOM(document.body);
  function langUrl(code) {
    var m = /^\/([a-z]{2,3})(\/.*)?$/.exec(location.pathname), rest = location.pathname;
    if (m && I.BY[m[1]] && m[1] !== 'ro') rest = m[2] || '/';
    if (/^\/social\/p\//.test(rest)) rest = '/social/'; if (/\/index\.html$/.test(rest)) rest = rest.replace(/index\.html$/, '');
    return (code === 'ro' ? '' : '/' + code) + rest;
  }
  /* 404.html e un singur fișier pentru toate adresele inexistente (și sub /ja/…). Limba o alege pre.js (prefixul adresei sau alegerea salvată), dicționarul se încarcă la pornire;
     aici se traduc textul paginii, titlul și linkurile relative (ca să rămână în aceeași limbă). Fără JavaScript pagina rămâne în română. */
  function nfLocalize() {
    var c = I.cur().c; if (c === 'ro' || !I.active()) return;
    I.tDOM(document.body); document.title = TX('Pagină negăsită — artED');
    $$('a[href]').forEach(function (a) { var h = a.getAttribute('href'); if (h && !/^(?:[a-z][a-z0-9+.-]*:|\/|#|\.\.)/i.test(h)) a.setAttribute('href', '/' + c + '/' + (h === './' ? '' : h.replace(/^\.\//, ''))); });
  }
  function setLang(code) {
    if (!I.BY[code]) return; save('lang', code);
    if (code === I.cur().c) { $('#dlgLang').close(); return; }
    if (STATIC) { location.href = langUrl(code); return; }
    try { var u = new URL(location.href); u.searchParams.delete('lang'); history.replaceState(null, '', u.pathname + u.search + u.hash); } catch (e) { }
    location.reload();
  }
  var ENM = { ro: 'Romanian', en: 'English', fr: 'French', it: 'Italian', es: 'Spanish', pt: 'Portuguese', de: 'German', hu: 'Hungarian', uk: 'Ukrainian', ru: 'Russian', bg: 'Bulgarian', sr: 'Serbian', mk: 'Macedonian', pl: 'Polish', cs: 'Czech', sk: 'Slovak', hr: 'Croatian', sq: 'Albanian', el: 'Greek', hy: 'Armenian', tr: 'Turkish', crh: 'Crimean Tatar', rmy: 'Romani', rue: 'Rusyn', yi: 'Yiddish', eo: 'Esperanto', la: 'Latin', ja: 'Japanese', ko: 'Korean', zh: 'Chinese' };
  var DN = null; try { if (Intl.DisplayNames.supportedLocalesOf([I.cur().c], { localeMatcher: 'lookup' }).length) DN = new Intl.DisplayNames([I.cur().c], { type: 'language', fallback: 'none' }); } catch (e) { } /* fără suport (ex.: idiș în unele browsere) → nume englezești, nu cele din limba implicită a browserului */
  var FILEP = location.protocol === 'file:';
  var GLOBE = '<svg class="lg-gl" viewBox="0 0 24 24" width="18" height="18" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true" focusable="false"><circle cx="12" cy="12" r="9"/><path d="M3 12h18"/><path d="M12 3c2.6 2.6 3.9 5.6 3.9 9s-1.3 6.4-3.9 9c-2.6-2.6-3.9-5.6-3.9-9S9.4 5.6 12 3z"/></svg>';
  function nrm(s) { s = String(s || ''); try { s = s.normalize('NFD').replace(/[\u0300-\u036f]/g, ''); } catch (e) { } return s.toLowerCase(); }
  function exo(l) { /* numele limbii în limba interfeței (Intl.DisplayNames); dacă browserul nu o cunoaște, numele englezesc */
    if (l.c === I.cur().c) return ''; var x = ''; try { x = (DN && DN.of(l.c)) || ''; } catch (e) { }
    x = x || ENM[l.c] || ''; return nrm(x) === nrm(l.n) ? '' : x;
  }
  /* adresa aceleiași pagini în altă limbă: pagină statică → /<cod>/…; rută a aplicației (#/…) → ?lang=<cod> (păstrează ruta); altfel prima pagină a limbii */
  function langHref(code) { var h = location.hash; return (FILEP || (!STATIC && h && h !== '#' && h !== '#/')) ? location.pathname + '?lang=' + code : langUrl(code); }
  function langList() { var cur = I.cur().c, codes = I.READY.slice(); if (codes.indexOf(cur) < 0) codes.push(cur); return I.LANGS.filter(function (l) { return codes.indexOf(l.c) > -1; }); }
  function langFilter(v) { var k = nrm(String(v || '').trim()), n = 0; $$('#langList li').forEach(function (li) { var on = !k || li.firstChild.getAttribute('data-k').indexOf(k) > -1; li.hidden = !on; if (on) n++; }); $('#langNo').hidden = n > 0; }
  function openLang() {
    var cur = I.cur().c, ls = langList(), h = location.hash, dl = $('#dlgLang'), q = $('#langQ');
    $('#langList').innerHTML = ls.map(function (l) {
      var x = exo(l);
      return '<li><a href="' + esc(langHref(l.c) + h) + '" hreflang="' + l.c + '" lang="' + l.c + '"' + (l.dir === 'rtl' ? ' dir="rtl"' : '') + (l.c === cur ? ' aria-current="true"' : '') + ' data-k="' + esc(nrm([l.c, l.n, ENM[l.c], x].join(' '))) + '"><span class="ln">' + esc(l.n) + '</span><span class="lc" dir="ltr">' + l.c.toUpperCase() + (l.conf === 'low' ? ' <i class="lowc" aria-hidden="true"></i>' : '') + '</span>' + (x ? '<span class="lx" lang="' + cur + '"' + (I.cur().dir === 'rtl' ? ' dir="rtl"' : '') + '>' + esc(x) + '</span>' : '') + '</a></li>';
    }).join('');
    $('#langCnt').textContent = TX('{0} de limbi', ls.length);
    q.value = ''; langFilter('');
    var nt = dl.querySelector('.langnote'); if (nt.textContent.indexOf('◐') > -1) nt.innerHTML = esc(nt.textContent).replace(/◐/g, '<i class="lowc" aria-hidden="true"></i>'); nt.hidden = I.cur().c === 'ro' && !ls.some(function (l) { return l.conf === 'low'; });
    $('#nav').classList.remove('open'); $('#btnMenu').setAttribute('aria-expanded', 'false');
    if (!dl.open) dl.showModal();
    if (window.matchMedia && matchMedia('(pointer:fine)').matches) q.focus(); else { var a = dl.querySelector('[aria-current]'); if (a) a.scrollIntoView({ block: 'nearest' }); }
  }
  $('#langQ').addEventListener('input', function () { langFilter(this.value); });
  $('#langQ').addEventListener('keydown', function (e) { if (e.key === 'Escape') { e.preventDefault(); $('#dlgLang').close(); return; } if (e.key === 'Enter') { e.preventDefault(); var li = $$('#langList li').filter(function (x) { return !x.hidden; })[0]; if (li) li.firstChild.click(); } });
  /* lista de limbi din subsol: linkuri reale (completate la prerandare); JS le completează doar dacă lipsesc și le ține la zi cu ruta curentă */
  function lgSync() { var h = location.hash; $$('#lgFoot a').forEach(function (a) { a.setAttribute('href', langHref(a.getAttribute('hreflang')) + h); }); }
  function lgFoot() {
    var ul = $('#lgFoot'); if (!ul) return; var cur = I.cur().c;
    if (!ul.children.length) ul.innerHTML = langList().map(function (l) { return '<li><a href="#" lang="' + l.c + '" hreflang="' + l.c + '"' + (l.c === cur ? ' aria-current="true"' : '') + '>' + esc(l.n) + '</a></li>'; }).join('');
    lgSync();
  }
  addEventListener('hashchange', lgSync);
  /* bandă discretă de sugestie (fără redirecționare): doar dacă nu ai ales deja o limbă și browserul cere alta decât cea a paginii */
  function suggest() {
    try { if (localStorage.getItem('edart.lang') || localStorage.getItem('edart.lgsug')) return; } catch (e) { return; }
    var prefs = (navigator.languages && navigator.languages.length ? Array.prototype.slice.call(navigator.languages) : [navigator.language]).filter(Boolean), AL = { mo: 'ro', sh: 'hr', bs: 'hr', ji: 'yi' }, hit = null;
    for (var i = 0; i < prefs.length; i++) { var b = String(prefs[i]).toLowerCase().split('-')[0]; b = AL[b] || b; if (!I.BY[b] || I.READY.indexOf(b) < 0) continue; if (b === I.cur().c) return; hit = b; break; }
    if (!hit || $('#lgsug')) return;
    var L = I.BY[hit], txt = I.SUG[hit] || TX('Vezi site-ul în limba ta'), bar = document.createElement('div');
    bar.id = 'lgsug'; bar.className = 'noprint'; bar.setAttribute('role', 'region'); bar.setAttribute('aria-label', txt); bar.lang = hit; if (L.dir === 'rtl') bar.dir = 'rtl';
    bar.innerHTML = GLOBE + '<span>' + esc(txt) + '</span><a class="go" href="' + esc(langHref(hit) + location.hash) + '" hreflang="' + hit + '">' + esc(L.n) + '</a><button type="button" lang="' + I.cur().c + '" aria-label="' + esc(TX('Închide')) + '">×</button>';
    bar.querySelector('button').onclick = function () { save('lgsug', 1); bar.remove(); document.documentElement.classList.remove('has-sug'); };
    document.body.appendChild(bar); document.documentElement.classList.add('has-sug');
  }
  /* ---------- traducere locală, în browser (API-ul Translator al browserului: textul nu pleacă de pe dispozitiv) ---------- */
  var XL = { gen: 0, pairs: {}, P: null };
  function xlLang(t) { var d = detectLang(String(t || '').slice(0, 700), 'und'); return d && d !== 'und' ? d.split('-')[0] : ''; }
  function xlAttr(t) { var l = xlLang(t); return l ? ' lang="' + l + '"' : ''; }
  function xlChunks(t, max) { /* bucăți la limită de propoziție (maximum ~max caractere); rândurile noi rămân separate */
    var parts = t.match(/[^.!?…\n]+(?:[.!?…]+["”»)\]]*[ \t]*|$)|\n+/g) || [t], out = [], cur = '';
    parts.forEach(function (p) { if (/^\n+$/.test(p)) { if (cur) { out.push(cur); cur = ''; } out.push(p); return; } if (cur && (cur + p).length > max) { out.push(cur); cur = ''; } cur += p; });
    if (cur) out.push(cur); return out;
  }
  function xlText(tr, t) { /* traduce un text păstrând buletul de la început, spațiile și rândurile noi */
    var b = /^•\s*/.exec(t), pre = b ? b[0] : '', out = [];
    return xlChunks(t.slice(pre.length), 2400).reduce(function (p, c) {
      return p.then(function () {
        if (!/\S/.test(c)) { out.push(c); return; }
        var lead = /^\s*/.exec(c)[0], tail = /\s*$/.exec(c)[0];
        return tr.translate(c.slice(lead.length, c.length - tail.length)).then(function (r) { out.push(lead + r + tail); });
      });
    }, Promise.resolve()).then(function () { return pre + out.join(''); });
  }
  function xlGet(src, tgt, P) { /* un traducător pe pereche de limbi; descărcarea modelului se arată în stare */
    var key = src + '>' + tgt; if (XL.pairs[key]) return XL.pairs[key];
    var to = new Promise(function (_, rej) { setTimeout(function () { rej(new Error('timeout')); }, 15000); });
    var p = Promise.race([Translator.availability({ sourceLanguage: src, targetLanguage: tgt }), to]).then(function (a) {
      if (a === 'unavailable') throw new Error('unavailable');
      P.st.textContent = TX('Se pregătește traducerea…');
      return Translator.create({ sourceLanguage: src, targetLanguage: tgt, monitor: function (m) { m.addEventListener('downloadprogress', function (e) { P.st.textContent = TX('Se pregătește traducerea…') + ' ' + Math.round((e.loaded || 0) * 100) + '%'; }); } });
    });
    XL.pairs[key] = p; p.catch(function () { delete XL.pairs[key]; }); return p;
  }
  function xlApply(it, showTr, tgt) {
    it.el.textContent = showTr ? it.tr : it.orig; if (showTr || it.src) it.el.setAttribute('lang', showTr ? tgt : it.src); else it.el.removeAttribute('lang');
    if (it.auto) return;
    if (showTr && I.BY[tgt] && I.BY[tgt].dir === 'rtl') it.el.setAttribute('dir', 'rtl'); else if (it.dir0 == null) it.el.removeAttribute('dir'); else it.el.setAttribute('dir', it.dir0);
  }
  function xlRun(P, quiet) {
    if (P.busy) return;
    var tgt = I.cur().c, gen = XL.gen, todo = P.items.filter(function (it) { return it.tr == null && !it.fail && it.src && it.src !== tgt && it.el.isConnected; });
    if (!todo.length) return;
    if (!('Translator' in self)) { if (!quiet) P.st.textContent = TX('Traducerea locală nu este disponibilă pentru această limbă în browserul tău.'); return; }
    P.busy = true; P.go.disabled = true; P.tg.disabled = true; if (!quiet) P.st.textContent = TX('Se pregătește traducerea…');
    var total = todo.reduce(function (a, it) { return a + it.orig.length; }, 0) || 1, done = 0, okn = 0, na = 0, bad = 0, srcs = [];
    todo.forEach(function (it) { if (srcs.indexOf(it.src) < 0) srcs.push(it.src); });
    srcs.reduce(function (p, s) {
      return p.then(function () {
        if (gen !== XL.gen) return;
        return xlGet(s, tgt, P).then(function (tr) {
          return todo.filter(function (it) { return it.src === s; }).reduce(function (q, it) {
            return q.then(function () {
              if (gen !== XL.gen || !it.el.isConnected || bad) return;
              return xlText(tr, it.orig).then(function (r) { it.tr = r; xlApply(it, true, tgt); okn++; done += it.orig.length; P.st.textContent = TX('Se traduce… {0}%', Math.min(99, Math.round(100 * done / total))); });
            });
          }, Promise.resolve());
        }, function () { na++; todo.forEach(function (it) { if (it.src === s) it.fail = true; }); });
      }).catch(function () { bad++; });
    }, Promise.resolve()).then(function () {
      P.busy = false; P.go.disabled = false; P.tg.disabled = false; if (gen !== XL.gen) return;
      var again = okn && P.items.some(function (it) { return it.tr == null && !it.fail && it.src && it.src !== tgt && it.el.isConnected; });
      if (okn) { P.mode = 'tr'; P.ran = 1; P.go.hidden = true; P.tg.hidden = false; P.tg.textContent = TX('Arată originalul'); P.st.textContent = TX(bad ? 'Traducerea nu a reușit; textul rămâne în limba originală.' : 'Traducere automată, făcută local în browserul tău; nu se trimite nimic pe internet.'); }
      else if (!quiet) P.st.textContent = TX(bad || !na ? 'Traducerea nu a reușit; textul rămâne în limba originală.' : 'Traducerea locală nu este disponibilă pentru această limbă în browserul tău.');
      if (again) xlRun(P, true);
    });
  }
  function xlToggle(P) {
    var tgt = I.cur().c, toTr = P.mode !== 'tr'; P.mode = toTr ? 'tr' : 'orig';
    P.items.forEach(function (it) { if (it.tr != null) xlApply(it, toTr, tgt); });
    P.tg.textContent = TX(toTr ? 'Arată originalul' : 'Arată traducerea'); P.st.textContent = (toTr && !P.dict) ? TX('Traducere automată, făcută local în browserul tău; nu se trimite nimic pe internet.') : '';
    if (toTr && P.ran) xlRun(P, true);
  }
  function xlMake(after, hint, kind) { /* panou: [indiciu] [Tradu în browserul tău] [Arată originalul/traducerea] [stare] */
    var d = document.createElement('div'); d.className = 'xl'; d.setAttribute('data-notr', '');
    d.innerHTML = (hint ? '<span class="xl-h mut">' + esc(TX(hint)) + '</span>' : '') + '<button type="button" class="btn xl-go">' + esc(TX('Tradu în browserul tău')) + '</button><button type="button" class="btn xl-tg" hidden></button><span class="xl-st mut" role="status" aria-live="polite"></span>';
    after.parentNode.insertBefore(d, after.nextSibling);
    var P = { kind: kind, box: d, go: d.querySelector('.xl-go'), tg: d.querySelector('.xl-tg'), st: d.querySelector('.xl-st'), items: [], mode: 'orig', busy: false };
    P.go.onclick = function () { xlRun(P); }; P.tg.onclick = function () { xlToggle(P); };
    XL.P = P; return P;
  }
  function xlItem(el, src) { return { el: el, src: src, orig: el.textContent, tr: null, auto: el.getAttribute('dir') === 'auto', dir0: el.getAttribute('dir') }; }
  function xlArticle() { /* articol rămas în română într-o limbă fără text tradus: titlul și corpul se pot traduce local */
    var note = $('.note.artro'), rd = $('#readable'), h1 = $('main h1'); if (!note || !rd || !h1 || $('.xl')) return;
    var P = xlMake(note, '', 'art'); [h1].concat($$('#readable > *')).forEach(function (el) { if (/\S/.test(el.textContent)) P.items.push(xlItem(el, 'ro')); });
  }
  /* postările sociale: când limba are dicționar (i18n/social/<cod>.json, tradus automat cu NLLB-200), textele se afișează traduse, cu etichetă și
     butonul „Arată originalul”; restul rămân în limba originală și au butonul de traducere locală din browser */
  function socCode() { var c = I.cur().c; return I.SOCL && I.SOCL.indexOf(c) > -1 ? c : ''; }
  function socDict() { var c = socCode(); return c && SOCX.c === c && SOCX.st === 'ok' ? SOCX.d : null; }
  function socWait() { var c = socCode(); return !!c && (SOCX.c !== c || SOCX.st === 'load'); }
  function socPrep(cb, ms) { /* încarcă motorul (js/soctr.js) și dicționarul limbii curente; cb se apelează când sunt gata (sau după ms) */
    var c = socCode(), fin = false, go = function () { if (!fin) { fin = true; if (cb) cb(); } };
    if (!c || (SOCX.c === c && SOCX.st !== 'load')) { go(); return; }
    if (ms) setTimeout(go, ms);
    SOCX.w.push(go);
    if (SOCX.c === c && SOCX.st === 'load') return;
    SOCX.c = c; SOCX.st = 'load'; SOCX.d = null; SOCX.tc = null;
    var done = function (ok, d) { if (SOCX.c !== c) return; SOCX.st = ok ? 'ok' : 'fail'; SOCX.d = ok ? d : null; var w = SOCX.w; SOCX.w = []; w.forEach(function (f) { f(); }); };
    var eng = window.SOCTR ? Promise.resolve() : new Promise(function (ok, no) { var sc = document.createElement('script'); sc.src = 'js/soctr.js'; sc.async = true; sc.onload = ok; sc.onerror = no; document.head.appendChild(sc); });
    Promise.all([eng, fetch('i18n/social/' + c + '.json').then(function (r) { if (!r.ok) throw new Error('http'); return r.json(); })]).then(function (a) { done(!!window.SOCTR, a[1]); }, function () { done(false); });
  }
  function socById(id) { var a = socialItems(), m = SOCX.m; if (!m || m.n !== a.length) { m = SOCX.m = { n: a.length, o: {} }; a.forEach(function (x) { m.o[x.id] = x; }); } return m.o[id]; }
  function socFull(x, d) { /* textul întreg al postării, tradus din dicționar (păstrat în cache pe id); null dacă nicio frază nu are traducere */
    var c = SOCX.tc || (SOCX.tc = {}), k = x.id;
    if (!(k in c)) { var full = String(x.text || '').trim(), r = full && !SOCTR.SKIP.test(full) ? SOCTR.render(full, d) : null; c[k] = r && r.n ? r.text : null; }
    return c[k];
  }
  function socText(x, d, c) { /* textul postării, tradus și scurtat ca în card; null dacă nicio frază nu are traducere */
    var t = socFull(x, d); if (t == null) return null;
    var lim = /^(ja|ko|zh)$/.test(c) ? 170 : 320;
    return t.length > lim ? t.slice(0, lim).replace(/\s+\S*$/, '') + '…' : t;
  }
  function xlSocial() {
    var tgt = I.cur().c, grid = $('#infGrid') || $('#socialHome .grid'); if (!grid) return;
    var P = XL.P && XL.P.kind === 'soc' ? XL.P : null, els = $$('.soc[data-pid]', grid).filter(function (el) { return !el.getAttribute('data-xl'); });
    if (!els.length) return;
    if (socWait()) { var g0 = XL.gen; socPrep(function () { if (g0 === XL.gen) xlSocial(); }); return; } /* dicționarul se încarcă: se reia la sfârșit */
    var d = socDict(), its = els.map(function (el) {
      var it = xlItem(el, el.getAttribute('lang') || ''); el.setAttribute('data-xl', '1');
      if (d) { var x = socById(el.getAttribute('data-pid')), t = x ? socText(x, d, tgt) : null; if (t != null && t !== it.orig) { it.tr = t; it.dict = true; } }
      return it;
    });
    var left = function (it) { return it.tr == null && !it.fail && it.src && it.src !== tgt; };
    if (!P) {
      if (!its.some(function (it) { return it.dict || left(it); })) return;
      var h = $('#infGrid') ? ($('main h1 + p.mut') || $('main h1')) : $('#socialHome h2'); if (!h) return;
      P = xlMake(h, 'Postările se afișează în limba în care au fost scrise.', 'soc'); if (d) P.mode = 'tr';
    }
    its.forEach(function (it) { P.items.push(it); if (it.dict) { P.dict = true; if (P.mode === 'tr') xlApply(it, true, tgt); } });
    P.box.querySelector('.xl-h').textContent = TX(P.dict ? 'Traducere automată (NLLB-200), nerevizuită de un vorbitor nativ.' : 'Postările se afișează în limba în care au fost scrise.');
    if (P.dict) { P.tg.hidden = false; P.tg.textContent = TX(P.mode === 'tr' ? 'Arată originalul' : 'Arată traducerea'); }
    P.go.hidden = !!P.ran || !P.items.some(left) || (P.dict && !('Translator' in self));
    if (P.mode === 'tr' && P.ran) xlRun(P, true);
  }
  function xlScan() { XL.gen++; XL.P = null; xlArticle(); xlSocial(); }
  /* butonul de limbă din antet arată codul limbii („RO”); numele lui accesibil îl conține (WCAG 2.5.3), de ex. „Limba: RO” */
  function syncLangBtn() {
    var c = I.cur().c.toUpperCase(), b = $('#btnLang'), nm = TX('Limba: {0}', c);
    if (I.cur().c !== 'ro' && nm === 'Limba: ' + c) nm = TX('Limba') + ': ' + c; /* până când unitatea nouă are traducere, se compune din „Limba” (deja tradus) */
    $('#btnLangC').textContent = c; b.setAttribute('aria-label', nm); b.setAttribute('lang', I.cur().c); $('#pgLangN').textContent = I.cur().n;
  }
  syncLangBtn();
  document.addEventListener('click', function (e) {
    var t = e.target.closest && e.target.closest('#btnLang,#pgLang,#navLang'); if (t) { e.preventDefault(); openLang(); return; }
    var la = e.target.closest && e.target.closest('#langList a[hreflang],#lgFoot a[hreflang],#lgsug a[hreflang]');
    if (la && !(e.button || e.ctrlKey || e.metaKey || e.shiftKey || e.altKey)) { e.preventDefault(); setLang(la.getAttribute('hreflang')); return; }
    var lr = e.target.closest && e.target.closest('a[data-lgro]'); if (lr && !(e.button || e.ctrlKey || e.metaKey || e.shiftKey || e.altKey)) { e.preventDefault(); setLang('ro'); return; }
    if (STATIC) { var a = e.target.closest && e.target.closest('a[href^="#/"],a[href^="/#/"]'); if (a) save('lang', I.cur().c); }
  }, true);
  applyPrefs(); syncCart(); lgFoot();
  if (document.body.dataset.static) { renderNav('#/' + (location.pathname.split('/')[1] || '').replace(/^articole?$/, 'blog').replace(/^lucrare$/, 'portofoliu')); if (document.documentElement.hasAttribute('data-nf')) { try { nfLocalize(); } catch (e) { console.warn('artED: traducerea paginii 404 a eșuat', e); } } try { bindPage(); } catch (e) { console.warn('artED: bindPage() a eșuat pe pagina statică', e); } try { xlScan(); } catch (e) { console.warn('artED: xlScan() a eșuat pe pagina statică', e); } } else route();
  setTimeout(suggest, 700);
});

/* aranjare: panoul de cumpărare stă mereu deasupra barei de control, indiferent de câte rânduri are */
(function(){function fix(){var o=document.querySelector('.viewer.ss');if(!o)return;var bar=o.querySelector('.ssbar');if(!bar)return;o.style.setProperty('--barh',bar.offsetHeight+'px');var by=o.querySelector('.ssbuy');o.style.setProperty('--buyh',by&&by.offsetHeight?by.offsetHeight+'px':'0px')}
window.addEventListener('resize',fix);window.addEventListener('orientationchange',fix);
new MutationObserver(function(){requestAnimationFrame(fix)}).observe(document.body,{childList:true,subtree:true});
setInterval(fix,700)})();

/* sloganul din antet: pe două rânduri, primul cuvânt singur (în toate limbile cu spații; ro e imagine). Înainte de orice traducere a DOM-ului rândul se
   desface la loc (textul trebuie să fie identic cu cel din dicționar), iar după traducere se reface. */
(function () {
  var sm = document.querySelector('.brand small'); if (!sm) return;
  function unsplit() {
    if (!sm.querySelector('span')) return; var parts = [];
    for (var k = 0; k < sm.childNodes.length; k++) { var c = sm.childNodes[k], t = ''; for (var m = 0; m < c.childNodes.length; m++) t += c.childNodes[m].nodeName === 'BR' ? ' ' : c.childNodes[m].textContent; parts.push(c.nodeType === 1 ? t : c.textContent); }
    sm.textContent = parts.join(' ').replace(/\s+/g, ' ').trim();
  }
  /* ca la imaginea din română: cuvintele dinaintea ultimului pe două rânduri, mici; ultimul cuvânt (arta) mare */
  function split() {
    if (sm.querySelector('span') || document.documentElement.lang === 'ro') return;
    var t = (sm.textContent || '').trim(), w = t.split(/\s+/);
    if (w.length < 2 || /[\u3000-\u9fff\uac00-\ud7af\uff00-\uffef]/.test(t)) return;
    var last = w.pop(), h = Math.ceil(w.length / 2), a = document.createElement('span'), b = document.createElement('span'); a.className = 'sh'; b.className = 'sa';
    a.append(w.slice(0, h).join(' ')); if (w.length > h) { a.append(document.createElement('br')); a.append(w.slice(h).join(' ')); }
    b.textContent = last; sm.textContent = ''; sm.append(a, b);
  }
  var II = window.I18N; if (II && II.tDOM) { var t0 = II.tDOM; II.tDOM = function () { unsplit(); var r = t0.apply(this, arguments); split(); return r; }; }
  split();
})();
