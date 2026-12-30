// Audit de traducere: parcurge rutele în fiecare limbă și caută text rămas în română (sau în limba originală a conținutului)
// în afara locurilor în care originalul este intenționat (data-notr, lang="ro").
// Rulare: node tools/i18n-audit.mjs [coduri,separate,prin,virgulă|all] [http://127.0.0.1:8791/] [--social] [--theme=galerie|hartie|contrast]   (rezultat: /tmp/i18n-audit.json + rezumat)
import fs from 'node:fs'; import { chromium } from './pw.mjs';
const args = process.argv.slice(2).filter(a => !a.startsWith('--')), flags = process.argv.slice(2).filter(a => a.startsWith('--'));
const THEME = (flags.find(f => f.startsWith('--theme=')) || '').slice(8) || null; /* --theme=galerie|hartie|contrast: aceeași verificare cu o altă temă (prima pagină din aplicație are alt hero) */
const ALL = 'en,fr,it,es,pt,de,hu,uk,ru,bg,sr,mk,pl,cs,sk,hr,sq,el,hy,tr,crh,rmy,rue,yi,eo,la,ja,ko,zh'.split(',');
const langs = !args[0] || args[0] === 'all' ? ALL : args[0].split(',');
const base = (args[1] || 'http://127.0.0.1:8791/').replace(/\/?$/, '/');
const routes = ['#/', '#/portofoliu', '#/portofoliu/limitata', '#/portofoliu/calendare', '#/expozitii', '#/cursuri', '#/blog', '#/social', '#/despre', '#/contact', '#/cerere', '#/legal', '#/calitate', '#/zzz'];
const RO_STOP = new Set('pentru foarte sunt este această acest acesta aceasta dintre către după între fără lucrări lucrare mulțumesc poți vezi toate sau dar când cum unde unde încă numai dacă pentru nu-ți ți-e ție mă-ți aș'.split(' '));
const MARK = /[ăĂ\u0218\u0219\u021A\u021B]/g;
const b = await chromium.launch({ args: ['--no-sandbox'] });
const out = {}; const t0 = Date.now();
async function collect(p, opt) {
  return p.evaluate(({ skipSoc }) => {
    const res = [], seen = new Set();
    const bad = (e) => !!e.closest('[data-notr],[lang="ro"],script,style,noscript,.langdlg,#lgFoot,#lgsug,svg' + (skipSoc ? ',.soc,#infGrid' : ''));
    const w = document.createTreeWalker(document.body, NodeFilter.SHOW_TEXT);
    for (let n; (n = w.nextNode());) {
      const t = n.nodeValue.replace(/\s+/g, ' ').trim(); if (t.length < 4) continue; const e = n.parentElement; if (!e || bad(e)) continue;
      const cs = getComputedStyle(e); if (cs.display === 'none' || cs.visibility === 'hidden') continue;
      if (seen.has(t)) continue; seen.add(t); res.push({ t, k: 'text', c: (e.className && e.className.baseVal === undefined ? String(e.className) : '').slice(0, 30), tag: e.tagName });
    }
    for (const e of document.querySelectorAll('[placeholder],[aria-label],[title],[alt]')) {
      if (bad(e)) continue;
      for (const a of ['placeholder', 'aria-label', 'title', 'alt']) { const v = (e.getAttribute(a) || '').trim(); if (v.length >= 4 && !seen.has(v)) { seen.add(v); res.push({ t: v, k: a, c: '', tag: e.tagName }); } }
    }
    return res;
  }, opt);
}
function roScore(t, L) {
  /* nume proprii (cuvinte cu majusculă, în interiorul frazei) nu contează: Demetercă, Timișoara, Focșani… */
  const toks = t.split(/\s+/); let m = 0, sw = 0;
  toks.forEach((w, i) => {
    const bare = w.replace(/^[^\p{L}]+|[^\p{L}]+$/gu, ''); if (!bare) return;
    const cap = /^\p{Lu}/u.test(bare) && i > 0;
    if (!cap) m += (bare.match(MARK) || []).length;
    /* în latină „cum” și „sunt” sunt cuvinte latine, nu română */
    const low = bare.toLowerCase(); if (RO_STOP.has(low) && !(L === 'la' && (low === 'cum' || low === 'sunt'))) sw++;
  });
  return m * 2 + sw * 2;
}
for (const L of langs) {
  const ctx = await b.newContext({ viewport: { width: 1280, height: 900 } });
  await ctx.addInitScript(([l, th]) => { try { localStorage.setItem('edart.lang', JSON.stringify(l)); localStorage.setItem('edart.lgsug', '1'); if (th) localStorage.setItem('edart.theme', JSON.stringify(th)); } catch (e) { } }, [L, THEME]);
  const p = await ctx.newPage(); p.setDefaultTimeout(5000); const errs = []; p.on('pageerror', e => errs.push(e.message));
  const rows = [];
  const visit = async (r, label) => {
    await p.goto(base + r); await p.waitForTimeout(700);
    const items = await collect(p, { skipSoc: !flags.includes('--social') });
    for (const it of items) { const s = roScore(it.t, L); if (s >= 3) rows.push({ r: label || r, s, ...it }); }
  };
  for (const r of routes) await visit(r);
  // articole (liste + fiecare articol)
  await p.goto(base + '#/blog'); await p.waitForTimeout(800);
  const ids = await p.evaluate(() => (window.EDART && window.EDART.posts || []).map(x => x.id));
  for (const id of ids) await visit('#/blog/' + id, '#/blog/' + id);
  // ferestre: meniul de aspect, căutare, bandă
  await p.goto(base); await p.waitForTimeout(500);
  for (const sel of ['#btnSearch', '#btnPrefs', '#btnTheme', '#btnLang']) { try { await p.click(sel, { timeout: 1500 }); await p.waitForTimeout(400); const items = await collect(p, { skipSoc: true }); for (const it of items) { const s = roScore(it.t, L); if (s >= 3) rows.push({ r: 'dialog ' + sel, s, ...it }); } await p.keyboard.press('Escape'); } catch (e) { } }
  /* articole rămase în română (corpul marcat lang=ro) și postări sociale în altă limbă decât a interfeței */
  let artRo = 0, artAll = 0; for (const id of ids) { await p.goto(base + '#/blog/' + id); await p.waitForTimeout(500); const r = await p.evaluate(() => ({ ro: !!document.querySelector('#readable[lang="ro"]'), has: !!document.querySelector('#readable') })); if (r.has) { artAll++; if (r.ro) artRo++; } }
  await p.goto(base + '#/social'); await p.waitForTimeout(900);
  const soc = await p.evaluate(() => { const e = [...document.querySelectorAll('#infGrid .soc')]; return { n: e.length, other: e.filter(x => x.lang && x.lang.split('-')[0] !== document.documentElement.lang.split('-')[0]).length }; });
  out[L] = { rows, errs, artRo, artAll, soc };
  const byR = {}; for (const x of rows) byR[x.r] = (byR[x.r] || 0) + 1;
  console.log(L.padEnd(4), String(rows.length).padStart(4), 'text rămas în română; articole în română:', artRo + '/' + artAll + '; postări în altă limbă (din primele ' + soc.n + '):', soc.other + ';', Object.entries(byR).sort((a, b) => b[1] - a[1]).slice(0, 5).map(([k, v]) => k + ':' + v).join(' '), errs.length ? 'ERORI ' + errs.length : '');
  await ctx.close();
}
await b.close();
fs.writeFileSync('/tmp/i18n-audit.json', JSON.stringify(out));
// rezumat: șirurile cele mai frecvente rămase în afara articolelor
const cnt = {}; for (const L of Object.keys(out)) for (const x of out[L].rows) { if (/^#\/blog\/./.test(x.r)) continue; const k = x.k + '|' + x.t.slice(0, 90); (cnt[k] = cnt[k] || new Set()).add(L); }
const top = Object.entries(cnt).map(([k, v]) => [k, v.size]).sort((a, b) => b[1] - a[1]).slice(0, 40);
console.log('\nȘiruri rămase în română (în afara articolelor), după nr. de limbi:'); for (const [k, n] of top) console.log(String(n).padStart(3), k);
console.log('\ndurată', Math.round((Date.now() - t0) / 1000), 's');
