/* artED — traducerea textelor din postările sociale (Facebook / Instagram / YouTube), pe fraze.
   Textul unei postări se împarte în părți: literale (spații, rânduri noi, hashtag-uri, mențiuni, adrese, emoji la capete)
   și unități traductibile (o frază, cu elementele protejate din interior înlocuite prin {0}, {1}…).
   Cheia unei unități = hash(fraza sursă normalizată), aceeași funcție ca în js/i18n.js.
   Același fișier rulează în browser și în unealta de construire (tools/social-units.mjs, Node). */
(function (g, f) { var a = f(g); if (typeof module === 'object' && module.exports) module.exports = a; else g.SOCTR = a; })(typeof self !== 'undefined' ? self : this, function (G) {
  'use strict';
  var HK = null;
  function hk(s) { if (!HK) HK = (typeof require === 'function' && typeof module === 'object') ? require('./i18n.js').hk : G.I18N.hk; return HK(s); }

  /* elemente protejate din interiorul frazelor: adrese, e-mail, #hashtag, @mențiune, emoji (cu modificatori / ZWJ / steaguri) */
  var TOK = /(https?:\/\/[^\s<>"')\]]+|www\.[^\s<>"')\]]+|[\w.+-]+@[\w-]+(?:\.[\w-]+)+|#[\p{L}\p{N}_]+|@[\w.]*\w|\p{Regional_Indicator}{2}|[\p{Extended_Pictographic}\u2600-\u27BF\u2B50\u2B55\u231A-\u23FF](?:\uFE0F|[\u{1F3FB}-\u{1F3FF}]|\u200D[\p{Extended_Pictographic}])*\uFE0F?)/gu;
  var SENT = /(?<=[.!?…]+["'”»’)\]]*)[ \t]+(?=[\p{Lu}\p{N}"“«„(\[¡¿#@\p{Extended_Pictographic}])/u;
  var HASLET = /\p{L}/u, NOLET = /^[^\p{L}]*$/u, SKIP = /Vezi mai mult|See more|https?:\/\/\S*\.\.\./;

  /* împarte textul într-o listă de părți: {l:'literal'} sau {u:'frază cu {0}', t:['#tag', …], p:'prefix literal', q:'sufix literal'} */
  function segs(text) {
    var out = [], lines = String(text == null ? '' : text).replace(/\r\n?/g, '\n').split(/(\n+)/);
    for (var i = 0; i < lines.length; i++) {
      var ln = lines[i]; if (!ln) continue;
      if (/^\n+$/.test(ln)) { out.push({ l: ln }); continue; }
      var sents = ln.split(SENT), seps = ln.match(new RegExp(SENT.source, 'gu')) || [];
      for (var j = 0; j < sents.length; j++) {
        unit(sents[j], out);
        if (j < seps.length) out.push({ l: seps[j] });
      }
    }
    return out;
  }
  function tkind(z) { var c = z.s; if (/^(https?:|www\.)/.test(c)) return 'url'; if (c.charAt(0) === '#') return 'tag'; if (c.indexOf('@') > -1) return 'men'; return 'emo'; }
  function unit(s, out) {
    if (!s) return;
    var parts = s.split(TOK); /* impar = text, par = element protejat (grup de captură) */
    var items = []; for (var i = 0; i < parts.length; i++) { if (parts[i] === '' || parts[i] == null) continue; items.push((i % 2) ? { k: 'x', s: parts[i], d: tkind({ s: parts[i] }) } : { k: 't', s: parts[i] }); }
    var a = 0, b = items.length;
    /* început: se desprind doar emoji și semnele fără litere (un #hashtag sau @mențiune de la început face parte din frază) */
    while (a < b && ((items[a].k === 'x' && items[a].d === 'emo') || (items[a].k === 't' && NOLET.test(items[a].s)))) a++;
    /* sfârșit: coada de emoji / #hashtag / adrese se desprinde dacă fraza se încheie singură, dacă are emoji sau ≥2 elemente */
    var bt = b; while (bt > a && ((items[bt - 1].k === 'x' && items[bt - 1].d !== 'men') || (items[bt - 1].k === 't' && NOLET.test(items[bt - 1].s)))) bt--;
    if (bt < b) {
      var ntok = 0, emo = false; for (var q = bt; q < b; q++) if (items[q].k === 'x') { ntok++; if (items[q].d === 'emo') emo = true; }
      var ct = ''; for (var r = bt - 1; r >= a; r--) if (items[r].k === 't') { ct = items[r].s; break; }
      if (!(emo || ntok >= 2 || /[.!?…:)"”»]\s*$/.test(ct))) bt = b;
    }
    if (a >= bt) { out.push({ l: s }); return; }
    var pre = items.slice(0, a).map(function (z) { return z.s; }).join(''), core = items.slice(a, bt), post = items.slice(bt).map(function (z) { return z.s; }).join('');
    var tok = [], u = '';
    core.forEach(function (z) { if (z.k === 'x') { u += '{' + tok.length + '}'; tok.push(z.s); } else u += z.s; });
    var m1 = /^\s+/.exec(u), m2 = /\s+$/.exec(u); if (m1) { pre += m1[0]; u = u.slice(m1[0].length); } if (m2) { post = m2[0] + post; u = u.slice(0, u.length - m2[0].length); }
    var bare = u.replace(/\{\d+\}/g, ' ');
    if (!HASLET.test(bare) || bare.replace(/[^\p{L}]/gu, '').length < 2) { out.push({ l: s }); return; }
    if (pre) out.push({ l: pre });
    out.push({ u: u.replace(/[ \t]+/g, ' '), t: tok });
    if (post) out.push({ l: post });
  }
  function key(u) { return hk(u); }
  var PH = /\{\s*(\d+)\s*\}/g;
  function phs(s) { return (s.match(/\{\d+\}/g) || []).slice().sort().join(); }
  function fill(tr, tok) { return tr.replace(PH, function (m, d) { return tok[+d] != null ? tok[+d] : m; }); }

  /* traduce un text cu dicționarul d (cheie → frază tradusă cu {n}); întoarce {text, n (fraze traduse), total} */
  function render(text, d) {
    var ps = segs(text), n = 0, total = 0, o = '';
    for (var i = 0; i < ps.length; i++) {
      var p = ps[i];
      if (p.l != null) { o += p.l; continue; }
      total++;
      var tr = d && d[key(p.u)];
      if (tr != null && phs(tr.replace(PH, '{$1}')) === phs(p.u)) { n++; o += fill(tr.replace(PH, '{$1}'), p.t); }
      else o += fill(p.u, p.t);
    }
    return { text: o, n: n, total: total };
  }
  /* unitățile unice dintr-un text (pentru unealta de extragere) */
  function units(text) { var r = []; segs(text).forEach(function (p) { if (p.u != null) r.push(p.u); }); return r; }
  return { segs: segs, key: key, render: render, units: units, SKIP: SKIP, phs: phs };
});
