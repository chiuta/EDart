// Baleiază STĂRILE aplicației (rute, teme, cerere de ofertă cu produse, modul de editare, „Verifică actualizări” cu cele trei mesaje, căutare,
// slideshow cu cantitate mare, meniu mobil, 404 …) într-o limbă și caută text rămas în română. Completează i18n-audit.mjs și colectarea
// (i18n-collect.mjs): colectarea rulează cu un browser gol, deci nu vede ramurile care depind de starea vizitatorului (de pildă „elemente salvate: N”).
// Trei detectoare, pe textul VIZIBIL al fiecărei stări:
//   (1) UNITATE NETRADUSĂ: textul este o sursă românească din inventar care are traducere în dicționarul limbii, dar apare netradusă;
//   (2) TEXT ROMÂNESC: diacritice românești / cuvinte românești frecvente (ca în i18n-audit.mjs);
//   (3) IDENTIC CU ROMÂNA: același text apare la fel în aceeași stare rulată în română, este „de tradus” (I18N.worth) și nu e o unitate marcată „=” —
//       prinde și textele care nu sunt deloc în inventar și n-au diacritice („Mod editare”, „Ascunde”).
// Rulare: node tools/i18n-states.mjs [coduri,separate,prin,virgulă|all] [http://127.0.0.1:8791/] [--no-baseline]   (cod de ieșire 1 dacă găsește ceva)
// O limbă cu dicționar complet e suficientă pentru a găsi unități LIPSĂ din inventar (nu depind de limbă); „all” verifică și traducerile aplicate.
// Un rezultat „nicio problemă” nu dovedește că totul e tradus (stările nevizitate rămân nevăzute): o stare nouă din aplicație se adaugă aici și în tools/i18n-collect.mjs.
import fs from 'node:fs'; import { chromium } from './pw.mjs';
import { readSrc, readDict, tsvFiles, W } from './i18n-lib.mjs';
import path from 'node:path';
const args = process.argv.slice(2).filter(a => !a.startsWith('--')), flags = process.argv.slice(2).filter(a => a.startsWith('--'));
const ALL = 'en,fr,it,es,pt,de,hu,uk,ru,bg,sr,mk,pl,cs,sk,hr,sq,el,hy,tr,crh,rmy,rue,yi,eo,la,ja,ko,zh'.split(',');
const langs = !args[0] || args[0] === 'all' ? ALL : args[0].split(',');
const base = (args[1] || 'http://127.0.0.1:8791/').replace(/\/?$/, '/');
const BASELINE = !flags.includes('--no-baseline');
const { src } = readSrc();
const RO_STOP = new Set('pentru foarte sunt este această acest acesta aceasta dintre către după între fără lucrări lucrare mulțumesc poți vezi toate sau dar când cum unde încă numai dacă nu-ți ți-e ție mă-ți aș'.split(' '));
const MARK = /[ăĂ\u0218\u0219\u021A\u021B]/g;
const roScore = (t, L) => { let m = 0, sw = 0; t.split(/\s+/).forEach((w, i) => { const bare = w.replace(/^[^\p{L}]+|[^\p{L}]+$/gu, ''); if (!bare) return; const cap = /^\p{Lu}/u.test(bare) && i > 0; if (!cap) m += (bare.match(MARK) || []).length; const low = bare.toLowerCase(); if (RO_STOP.has(low) && !(L === 'la' && (low === 'cum' || low === 'sunt'))) sw++; }); return m * 2 + sw * 2; };

