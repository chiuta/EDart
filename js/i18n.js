/* artED — traduceri la rulare (interfață + conținut) în 27 de limbi.
   Textul sursă este cel românesc. Cheia unei traduceri = hash(text românesc normalizat);
   numerele devin {0},{1}…, etichetele inline (<a>, <b>…) devin <1>…</1>.
   Același fișier rulează în browser, în prerandare (Node) și în uneltele de control. */
(function (g, f) { var a = f(g); if (typeof module === 'object' && module.exports) module.exports = a; else g.I18N = a; })(typeof self !== 'undefined' ? self : this, function (G) {
  'use strict';
  /* cod, denumire proprie, direcție, locale pentru numere, voce (TTS), og:locale, încredere */
  var LANGS = [
    ['ro', 'Română', 'ltr', 'ro-RO', 'ro-RO', 'ro_RO', 'high'],
    ['en', 'English', 'ltr', 'en-GB', 'en-GB', 'en_GB', 'high'],
    ['fr', 'Français', 'ltr', 'fr-FR', 'fr-FR', 'fr_FR', 'high'],
    ['it', 'Italiano', 'ltr', 'it-IT', 'it-IT', 'it_IT', 'high'],
    ['es', 'Español', 'ltr', 'es-ES', 'es-ES', 'es_ES', 'high'],
    ['pt', 'Português', 'ltr', 'pt-PT', 'pt-PT', 'pt_PT', 'high'],
    ['de', 'Deutsch', 'ltr', 'de-DE', 'de-DE', 'de_DE', 'high'],
    ['hu', 'Magyar', 'ltr', 'hu-HU', 'hu-HU', 'hu_HU', 'high'],
    ['uk', 'Українська', 'ltr', 'uk-UA', 'uk-UA', 'uk_UA', 'high'],
    ['ru', 'Русский', 'ltr', 'ru-RU', 'ru-RU', 'ru_RU', 'high'],
    ['bg', 'Български', 'ltr', 'bg-BG', 'bg-BG', 'bg_BG', 'high'],
    ['sr', 'Српски', 'ltr', 'sr-Cyrl-RS', 'sr-RS', 'sr_RS', 'high'],
    ['mk', 'Македонски', 'ltr', 'mk-MK', 'mk-MK', 'mk_MK', 'medium'],
    ['pl', 'Polski', 'ltr', 'pl-PL', 'pl-PL', 'pl_PL', 'high'],
    ['cs', 'Čeština', 'ltr', 'cs-CZ', 'cs-CZ', 'cs_CZ', 'high'],
    ['sk', 'Slovenčina', 'ltr', 'sk-SK', 'sk-SK', 'sk_SK', 'high'],
    ['hr', 'Hrvatski', 'ltr', 'hr-HR', 'hr-HR', 'hr_HR', 'high'],
    ['sq', 'Shqip', 'ltr', 'sq-AL', 'sq-AL', 'sq_AL', 'medium'],
    ['el', 'Ελληνικά', 'ltr', 'el-GR', 'el-GR', 'el_GR', 'high'],
    ['hy', 'Հայերեն', 'ltr', 'hy-AM', 'hy-AM', 'hy_AM', 'medium'],
    ['tr', 'Türkçe', 'ltr', 'tr-TR', 'tr-TR', 'tr_TR', 'high'],
    ['crh', 'Qırımtatarca', 'ltr', 'tr-TR', 'tr-TR', 'tr_TR', 'low'],
    ['rmy', 'Romani čhib', 'ltr', 'ro-RO', 'ro-RO', 'ro_RO', 'low'],
    ['rue', 'Русиньскый язык', 'ltr', 'uk-UA', 'uk-UA', 'uk_UA', 'low'],
    ['yi', 'ייִדיש', 'rtl', 'en-GB', 'he-IL', 'yi_DE', 'low'],
    ['eo', 'Esperanto', 'ltr', 'eo', 'it-IT', 'eo_EO', 'medium'],
    ['la', 'Latina', 'ltr', 'it-IT', 'it-IT', 'la_VA', 'medium'],
    ['ja', '日本語', 'ltr', 'ja-JP', 'ja-JP', 'ja_JP', 'high'],
    ['ko', '한국어', 'ltr', 'ko-KR', 'ko-KR', 'ko_KR', 'high'],
    ['zh', '中文', 'ltr', 'zh-CN', 'zh-CN', 'zh_CN', 'high']
  ].map(function (a) { return { c: a[0], n: a[1], dir: a[2], loc: a[3], sp: a[4], og: a[5], conf: a[6], hb: true }; });
  /* eticheta BCP-47 pentru <html lang> și hreflang: chineza și sârba cer subetichetă de scriere (căile URL rămân /zh/, /sr/) */
  var TAGS = { zh: 'zh-Hans', sr: 'sr-Cyrl' };
  LANGS.forEach(function (l) { l.tag = TAGS[l.c] || l.c; });
  var BY = {}; LANGS.forEach(function (l) { BY[l.c] = l; });

  var VQ = ''; try { var cs = G.document && G.document.currentScript; var mq = cs && /\?v=[^"&#]+/.exec(cs.src); VQ = mq ? mq[0] : ''; } catch (e) { }

  /* ---------- hash (cyrb53) ---------- */
  function h53(s) { var h1 = 0xdeadbeef, h2 = 0x41c6ce57, c, i; for (i = 0; i < s.length; i++) { c = s.charCodeAt(i); h1 = Math.imul(h1 ^ c, 2654435761); h2 = Math.imul(h2 ^ c, 1597334677); } h1 = Math.imul(h1 ^ (h1 >>> 16), 2246822507) ^ Math.imul(h2 ^ (h2 >>> 13), 3266489909); h2 = Math.imul(h2 ^ (h2 >>> 16), 2246822507) ^ Math.imul(h1 ^ (h1 >>> 13), 3266489909); return 4294967296 * (2097151 & h2) + (h1 >>> 0); }
  function hk(s) { return h53(s).toString(36); }

  /* ---------- entități ---------- */
  var ENT = { amp: '&', lt: '<', gt: '>', quot: '"', apos: "'", nbsp: '\u00a0', hellip: '…', middot: '·', mdash: '—', ndash: '–', laquo: '«', raquo: '»', copy: '©', times: '×', rarr: '→', larr: '←' };
  function dec(s) { return s.indexOf('&') < 0 ? s : s.replace(/&(#x[0-9a-f]+|#\d+|[a-z]+);/gi, function (m, e) { if (e.charAt(0) === '#') { var n = e.charAt(1).toLowerCase() === 'x' ? parseInt(e.slice(2), 16) : parseInt(e.slice(1), 10); return n ? String.fromCodePoint(n) : m; } var v = ENT[e.toLowerCase()]; return v == null ? m : v; }); }
  function encT(s) { return s.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;'); }
  function encA(s) { return encT(s).replace(/"/g, '&quot;'); }

  /* ---------- reguli ---------- */
  var INLINE = { a: 1, abbr: 1, b: 1, bdi: 1, bdo: 1, cite: 1, code: 1, data: 1, del: 1, dfn: 1, em: 1, i: 1, ins: 1, kbd: 1, mark: 1, q: 1, s: 1, samp: 1, small: 1, span: 1, strong: 1, sub: 1, sup: 1, time: 1, u: 1, 'var': 1, img: 1, wbr: 1 };
  var VOID = { img: 1, wbr: 1 }, VOIDALL = /^(area|base|br|col|embed|hr|img|input|link|meta|param|source|track|wbr)$/;
  var RAW = { script: 1, style: 1, textarea: 1, template: 1 };
  var ATTR = { 'aria-label': 1, title: 1, placeholder: 1, alt: 1, 'aria-description': 1 };
  var METAC = { description: 1, 'og:title': 1, 'og:description': 1, 'og:image:alt': 1, 'og:site_name': 0, 'twitter:title': 1, 'twitter:description': 1, 'twitter:image:alt': 1 };
  /* nume proprii / unități universale: nu se traduc și nu se cer */
  var STRIP = /[\w.+-]+@[\w-]+(?:\.[\w-]+)+|https?:\/\/\S+|artED|Eugen Demetercă|Facebook|Instagram|YouTube|WhatsApp|Telegram|Pinterest|LinkedIn|Threads|Bluesky|Mastodon|Messenger|edart\.ro|fediverse\.ro|Lighthouse|Apache|Verdana|SpaceFest|National Geographic|\b(?:HTTPS?|CSP|LCP|FCP|CLS|TTFB|KiB|MB|ms|cm|mm|px|RON|XL)\b/gi;
  var HASTXT = /(^|[^\p{L}])(\p{L}{3,}|\p{Ll}\p{L}|\p{Lu}\p{Ll})(?![\p{L}])/u;
  var NUM = /(?<![A-Za-z0-9]|\d[.,]|[A-Za-z]-)\d+(?:[.,]\d+)*/g;
  var SEP = /( · | — | \/ )/;

  /* ---------- stare ---------- */
  var READY = ['ro', 'en', 'fr', 'it', 'es', 'pt', 'de', 'hu', 'uk', 'ru', 'bg', 'sr', 'mk', 'pl', 'cs', 'sk', 'hr', 'sq', 'el', 'hy', 'tr', 'crh', 'rmy', 'rue', 'yi', 'eo', 'la', 'ja', 'ko', 'zh'];
  /* limbile cu textul articolelor lungi tradus (≥97%); pentru celelalte, articolele rămân în română cu o notă */
  var ARTL = ['ro', 'en', 'fr', 'it', 'es', 'pt', 'de', 'hu', 'uk', 'ru', 'bg', 'sr', 'mk', 'pl', 'cs', 'sk', 'hr', 'sq', 'el', 'hy', 'tr', 'crh', 'rmy', 'rue', 'yi', 'eo', 'la', 'ja', 'ko', 'zh'];
  var ARTM = ['mk', 'sq', 'hy', 'crh', 'yi']; /* limbi cu articole traduse automat (NLLB-200 + completări), cu notă vizibilă; actualizat de tools/i18n-build.mjs --ready */
  var SOCL = ['ro', 'en', 'fr', 'it', 'es', 'pt', 'de', 'hu', 'uk', 'ru', 'bg', 'sr', 'mk', 'pl', 'cs', 'sk', 'hr', 'sq', 'el', 'hy', 'tr', 'crh', 'yi', 'eo', 'ja', 'ko', 'zh']; /* limbi cu postările sociale traduse automat (NLLB-200), din i18n/social/<cod>.json; actualizat de tools/i18n-build.mjs --ready */
  /* „Vezi site-ul în limba ta”, în fiecare limbă: textul benzii de sugestie, scris în limba țintă (generat de tools/i18n-build.mjs --ready) */
  var SUG = {"ro":"Vezi site-ul în limba ta","en":"View this site in your language","fr":"Voir le site dans votre langue","it":"Vedi il sito nella tua lingua","es":"Ver el sitio en tu idioma","pt":"Ver o site no seu idioma","de":"Diese Website in Ihrer Sprache ansehen","hu":"Az oldal megtekintése az Ön nyelvén","uk":"Переглянути сайт вашою мовою","ru":"Смотреть сайт на вашем языке","bg":"Вижте сайта на вашия език","sr":"Погледајте сајт на вашем језику","mk":"Погледнете ја страницата на вашиот јазик","pl":"Zobacz witrynę w Twoim języku","cs":"Zobrazit web ve vašem jazyce","sk":"Zobraziť web vo vašom jazyku","hr":"Pogledajte stranicu na svom jeziku","sq":"Shiheni sajtin në gjuhën tuaj","el":"Δείτε τον ιστότοπο στη γλώσσα σας","hy":"Դիտեք կայքը ձեր լեզվով","tr":"Siteyi kendi dilinizde görüntüleyin","crh":"Saytnı tiliñizde köriñiz","rmy":"Dikh o sajto ande tumari čhib","rue":"Зобачьте сторінку у вашім языку","yi":"זעט דעם סײַט אין אײַער שפּראַך","eo":"Rigardu la retejon en via lingvo","la":"Paginam tua lingua vide","ja":"お使いの言語でこのサイトを見る","ko":"내 언어로 사이트 보기","zh":"用你的语言查看本站"};
  var S = { L: LANGS[0], dict: null, dicts: {}, rec: G.__I18N_REC ? {} : null };
  if (G.__I18N_REC) G.__I18N_REC = S.rec;
  function dictOf(c) { return S.dicts[c] || (G.EDART_I18N && G.EDART_I18N[c]) || null; }
  function use(code, dict) { S.L = BY[code] || LANGS[0]; if (dict) S.dicts[S.L.c] = dict; S.dict = S.L.c === 'ro' ? null : dictOf(S.L.c); return S.L; }
  function add(code, dict) { S.dicts[code] = dict; if (S.L.c === code) S.dict = dict; }
  function active() { return !!S.rec || !!S.dict; }

  /* ---------- numere ---------- */
  var nf = {};
  function fmtN(v, frac) { var k = S.L.loc + '|' + frac; if (!nf[k]) { try { nf[k] = new Intl.NumberFormat(S.L.loc, { maximumFractionDigits: frac }); } catch (e) { nf[k] = new Intl.NumberFormat('en-GB', { maximumFractionDigits: frac }); } } return nf[k].format(v); }
  function fmtNum(s) {
    if (S.L.c === 'ro') return s;
    if (/^\d{1,3}(\.\d{3})+$/.test(s)) return fmtN(parseInt(s.replace(/\./g, ''), 10), 0);
    if (/^\d+,\d+$/.test(s)) return fmtN(parseFloat(s.replace(',', '.')), s.length - s.indexOf(',') - 1);
    return s;
  }
  function num(v) { return typeof v === 'number' ? (S.L.c === 'ro' ? v.toLocaleString('ro-RO') : fmtN(v, 6)) : String(v); }

  /* ---------- chei ---------- */
  function normText(raw) { /* text simplu decodat -> {key, nums} */
    var nums = []; var k = raw.replace(NUM, function (m) { nums.push(m); return '{' + (nums.length - 1) + '}'; }).replace(/[ \t\r\n\f]+/g, ' ');
    return { key: k, nums: nums };
  }
  function worth(key) { return HASTXT.test(key.replace(/<\/?\d+\/?>|\{\d+\}/g, ' ').replace(STRIP, ' ')); }
  function tagsOk(key, tr) {
    var a = key.match(/<\/?\d+\/?>/g), b = tr.match(/<\/?\d+\/?>/g);
    if (!a && !b) return true; if (!a || !b || a.length !== b.length) return false;
    a = a.slice().sort().join(); b = b.slice().sort().join(); return a === b;
  }
  function look(key) {
    var id = hk(key), v = S.dict ? S.dict[id] : undefined;
    if (S.rec) { var r = S.rec[id] || (S.rec[id] = { k: key, n: 0, f: v != null }); r.n++; }
    return v;
  }
  /* completează o traducere cu numerele și etichetele reale; ieșire HTML (esc=true) sau text simplu */
  function fill(tr, nums, tags, html) {
    var out = '', last = 0, re = /<(\/?)(\d+)(\/?)>|\{(\d+)\}/g, m;
    while ((m = re.exec(tr))) {
      var lit = tr.slice(last, m.index); out += html ? encT(lit) : lit; last = m.index + m[0].length;
      if (m[2]) out += tags ? (tags[m[1] ? 'c' : 'o'][+m[2]] || '') : ''; else { var n = nums[+m[4]]; out += n == null ? m[0] : fmtNum(n); }
    }
    var tail = tr.slice(last); return out + (html ? encT(tail) : tail);
  }
  /* text simplu (fără etichete) -> traducere text simplu sau null */
  function trPlain(raw, decoded) {
    var t = decoded ? raw : dec(raw);
    if (t.length <= 110 && SEP.test(t)) { /* liste scurte: „A · B · C”, „A — B”, „A / B” se traduc pe bucăți */
      var parts = t.split(SEP), any = false, out = parts.map(function (p, i) {
        if (i % 2) return p; var r = trPlainOne(p); if (r != null) { any = true; return r; } return p;
      }).join('');
      return any ? out : null;
    }
    return trPlainOne(t);
  }
  function trPlainOne(t) {
    var m = /^(\s*)([\s\S]*?)(\s*)$/.exec(t); if (!m[2]) return null;
    var nt = normText(m[2]); if (!worth(nt.key)) return null;
    var v = look(nt.key); if (v == null) return null;
    return m[1] + fill(v, nt.nums, null, false) + m[3];
  }
  /* T('text') / T('Text cu {0}', 12): traducere text simplu (pentru textContent, atribute, mesaje) */
  function T(s) {
    var a = arguments.length > 1 ? Array.prototype.slice.call(arguments, 1) : null;
    if (a) {
      var key = String(s).replace(/[ \t\r\n\f]+/g, ' '), v = active() ? look(key) : null, t = v == null ? s : v;
      return String(t).replace(/\{(\d+)\}/g, function (m, i) { return a[+i] == null ? m : num(a[+i]); });
    }
    if (!active()) return s; var r = trPlain(String(s), true); return r == null ? s : r;
  }

  /* ---------- HTML ---------- */
  var TOK = /<!--[\s\S]*?-->|<![^>]*>|<\/?([A-Za-z][A-Za-z0-9:-]*)(?:"[^"]*"|'[^']*'|[^'">])*>|[^<]+|</g;
  var ATT = /(\s)([A-Za-z_:][-\w:.]*)(\s*=\s*)(?:"([^"]*)"|'([^']*)')/g;
  function trAttrs(tag, name) {
    if (tag.indexOf('=') < 0) return tag;
    var meta = name === 'meta' ? (/\s(?:name|property)\s*=\s*"([^"]*)"/.exec(tag) || [])[1] : null;
    return tag.replace(ATT, function (m, sp, an, eq, v1, v2) {
      var al = an.toLowerCase(); if (!(ATTR[al] || (meta && al === 'content' && METAC[meta]))) return m;
      var v = v1 != null ? v1 : v2, r = trPlain(v); if (r == null) return m;
      return sp + an + eq + '"' + encA(r) + '"';
    });
  }
  function plan(buf) {
    var st = [], mate = {}, i;
    for (i = 0; i < buf.length; i++) { var b = buf[i]; if (b.t === 'open') st.push(i); else if (b.t === 'close') { if (!st.length) return null; var o = st.pop(); mate[o] = i; mate[i] = o; } }
    if (st.length) return null;
    var a = 0, z = buf.length - 1, lead = '', trail = '';
    for (; ;) {
      while (a <= z && buf[a].t === 'text' && !/\S/.test(buf[a].v)) { lead += buf[a].v; a++; }
      while (z >= a && buf[z].t === 'text' && !/\S/.test(buf[z].v)) { trail = buf[z].v + trail; z--; }
      if (a < z && buf[a].t === 'open' && mate[a] === z) { lead += buf[a].v; trail = buf[z].v + trail; a++; z--; } else break;
    }
    if (a > z) return null;
    var items = buf.slice(a, z + 1), tags = { o: {}, c: {} }, stk = [], n = 0, parts = [], nums = [], hasTag = false;
    items.forEach(function (it) {
      if (it.t === 'text') parts.push(dec(it.v).replace(NUM, function (m) { nums.push(m); return '{' + (nums.length - 1) + '}'; }));
      else { hasTag = true; if (it.t === 'open') { n++; stk.push(n); tags.o[n] = it.v; parts.push('<' + n + '>'); } else if (it.t === 'close') { var k = stk.pop(); tags.c[k] = it.v; parts.push('</' + k + '>'); } else { n++; tags.o[n] = it.v; parts.push('<' + n + '/>'); } }
    });
    var s = parts.join(''), m = /^(\s*)([\s\S]*?)(\s*)$/.exec(s);
    return { lead: lead + m[1], trail: m[3] + trail, key: m[2].replace(/[ \t\r\n\f]+/g, ' '), nums: nums, tags: tags, hasTag: hasTag, items: items };
  }
  /* împarte un șir de text+etichete inline în unități: două elemente inline lipite (fără text cu litere între ele) sunt unități separate */
  function runsOf(buf) {
    var pieces = [], i = 0, d = 0, cur = null;
    for (; i < buf.length; i++) {
      var b = buf[i];
      if (b.t === 'text') { if (d === 0) pieces.push({ el: false, tok: [b], L: /\p{L}/u.test(b.v) }); else cur.tok.push(b); }
      else if (b.t === 'open') { if (d === 0) { cur = { el: true, tok: [] }; pieces.push(cur); } cur.tok.push(b); d++; }
      else if (b.t === 'close') { if (d === 0) return null; cur.tok.push(b); d--; }
      else { if (d === 0) pieces.push({ el: true, tok: [b] }); else cur.tok.push(b); }
    }
    if (d) return null;
    var runs = [], run = [], last = null;
    pieces.forEach(function (p) {
      if (p.el) { if (run.length && last === 'el') { runs.push(run); run = []; } run = run.concat(p.tok); last = 'el'; }
      else { run = run.concat(p.tok); if (p.L) last = 'txt'; }
    });
    if (run.length) runs.push(run);
    return runs;
  }
  function flushRun(buf, out) {
    var raw = buf.map(function (b) { return b.v; }).join('');
    if (!buf.some(function (b) { return b.t === 'text' && /\S/.test(b.v); })) { out.push(raw); return; }
    var p = plan(buf); if (!p) { out.push(raw); return; }
    var res = null;
    if (!p.hasTag) {
      var txt = p.items.map(function (i) { return i.v; }).join('').replace(/^\s+|\s+$/g, ''), r = trPlain(txt);
      if (r != null) res = encT(r);
    } else if (worth(p.key)) {
      var v = look(p.key);
      if (v != null && tagsOk(p.key, v)) res = fill(v, p.nums, p.tags, true);
    }
    out.push(res == null ? raw : p.lead + res + p.trail);
  }
  function flush(buf, out) {
    if (!buf.length) return;
    var runs = runsOf(buf);
    if (!runs) { out.push(buf.map(function (b) { return b.v; }).join('')); return; }
    runs.forEach(function (r) { flushRun(r, out); });
  }
  function H(html) {
    if (!active() || !html) return html;
    var re = new RegExp(TOK.source, 'g'), m, out = [], buf = [], skip = null;
    var skipEl = null, skipD = 0;
    while ((m = re.exec(html))) {
      var tok = m[0], name = m[1] ? m[1].toLowerCase() : null;
      if (skip) { out.push(tok); if (name === skip && tok.charAt(1) === '/') skip = null; continue; }
      if (skipEl) { out.push(tok); if (name === skipEl) { if (tok.charAt(1) === '/') { if (--skipD === 0) skipEl = null; } else if (!/\/>$/.test(tok) && !VOIDALL.test(name)) skipD++; } continue; }
      if (name && tok.charAt(1) !== '/' && /\s(?:data-notr|translate="no")(?=[\s=>\/])/.test(tok)) { /* conținut care nu se traduce (ex. textul postărilor) */
        flush(buf, out); buf = []; out.push(tok);
        if (!VOIDALL.test(name) && !/\/>$/.test(tok)) { skipEl = name; skipD = 1; }
        continue;
      }
      if (tok.charAt(0) !== '<' || !name) { if (tok.charAt(1) === '!') { flush(buf, out); buf = []; out.push(tok); } else if (tok.indexOf(' › ') > -1) { /* firimituri de pâine: fiecare segment e o unitate separată */
          tok.split(/( › )/).forEach(function (seg, i) { if (i % 2) { flush(buf, out); buf = []; out.push(seg); } else if (seg) buf.push({ t: 'text', v: seg }); });
        } else buf.push({ t: 'text', v: tok }); continue; }
      var closing = tok.charAt(1) === '/';
      if (INLINE[name]) {
        var tt = closing ? 'close' : (VOID[name] || /\/>$/.test(tok)) ? 'void' : 'open';
        buf.push({ t: tt, v: closing ? tok : trAttrs(tok, name), n: name });
      } else {
        flush(buf, out); buf = []; out.push(closing ? tok : trAttrs(tok, name));
        if (RAW[name] && !closing && !/\/>$/.test(tok)) skip = name;
      }
    }
    flush(buf, out); return out.join('');
  }

  /* ---------- DOM (doar pentru elementele fixe din index.html) ---------- */
  function tDOM(el) {
    if (!active() || !el) return; var d = el.ownerDocument, n, w;
    var all = el.nodeType === 1 ? [el].concat(Array.prototype.slice.call(el.querySelectorAll('*'))) : [];
    all.forEach(function (e) {
      if (e.closest && e.closest('[data-notr],script,style,textarea')) return;
      for (var an in ATTR) if (e.hasAttribute && e.hasAttribute(an)) { var r = trPlain(e.getAttribute(an), true); if (r != null) e.setAttribute(an, r); }
    });
    w = d.createTreeWalker(el, 4, { acceptNode: function (x) { var p = x.parentNode; return p && p.closest && p.closest('[data-notr],script,style,textarea,noscript') ? 2 : 1; } });
    var nodes = []; while ((n = w.nextNode())) nodes.push(n);
    nodes.forEach(function (x) { var t = x.data; if (!/\S/.test(t)) return; var r = trPlain(t, true); if (r != null && r !== t) x.data = r; });
  }

  /* ---------- încărcare dicționar în browser ---------- */
  function load(code, cb) {
    if (code === 'ro' || dictOf(code)) { use(code); cb && cb(true); return; }
    var jb = G.document && G.document.getElementById && G.document.getElementById('i18n-' + code); /* varianta single-file: dicționarul e încorporat */
    if (jb) { try { use(code, JSON.parse(jb.textContent)); cb && cb(true); return; } catch (e) { } }
    var s = G.document.createElement('script'); s.src = 'i18n/' + code + '.js' + VQ; s.async = true;
    s.onload = function () { use(code); cb && cb(!!dictOf(code)); }; s.onerror = function () { use('ro'); cb && cb(false); };
    G.document.head.appendChild(s);
  }
  /* pornire: limba paginii (setată de pre.js sau de prerandare) → dicționar → aplicația */
  function boot(fn) {
    var d = G.document, code = (d.documentElement.getAttribute('lang') || 'ro').split('-')[0]; if (!BY[code]) { code = 'ro'; d.documentElement.setAttribute('lang', 'ro'); d.documentElement.removeAttribute('dir'); } else d.documentElement.setAttribute('lang', BY[code].tag);
    load(code, function (ok) { if (!ok && code !== 'ro') { d.documentElement.setAttribute('lang', 'ro'); d.documentElement.removeAttribute('dir'); } fn(); });
  }
  function cur() { return S.L; }
  function detect(list) { /* prima limbă acceptată din navigator.languages */
    for (var i = 0; i < (list || []).length; i++) { var c = String(list[i]).toLowerCase().split('-')[0]; if (c === 'nb' || c === 'nn') c = 'no'; if (c === 'sh') c = 'hr'; if (c === 'iw') c = 'he'; if (c === 'ji') c = 'yi'; if (BY[c]) return c; }
    return null;
  }
  return { LANGS: LANGS, BY: BY, READY: READY, ARTL: ARTL, ARTM: ARTM, SOCL: SOCL, SUG: SUG, use: use, add: add, load: load, boot: boot, cur: cur, detect: detect, H: H, T: T, tDOM: tDOM, hk: hk, normText: normText, plan: plan, worth: worth, num: num, fmtNum: fmtNum, dec: dec, encT: encT, encA: encA, state: S, active: active, VQ: VQ, TOK: TOK, INLINE: INLINE, RAW: RAW };
});