/* textele vizibile ale paginii: [{ t, k, tag, ids, w }]; ids = cheile hash ale unităților (după normalizarea din js/i18n.js, cu separatorii „ · ”, „ — ”, „ / ” despărțiți), w = „e de tradus” */
const VISIBLE = ({ skipSel }) => {
  const I = window.I18N, res = [], seen = new Set(), SEP = /( · | — | \/ )/;
  const bad = e => { const r = e.closest('[lang="ro"]'); if (r && r !== document.documentElement) return true; return !!e.closest('[data-notr],script,style,noscript,svg,' + skipSel); }; /* rădăcina cu lang="ro" (rularea de bază în română) nu exclude pagina */
  const add = (t, k, tag) => {
    if (seen.has(k + '|' + t)) return; seen.add(k + '|' + t);
    const parts = t.length <= 110 && SEP.test(t) ? t.split(SEP).filter((p, i) => i % 2 === 0) : [t], ids = [];
    let w = false; for (const p of parts) { const m = /^(\s*)([\s\S]*?)(\s*)$/.exec(p); if (!m[2]) continue; try { const key = I.normText(m[2]).key; ids.push(I.hk(key)); if (I.worth(key)) w = true; } catch (e) { } }
    res.push({ t, k, tag, ids, w });
  };
  const w = document.createTreeWalker(document.body, NodeFilter.SHOW_TEXT);
  for (let n; (n = w.nextNode());) {
    const t = n.nodeValue.replace(/\s+/g, ' ').trim(); if (t.length < 3) continue; const e = n.parentElement; if (!e || bad(e)) continue;
    const cs = getComputedStyle(e); if (cs.display === 'none' || cs.visibility === 'hidden') continue;
    add(t, 'text', e.tagName);
  }
  for (const e of document.querySelectorAll('[placeholder],[aria-label],[title],[alt]')) { if (bad(e)) continue; for (const a of ['placeholder', 'aria-label', 'title', 'alt']) { const v = (e.getAttribute(a) || '').trim(); if (v.length >= 3) add(v, a, e.tagName); } }
  /* titlul documentului și metaetichetele de descriere/partajare (se actualizează la schimbarea rutei) */
  const dt = (document.title || '').trim(); if (dt.length >= 3) add(dt, 'title', 'TITLE');
  for (const m of document.querySelectorAll('meta[name="description"],meta[property="og:title"],meta[property="og:description"],meta[name="twitter:title"],meta[name="twitter:description"]')) { const v = (m.getAttribute('content') || '').trim(); if (v.length >= 3) add(v, m.getAttribute('name') || m.getAttribute('property'), 'META'); }
  return res;
};

const b = await chromium.launch({ args: ['--no-sandbox'] });
const NAMES = new Set(); /* titlurile produselor (nume ale lucrărilor) rămân în limba originală; se citesc din date */
const cartOf = items => items.slice(0, 3).map((it, i) => ({ id: it.id, oi: 0, cotton: i === 0 && !!it.cc, q: i === 0 ? 6 : 2, extra: '' }));
const SKIP = '.langdlg,#lgFoot,#lgsug';

/* parcurge toate stările în limba L; întoarce { stare: [fragmente] } */
async function visit(L) {
  const out = {}; const snapIn = async (p, state) => { const r = await p.evaluate(VISIBLE, { skipSel: SKIP }).catch(() => []); out[state] = (out[state] || []).concat(r); };
  const mk = async (init = {}, o = {}) => {
    const ctx = await b.newContext({ viewport: { width: o.w || 1280, height: o.h || 900 }, locale: 'en-US' });
    await ctx.grantPermissions(['clipboard-read', 'clipboard-write'], { origin: new URL(base).origin }).catch(() => { });
    await ctx.addInitScript(([l, ini]) => { try { localStorage.setItem('edart.lang', JSON.stringify(l)); localStorage.setItem('edart.lgsug', '1'); for (const k in ini) localStorage.setItem('edart.' + k, JSON.stringify(ini[k])); } catch (e) { } }, [L, init]);
    const p = await ctx.newPage(); p.setDefaultTimeout(2500); p.on('dialog', d => d.dismiss().catch(() => { }));
    return { ctx, p };
  };
  const snap = async (p, state, scroll = 3) => { for (let y = 0; y < scroll; y++) { await p.evaluate(() => window.scrollBy(0, 1100)).catch(() => { }); await p.waitForTimeout(220); } await snapIn(p, state); await p.evaluate(() => window.scrollTo(0, 0)).catch(() => { }); };
  const go = async (p, h, ms = 650) => { await p.goto(base + h); await p.waitForTimeout(ms); };
  const toast = async (p, name) => { await p.waitForSelector('.toast', { timeout: 3000 }).catch(() => { }); await snapIn(p, name); await p.evaluate(() => document.querySelectorAll('.toast').forEach(t => t.remove())).catch(() => { }); };
  { // rute în tema implicită
    const { ctx, p } = await mk();
    await go(p, '#/', 1100); const D = await p.evaluate(() => ({ cats: window.EDART.categories.map(c => c.id), post: window.EDART.posts[0].id, items: window.EDART.items.map(i => ({ id: i.id, cat: i.cat, cc: !!i.canvasChoice })), names: window.EDART.items.map(i => i.title) })); D.names.forEach(n => NAMES.add(String(n).trim()));
    await snap(p, '#/');
    for (const h of ['#/portofoliu', ...D.cats.map(c => '#/portofoliu/' + c), '#/expozitii', '#/cursuri', '#/blog', '#/blog/' + D.post, '#/despre', '#/contact', '#/cerere', '#/legal', '#/calitate', '#/zzz']) { await go(p, h); await snap(p, h); }
    for (const h of ['#/social', '#/social/facebook', '#/social/instagram', '#/social/youtube']) { await go(p, h, 1600); await snap(p, h, 2); }
    { // articol: „Vocea care citește” (pornit/oprit) și distribuirea paginii
      await go(p, '#/blog/' + D.post, 1500); const rd = p.locator('[data-read]').first(); if (await rd.count()) { await rd.click().catch(() => { }); await p.waitForTimeout(350); await snapIn(p, 'articol: citire pornită'); await rd.click().catch(() => { }); await p.waitForTimeout(250); }
      const ps = p.locator('#pgShare'); if (await ps.count()) { await ps.click().catch(() => { }); await p.waitForTimeout(300); await snapIn(p, 'articol: distribuie pagina'); await p.keyboard.press('Escape'); }
      await go(p, '#/social/facebook', 1800); const sh = p.locator('[data-sharep]').first(); if (await sh.count()) { await sh.click().catch(() => { }); await p.waitForTimeout(300); await snapIn(p, 'social: distribuie postarea'); await p.keyboard.press('Escape'); }
    }
    { // „Mai multe” în lista socială
      await go(p, '#/social', 1600); const mb = p.locator('.infmore button, #infMore button, button:has-text("Mai multe"), button:has-text("More")').first(); if (await mb.count()) { await mb.click().catch(() => { }); await p.waitForTimeout(500); } await snap(p, 'social: mai multe', 1);
    }
    { // modul de editare: ascunde / arată + copierea listei
      await go(p, '#/social/edit', 1800); await snap(p, '#/social/edit', 1);
      const hb = p.locator('[data-hide]').first(); if (await hb.count()) { await hb.click().catch(() => { }); await p.waitForTimeout(250); await snapIn(p, 'edit: post ascuns'); await hb.click().catch(() => { }); await p.waitForTimeout(200); }
      const hc = p.locator('#hidCopy'); if (await hc.count()) { await hc.click().catch(() => { }); await toast(p, 'edit: lista copiată'); }
    }
    { // slideshow cu panoul de cumpărare: cantitate mare (reducere), adăugare în cerere, galerie, distribuie
      await go(p, '#/portofoliu/' + (D.cats.find(c => c !== 'cursuri') || 'limitata')); const o = p.locator('[data-open]').first(); await o.scrollIntoViewIfNeeded().catch(() => { }); await o.click({ force: true }).catch(() => { }); await p.waitForTimeout(700);
      await snapIn(p, 'slideshow');
      const q = p.locator('.ssq'); if (await q.count()) { await q.fill('12').catch(() => { }); await p.waitForTimeout(300); await snapIn(p, 'slideshow: cantitate 12'); }
      const ad = p.locator('.ssadd'); if (await ad.count()) { await ad.click().catch(() => { }); await toast(p, 'slideshow: adăugat'); }
      for (const sel of ['[data-ss=gal]', '[data-ss=share]', '[data-ss=play]', '[data-ss=snd]']) { const e = p.locator(sel).first(); if (await e.count()) { await e.click().catch(() => { }); await p.waitForTimeout(350); await snapIn(p, 'slideshow: ' + sel); } }
      const det = p.locator('[data-det]'); if (await det.count()) { await det.click().catch(() => { }); await p.waitForTimeout(500); await snapIn(p, 'slideshow: detalii'); const lc = p.locator('#lc'); if (await lc.count()) { await lc.check().catch(() => { }); await p.waitForTimeout(300); await snapIn(p, 'slideshow: detalii + bumbac'); } }
      await p.keyboard.press('Escape');
    }
    { // căutare: cu rezultate și fără
      await go(p, '#/'); for (const q of ['a', 'zzzzzzz']) { await p.locator('#btnSearch').click().catch(() => { }); await p.locator('#q').fill(q).catch(() => { }); await p.waitForTimeout(350); await snapIn(p, 'căutare «' + q + '»'); await p.keyboard.press('Escape'); }
    }
    { // Aspect + „Verifică actualizări” (trei mesaje) — reîmprospătarea automată oprită, ca pagina să nu se reîncarce
      await go(p, '#/'); await p.locator('#btnAspect').click().catch(() => { }); await p.waitForTimeout(450); await snapIn(p, 'Aspect');
      const oa = p.locator('#optAuto'); if (await oa.count()) await oa.uncheck().catch(() => { }); const rb = p.locator('#btnRefresh');
      if (await rb.count()) {
        await rb.click().catch(() => { }); await toast(p, 'actualizări: la zi');
        await p.route('**/js/data.js*', r => r.fulfill({ status: 200, contentType: 'application/javascript', body: '/* schimbat */' })); await rb.click().catch(() => { }); await toast(p, 'actualizări: versiune nouă'); await p.unroute('**/js/data.js*');
        await p.route('**/css/style.css*', r => r.abort()); await rb.click().catch(() => { }); await toast(p, 'actualizări: fără conexiune'); await p.unroute('**/css/style.css*');
      }
    }
    await ctx.close();
  }
  for (const th of ['galerie', 'hartie', 'contrast']) { // prima pagină în temele alternative
    const { ctx, p } = await mk({ theme: th }); await go(p, '#/', 1100); await snap(p, 'teme: ' + th); await ctx.close();
  }
  { // cererea de ofertă cu produse (coșul se citește din localStorage la pornire)
    const { ctx, p } = await mk(); await go(p, '#/', 900); const items = await p.evaluate(() => window.EDART.items.map(i => ({ id: i.id, cc: !!i.canvasChoice }))); await ctx.close();
    const { ctx: c2, p: q } = await mk({ cart: cartOf(items) }); await go(q, '#/cerere', 1000); await snap(q, 'cerere cu produse', 1);
    for (const sel of ['#copyCart', '#clearCart']) { const e = q.locator(sel); if (await e.count()) { await e.click().catch(() => { }); await q.waitForTimeout(300); await snapIn(q, 'cerere: ' + sel); } }
    await c2.close();
  }
  { // mobil: meniul ☰
    const { ctx, p } = await mk({}, { w: 390, h: 800 }); await go(p, '#/', 900); await p.locator('#btnMenu').click().catch(() => { }); await p.waitForTimeout(350); await snapIn(p, 'meniu mobil'); await ctx.close();
  }
  return out;
}

const t0 = Date.now(); const report = {}; let total = 0;
let baseline = null;
if (BASELINE) { baseline = await visit('ro'); console.log('baza (ro):', Object.keys(baseline).length, 'stări,', Object.values(baseline).reduce((s, a) => s + a.length, 0), 'fragmente', '(' + Math.round((Date.now() - t0) / 1000) + ' s)'); }
for (const L of langs) {
  const dict = readDict(L) || {}; const must = new Set(src.filter(u => dict[u.id] != null && dict[u.id] !== u.k).map(u => u.id));
  const last = new Map(); for (const f of tsvFiles(L)) for (const l of fs.readFileSync(path.join(W, f), 'utf8').split('\n')) { const i = l.indexOf('\t'); if (i > 0) last.set(+l.slice(0, i), l.slice(i + 1).trim()); }
  const eq = new Set([...last].filter(([n, v]) => src[n - 1] && (v === '=' || v === src[n - 1].k)).map(([n]) => src[n - 1].id)); /* unități „=” sau scrise identic cu româna (nume, mărci, împrumuturi) */
  const states = await visit(L), found = [];
  for (const [state, frs] of Object.entries(states)) {
    const bset = baseline ? new Set((baseline[state] || []).map(x => x.k + '|' + x.t)) : null;
    for (const x of frs) {
      if (/^(artED|Eugen Demetercă)$/.test(x.t) || (!/\s/.test(x.t) && /[./@]/.test(x.t)) || NAMES.has(x.t)) continue; /* nume proprii, titluri de produse și adrese rămân neschimbate */
      const hit = x.ids.find(id => must.has(id));
      let why = null;
      if (hit) why = 'unitate netradusă';
      else if (roScore(x.t, L) >= 2) why = 'text românesc';
      else if (bset && x.w && /\p{L}{3}/u.test(x.t) && bset.has(x.k + '|' + x.t) && !(x.ids.length && x.ids.every(id => eq.has(id)))) why = 'identic cu româna';
      if (why) found.push({ state, k: x.k, tag: x.tag, t: x.t.slice(0, 110), why });
    }
  }
  const uniq = [...new Map(found.map(f => [f.k + '|' + f.t, f])).values()]; report[L] = uniq; total += uniq.length;
  console.log(L.padEnd(4), uniq.length ? uniq.length + ' probleme' : 'ok', '(' + Math.round((Date.now() - t0) / 1000) + ' s)');
  for (const f of uniq.slice(0, 40)) console.log('     [' + f.state + '] ' + f.why + ' · ' + f.k + ' <' + f.tag + '> «' + f.t + '»');
}
fs.writeFileSync('/tmp/i18n-states.json', JSON.stringify(report, null, 1));
await b.close();
console.log('\n' + (total ? total + ' probleme în total (detalii: /tmp/i18n-states.json)' : 'nicio problemă găsită în stările vizitate'));
process.exit(total ? 1 : 0);
