// Teste de interfață pentru limbi: meniul de limbi (căutare, număr), lista din subsol, banda de sugestie
// și traducerea locală (API-ul Translator, simulat aici cu un traducător fals care prefixează textul).
// Rulare: node tools/i18n-ui-test.mjs [http://127.0.0.1:8791/]   (site construit: node tools/prerender.mjs <dir> + server static)
import { chromium } from './pw.mjs';
import fs from 'node:fs';
const base = (process.argv[2] || 'http://127.0.0.1:8791/').replace(/\/?$/, '/');
const I18NJS = fs.readFileSync(new URL('../js/i18n.js', import.meta.url), 'utf8');
const listOf = n => (new RegExp('var ' + n + ' = \\[([^\\]]*)\\]').exec(I18NJS) || [0, ''])[1].match(/[a-z]{2,3}/g) || [];
const ARTL = listOf('ARTL'), READY = listOf('READY'), ARTM = listOf('ARTM'); // ARTM = limbi cu articole traduse automat (notă vizibilă)
const NOART = READY.find(c => c !== 'ro' && !ARTL.includes(c)); // limbă fără articole scrise (None dacă toate le au)
import { createRequire } from 'node:module';
const HK = createRequire(import.meta.url)('../js/i18n.js').hk;
const dictOf = c => { const t = fs.readFileSync(new URL('../i18n/' + c + '.js', import.meta.url), 'utf8'); return JSON.parse(/=(\{[\s\S]*\});\s*$/.exec(t.trim())[1]); };
const trU = (c, ro) => c === 'ro' ? ro : dictOf(c)[HK(ro)]; // traducerea unei unități din dicționarul limbii c
const SOCL = listOf('SOCL'); // limbi cu dicționar de postări sociale (i18n/social/<cod>.json)
const SOCHINT = 'Traducere automată (NLLB-200), nerevizuită de un vorbitor nativ.', LANGHINT = 'Postările se afișează în limba în care au fost scrise.';
const res = []; const errs = [];
const ok = (name, cond, extra) => { res.push([!!cond, name + (cond ? '' : '  ← ' + (extra === undefined ? '' : JSON.stringify(extra)))]); };

/* traducător fals: availability/create conform modului; translate() prefixează cu «limbă țintă» */
function stub(mode) {
  if (mode === 'none') { try { delete self.Translator; } catch (e) { } try { if ('Translator' in self) Object.defineProperty(self, 'Translator', { value: undefined, configurable: true }); } catch (e) { } return; }
  window.__trcalls = [];
  window.Translator = {
    availability: async o => { window.__trcalls.push('av:' + o.sourceLanguage + '>' + o.targetLanguage); return mode === 'unavailable' ? 'unavailable' : mode === 'downloadable' ? 'downloadable' : 'available'; },
    create: async o => {
      window.__trcalls.push('cr:' + o.sourceLanguage + '>' + o.targetLanguage);
      if (o.monitor) { const t = new EventTarget(); o.monitor(t); const ev = new Event('downloadprogress'); ev.loaded = 0.5; t.dispatchEvent(ev); }
      return { translate: async t => { if (mode === 'fail') throw new Error('boom'); return '«' + o.targetLanguage + '» ' + t; } };
    }
  };
}
const b = await chromium.launch({ args: ['--no-sandbox'] });
async function ctx(o = {}) {
  const c = await b.newContext({ viewport: { width: o.w || 1280, height: o.h || 900 }, locale: o.locale || 'ro-RO', isMobile: !!o.mobile, hasTouch: !!o.mobile });
  if (o.lang) await c.addInitScript(l => { try { if (!sessionStorage.getItem('__init')) { localStorage.setItem('edart.lang', JSON.stringify(l)); sessionStorage.setItem('__init', '1'); } } catch (e) { } }, o.lang);
  await c.addInitScript(stub, o.tr || 'none');
  // noart: scoate limba din ARTL în pagină, ca articolele ei să apară ca „rămase în română” (traducere locală)
  if (o.noart) await c.addInitScript(l => { let v; Object.defineProperty(window, 'I18N', { configurable: true, get() { return v; }, set(x) { v = x; try { const i = x.ARTL.indexOf(l); if (i >= 0) x.ARTL.splice(i, 1); } catch (e) { } } }); }, o.noart);
  const p = await c.newPage(); p.setDefaultTimeout(6000);
  p.on('pageerror', e => errs.push((o.name || '') + ' pageerror ' + e.message)); p.on('console', m => { if (m.type() === 'error' && !/Failed to load resource|favicon|net::ERR/.test(m.text())) errs.push((o.name || '') + ' console ' + m.text().slice(0, 140)); });
  return { c, p };
}

/* ───────── 1. banda de sugestie ───────── */
{ // browser în franceză, pagina în română, nicio alegere salvată → bandă în franceză, cu link spre fr
  const { c, p } = await ctx({ locale: 'fr-FR', name: 'sug-fr' });
  await p.goto(base); await p.waitForSelector('#lgsug', { timeout: 5000 }).catch(() => { });
  const bar = await p.evaluate(() => { const e = document.querySelector('#lgsug'); return e && { t: e.textContent, lang: e.lang, href: e.querySelector('a.go').getAttribute('href'), hl: e.querySelector('a.go').getAttribute('hreflang'), pos: getComputedStyle(e).position, r: e.getBoundingClientRect().toJSON() }; });
  ok('banda apare pentru browser fr pe pagina ro', bar);
  ok('banda este scrisă în franceză', bar && /Voir le site dans votre langue/.test(bar.t) && bar.lang === 'fr', bar && bar.t);
  ok('banda are link real spre /fr/', bar && /\/fr\//.test(bar.href) && bar.hl === 'fr', bar && bar.href);
  ok('banda este fixă (fără salt de aspect) și în viewport', bar && bar.pos === 'fixed' && bar.r.bottom <= 900 && bar.r.top >= 0, bar && [bar.pos, bar.r]);
  for (let k = 0; k < 4; k++) { await p.evaluate(() => { document.documentElement.style.scrollBehavior = 'auto'; window.scrollTo(0, 1e7); }); await p.waitForTimeout(450); }
  const ov = await p.evaluate(() => { const ls = [...document.querySelectorAll('#lgFoot a')], last = ls[ls.length - 1].getBoundingClientRect(), b = document.querySelector('#lgsug').getBoundingClientRect(), t = document.querySelector('#totop').getBoundingClientRect(); return { cls: document.documentElement.classList.contains('has-sug'), lastBottom: Math.round(last.bottom), bannerTop: Math.round(b.top), totopBottom: Math.round(t.bottom) }; });
  ok('banda nu acoperă ultimele linkuri din subsol (jos de tot) și „sus” urcă deasupra ei', ov.cls && ov.lastBottom <= ov.bannerTop && ov.totopBottom <= ov.bannerTop, ov);
  await p.evaluate(() => window.scrollTo(0, 0));
  await p.click('#lgsug a.go'); await p.waitForTimeout(900);
  ok('click pe bandă → limba salvată = fr', JSON.parse(await p.evaluate(() => localStorage.getItem('edart.lang') || 'null')) === 'fr');
  ok('click pe bandă → html lang=fr', await p.evaluate(() => document.documentElement.lang) === 'fr');
  ok('după alegere banda nu mai apare', !(await p.$('#lgsug')));
  await c.close();
}
{ // „închide” se ține minte
  const { c, p } = await ctx({ locale: 'de-DE', name: 'sug-x' });
  await p.goto(base); await p.waitForSelector('#lgsug').catch(() => { });
  const t = await p.evaluate(() => document.querySelector('#lgsug') && document.querySelector('#lgsug').textContent);
  ok('banda pentru de este în germană', t && /Sprache/.test(t), t);
  await p.click('#lgsug button'); ok('× închide banda (și scoate loc-ul rezervat)', !(await p.$('#lgsug')) && await p.evaluate(() => !document.documentElement.classList.contains('has-sug')));
  await p.reload(); await p.waitForTimeout(1200);
  ok('după închidere nu reapare', !(await p.$('#lgsug')));
  await c.close();
}
{ // browser în română sau pagină deja în limba browserului → fără bandă
  const { c, p } = await ctx({ locale: 'ro-RO', name: 'sug-ro' }); await p.goto(base); await p.waitForTimeout(1300);
  ok('browser ro pe pagina ro: fără bandă', !(await p.$('#lgsug'))); await c.close();
  const k = await ctx({ locale: 'fr-FR', name: 'sug-fr2' }); await k.p.goto(base + 'fr/'); await k.p.waitForTimeout(1300);
  ok('browser fr pe pagina /fr/: fără bandă', !(await k.p.$('#lgsug'))); await k.c.close();
  const m = await ctx({ locale: 'ja-JP', name: 'sug-fr3' }); await m.p.goto(base + 'fr/'); await m.p.waitForSelector('#lgsug').catch(() => { });
  const t = await m.p.evaluate(() => document.querySelector('#lgsug') && [document.querySelector('#lgsug').textContent, document.querySelector('#lgsug a.go').getAttribute('href')]);
  ok('browser ja pe pagina /fr/: bandă în japoneză cu link /ja/', t && /サイト/.test(t[0]) && /\/ja\//.test(t[1]), t); await m.c.close();
  const n = await ctx({ locale: 'fr-FR', lang: 'ro', name: 'sug-stored' }); await n.p.goto(base); await n.p.waitForTimeout(1300);
  ok('limbă aleasă și salvată: fără bandă', !(await n.p.$('#lgsug'))); await n.c.close();
  const q = await ctx({ locale: 'xx-YY', name: 'sug-none' }); await q.p.goto(base); await q.p.waitForTimeout(1300);
  ok('limbă necunoscută a browserului: fără bandă', !(await q.p.$('#lgsug'))); await q.c.close();
}

/* ───────── 2. meniul de limbi ───────── */
for (const mobile of [false, true]) {
  const { c, p } = await ctx({ lang: 'ro', mobile, w: mobile ? 390 : 1280, h: mobile ? 800 : 900, name: 'dlg-' + mobile });
  await p.goto(base); await p.waitForTimeout(500);
  if (mobile) { await p.click('#btnMenu'); await p.click('#navLang'); } else await p.click('#btnLang'); await p.waitForSelector('#dlgLang[open]');
  const d = await p.evaluate(() => ({ n: document.querySelectorAll('#langList li').length, cnt: document.querySelector('#langCnt').textContent, title: document.querySelector('#dlgLang .dform b').textContent, ph: document.querySelector('#langQ').placeholder, cur: document.querySelector('#langList [aria-current]') && document.querySelector('#langList [aria-current]').getAttribute('hreflang'), hint: document.querySelector('.langhint').textContent.length > 20, note: !document.querySelector('.langnote').hidden, low: document.querySelectorAll('#langList .lowc').length, hrefs: [...document.querySelectorAll('#langList a')].slice(0, 3).map(a => a.getAttribute('href')), box: document.querySelector('#dlgLang').getBoundingClientRect().toJSON(), vh: innerHeight, vw: innerWidth }));
  const tag = mobile ? '[mobil] ' : '[desktop] ';
  ok(tag + '30 de limbi în listă', d.n === 30, d.n); ok(tag + 'număr „30 de limbi”', d.cnt === '30 de limbi', d.cnt);
  ok(tag + 'titlu și placeholder', d.title === 'Limbile site-ului' && d.ph === 'Caută limba…', [d.title, d.ph]); ok(tag + 'limba curentă marcată', d.cur === 'ro', d.cur);
  ok(tag + 'indiciu, notă IA și ◐ pentru limbile cu încredere mică', d.hint && d.note && d.low === 4, [d.hint, d.note, d.low]);
  ok(tag + 'dialogul încape în ecran', d.box.top >= -1 && d.box.bottom <= d.vh + 1 && d.box.left >= -1 && d.box.right <= d.vw + 1, d.box);
  await p.fill('#langQ', 'germ'); const s1 = await p.evaluate(() => [...document.querySelectorAll('#langList li:not([hidden]) a')].map(a => a.getAttribute('hreflang')));
  ok(tag + 'căutare „germ” → de (după numele în română)', s1.length === 1 && s1[0] === 'de', s1);
  await p.fill('#langQ', 'Ελλη'); const s2 = await p.evaluate(() => [...document.querySelectorAll('#langList li:not([hidden]) a')].map(a => a.getAttribute('hreflang'))); ok(tag + 'căutare după numele nativ (Ελλη) → el', s2.join() === 'el', s2);
  await p.fill('#langQ', 'turc'); const s3 = await p.evaluate(() => [...document.querySelectorAll('#langList li:not([hidden]) a')].map(a => a.getAttribute('hreflang'))); ok(tag + 'căutare „turc” → tr (și crh?)', s3.includes('tr'), s3);
  await p.fill('#langQ', 'zzzzqq'); ok(tag + '„Nicio limbă găsită” apare', await p.evaluate(() => !document.querySelector('#langNo').hidden && document.querySelector('#langNo').textContent === 'Nicio limbă găsită'));
  await p.fill('#langQ', 'japon'); await p.keyboard.press('Enter'); await p.waitForTimeout(900);
  ok(tag + 'Enter alege prima limbă găsită (ja)', JSON.parse(await p.evaluate(() => localStorage.getItem('edart.lang'))) === 'ja' && await p.evaluate(() => document.documentElement.lang) === 'ja');
  if (mobile) { await p.click('#btnMenu'); await p.click('#navLang'); } else await p.click('#btnLang'); await p.waitForSelector('#dlgLang[open]');
  const j = await p.evaluate(() => ({ cnt: document.querySelector('#langCnt').textContent, ph: document.querySelector('#langQ').placeholder, first: document.querySelector('#langList li a .lx') && document.querySelector('#langList li a .lx').textContent, cur: document.querySelector('#langList [aria-current] .lx') }));
  ok(tag + 'în japoneză: număr, placeholder, nume în japoneză', j.cnt === '30言語' && j.ph === '言語を検索…' && j.first && !j.cur, j);
  await c.close();
}

{ // interfața în idiș cu browserul în română: numele limbilor nu trebuie să vină din limba implicită a browserului (română)
  const { c, p } = await ctx({ lang: 'yi', locale: 'ro-RO', name: 'dlg-yi' });
  await p.goto(base); await p.waitForTimeout(700);
  await p.click('#btnLang'); await p.waitForSelector('#dlgLang[open]');
  const y = await p.evaluate(() => ({ dir: document.documentElement.dir, fr: (document.querySelector('#langList a[hreflang=fr] .lx') || {}).textContent, ro: (document.querySelector('#langList a[hreflang=ro] .lx') || {}).textContent, cnt: document.querySelector('#langCnt').textContent }));
  ok('yi (browser ro): numele limbilor nu sunt în română', y.dir === 'rtl' && y.fr && y.fr !== 'franceză' && y.ro !== 'română' && /30/.test(y.cnt), y);
  await c.close();
}

/* ───────── 3. lista de limbi din subsol ───────── */
{
  const { c, p } = await ctx({ lang: 'ro', name: 'foot' });
  await p.goto(base); await p.waitForTimeout(500);
  const f = await p.evaluate(() => { const a = [...document.querySelectorAll('#lgFoot a')]; return { n: a.length, hl: a.map(x => x.getAttribute('hreflang')).join(), cur: document.querySelector('#lgFoot [aria-current]') && document.querySelector('#lgFoot [aria-current]').getAttribute('hreflang'), names: a.slice(0, 6).map(x => x.textContent), h: a.map(x => x.getBoundingClientRect().height).reduce((m, v) => Math.max(m, v), 0), min: a.map(x => x.getBoundingClientRect().height).reduce((m, v) => Math.min(m, v), 999), href: a[2].getAttribute('href'), w: a.map(x => x.getBoundingClientRect().width).reduce((m, v) => Math.min(m, v), 999) }; });
  ok('subsol: 30 de linkuri cu hreflang', f.n === 30, f.n); ok('subsol: ordinea ca la string.fediverse.ro', f.hl === 'ro,en,fr,it,es,pt,de,hu,uk,ru,bg,sr,mk,pl,cs,sk,hr,sq,el,hy,tr,crh,rmy,rue,yi,eo,la,ja,ko,zh', f.hl);
  ok('subsol: limba curentă marcată', f.cur === 'ro'); ok('subsol: nume native', f.names.join() === 'Română,English,Français,Italiano,Español,Português', f.names);
  ok('subsol: ținte de atingere ≥ 44 px', f.min >= 44 && f.w >= 40, [f.min, f.w]); ok('subsol: link real spre /fr/ (pagina de start a limbii)', f.href === '/fr/', f.href);
  await p.goto(base + '#/portofoliu'); await p.waitForTimeout(400);
  ok('subsol: pe o rută a aplicației linkul păstrează ruta (?lang=…#/…)', await p.evaluate(() => document.querySelectorAll('#lgFoot a')[2].getAttribute('href')) === '/?lang=fr#/portofoliu');
  await p.click('#lgFoot a[hreflang="de"]'); await p.waitForTimeout(900);
  ok('subsol: click schimbă limba (de) și păstrează ruta', await p.evaluate(() => document.documentElement.lang) === 'de' && /#\/portofoliu$/.test(await p.evaluate(() => location.hash ? location.href : '')));
  ok('subsol: în germană lista are tot 30 de nume native', await p.evaluate(() => document.querySelectorAll('#lgFoot a').length) === 30);
  await c.close();
}

/* ───────── 4. traducere locală: articol rămas în română ───────── */
async function postId(p) { return p.evaluate(() => { const D = window.EDART; return D && D.posts && D.posts[0] && D.posts[0].id; }); }
{
  const { c, p } = await ctx({ lang: 'pl', tr: 'available', name: 'xl-art', noart: 'pl' });
  await p.goto(base); await p.waitForTimeout(500);
  // încărcare articole (lazy) prin ruta listei
  await p.goto(base + '#/blog'); await p.waitForTimeout(900); let id = await postId(p);
  if (!id) { await p.waitForTimeout(1500); id = await postId(p); }
  ok('există un articol de test', id, id);
  await p.goto(base + '#/blog/' + id); await p.waitForSelector('.note.artro'); await p.waitForTimeout(500);
  const s0 = await p.evaluate(() => ({ h1: document.querySelector('main h1').textContent, lang: document.querySelector('main h1').lang, dir: document.querySelector('main h1').dir, rl: document.querySelector('#readable').lang, go: !!document.querySelector('.xl .xl-go'), lab: document.querySelector('.xl .xl-go').textContent, tgHidden: document.querySelector('.xl .xl-tg').hidden, first: document.querySelector('#readable > *').textContent.slice(0, 60), n: document.querySelectorAll('#readable > *').length }));
  ok('articol pl: panou de traducere cu buton tradus', s0.go && s0.lab === 'Przetłumacz w Twojej przeglądarce', s0.lab); ok('articol pl: titlul și corpul marcate lang=ro', s0.lang === 'ro' && s0.rl === 'ro' && s0.dir === 'ltr', s0);
  await p.click('.xl .xl-go'); await p.waitForFunction(() => /^«pl»/.test(document.querySelector('main h1').textContent), null, { timeout: 5000 }).catch(() => { });
  await p.waitForFunction(() => !document.querySelector('.xl .xl-tg').hidden, null, { timeout: 5000 }).catch(() => { });
  const s1 = await p.evaluate(() => ({ h1: document.querySelector('main h1').textContent.slice(0, 40), lang: document.querySelector('main h1').lang, pr: [...document.querySelectorAll('#readable > *')].filter(e => /^(• )?«pl» /.test(e.textContent)).length, n: [...document.querySelectorAll('#readable > *')].filter(e => /\S/.test(e.textContent.replace(/^(• )?«pl» /, ''))).length, st: document.querySelector('.xl .xl-st').textContent, tg: document.querySelector('.xl .xl-tg').textContent, go: document.querySelector('.xl .xl-go').hidden, calls: window.__trcalls }));
  ok('articol: titlul tradus (prefix «pl»)', /^«pl» /.test(s1.h1), s1.h1); ok('articol: toate blocurile traduse', s1.pr === s1.n && s1.n > 3, [s1.pr, s1.n]);
  ok('articol: lang=pl după traducere', s1.lang === 'pl'); ok('articol: stare „Traducere automată…” în polonă', /Tłumaczenie automatyczne/.test(s1.st), s1.st);
  ok('articol: buton „Pokaż oryginał”', s1.tg === 'Pokaż oryginał' && s1.go, [s1.tg, s1.go]); ok('articol: un singur traducător ro>pl', s1.calls.join() === 'av:ro>pl,cr:ro>pl', s1.calls);
  await p.click('.xl .xl-tg'); const s2 = await p.evaluate(() => ({ h1: document.querySelector('main h1').textContent, lang: document.querySelector('main h1').lang, dir: document.querySelector('main h1').dir, tg: document.querySelector('.xl .xl-tg').textContent, pr: [...document.querySelectorAll('#readable > *')].filter(e => /^«pl» /.test(e.textContent)).length }));
  ok('articol: „Arată originalul” readuce textul român', s2.pr === 0 && !/«pl»/.test(s2.h1) && s2.lang === 'ro' && s2.dir === 'ltr' && s2.tg === 'Pokaż tłumaczenie', s2);
  await p.click('.xl .xl-tg'); ok('articol: „Arată traducerea” reia fără a retraduce', await p.evaluate(() => [...document.querySelectorAll('#readable > *')].filter(e => /^«pl» /.test(e.textContent)).length > 3 && window.__trcalls.length === 2));
  await c.close();
}
{ // fără API → mesaj; indisponibil → mesaj; eroare → mesaj; descărcare → progres
  for (const [mode, re, lbl] of [['none', /Tłumaczenie lokalne nie jest dostępne/, 'fără API'], ['unavailable', /Tłumaczenie lokalne nie jest dostępne/, 'pereche indisponibilă'], ['fail', /Tłumaczenie się nie powiodło/, 'eroare la traducere']]) {
    const { c, p } = await ctx({ lang: 'pl', tr: mode, name: 'xl-' + mode, noart: 'pl' });
    await p.goto(base + '#/blog'); await p.waitForTimeout(1200); const id = await postId(p);
    await p.goto(base + '#/blog/' + id); await p.waitForSelector('.xl .xl-go'); await p.click('.xl .xl-go'); await p.waitForTimeout(1200);
    const st = await p.evaluate(() => ({ st: document.querySelector('.xl .xl-st').textContent, h1: document.querySelector('main h1').textContent, dis: document.querySelector('.xl .xl-go').disabled, tg: document.querySelector('.xl .xl-tg').hidden }));
    ok('mesaj pentru ' + lbl, re.test(st.st) && !/«pl»/.test(st.h1) && !st.dis && st.tg, st); await c.close();
  }
  const { c, p } = await ctx({ lang: 'pl', tr: 'downloadable', name: 'xl-dl', noart: 'pl' });
  await p.goto(base + '#/blog'); await p.waitForTimeout(1200); const id = await postId(p);
  await p.goto(base + '#/blog/' + id); await p.waitForSelector('.xl .xl-go');
  const seen = []; await p.exposeFunction('__seen', t => seen.push(t));
  await p.evaluate(() => { const o = new MutationObserver(() => window.__seen(document.querySelector('.xl .xl-st').textContent)); o.observe(document.querySelector('.xl .xl-st'), { childList: true, characterData: true, subtree: true }); });
  await p.click('.xl .xl-go'); await p.waitForFunction(() => !document.querySelector('.xl .xl-tg').hidden, null, { timeout: 6000 }).catch(() => { });
  ok('descărcarea modelului arată „Przygotowywanie tłumaczenia… 50%”', seen.some(t => /Przygotowywanie tłumaczenia… 50%/.test(t)), seen.slice(0, 5)); ok('apoi „Tłumaczenie… N%”', seen.some(t => /^Tłumaczenie… \d+%$/.test(t)), seen.slice(0, 8));
  await c.close();
}
{ // limbă cu articole traduse (fr) sau română: fără panou
  for (const L of ['fr', 'ro']) { const { c, p } = await ctx({ lang: L, tr: 'available', name: 'xl-no-' + L }); await p.goto(base + '#/blog'); await p.waitForTimeout(1200); const id = await postId(p); await p.goto(base + '#/blog/' + id); await p.waitForTimeout(800); ok('limba ' + L + ': fără panou de traducere pe articol', !(await p.$('.xl')) && !(await p.$('.note.artro'))); await c.close(); }
  // limbă fără articole traduse, dar RTL: yi — traducerea primește dir=rtl
  const { c, p } = await ctx({ lang: 'yi', tr: 'available', name: 'xl-yi', noart: 'yi' }); await p.goto(base + '#/blog'); await p.waitForTimeout(1200); const id = await postId(p); await p.goto(base + '#/blog/' + id); await p.waitForSelector('.xl .xl-go');
  const before = await p.evaluate(() => [document.querySelector('main h1').dir, document.querySelector('main h1').lang]); await p.click('.xl .xl-go'); await p.waitForFunction(() => !document.querySelector('.xl .xl-tg').hidden, null, { timeout: 6000 }).catch(() => { });
  const after = await p.evaluate(() => [document.querySelector('main h1').dir, document.querySelector('main h1').lang, document.querySelector('#readable > p') && document.querySelector('#readable > p').dir]); await p.click('.xl .xl-tg');
  const back = await p.evaluate(() => [document.querySelector('main h1').dir, document.querySelector('main h1').lang]);
  ok('yi: original ro cu dir=ltr, traducerea cu dir=rtl, revenire la ltr', before.join() === 'ltr,ro' && after.join() === 'rtl,yi,rtl' && back.join() === 'ltr,ro', [before, after, back]); await c.close();
}

/* ───────── 5. postări sociale ───────── */
{ // limbă fără dicționar de postări (latina: niciun model automat o acoperă): postările rămân în original; traducere locală din browser
  const L = 'la'; ok('social: ' + L + ' nu are dicționar de postări (nu e în SOCL)', !SOCL.includes(L), SOCL);
  const { c, p } = await ctx({ lang: L, tr: 'available', name: 'xl-soc' });
  await p.goto(base + '#/social'); await p.waitForSelector('#infGrid .soc', { timeout: 8000 }).catch(() => { }); await p.waitForTimeout(600);
  const s0 = await p.evaluate(() => ({ n: document.querySelectorAll('#infGrid .soc').length, langs: [...new Set([...document.querySelectorAll('#infGrid .soc')].map(e => e.lang))], dir: [...new Set([...document.querySelectorAll('#infGrid .soc')].map(e => e.getAttribute('dir')))], panel: !!document.querySelector('.xl'), hint: document.querySelector('.xl .xl-h') && document.querySelector('.xl .xl-h').textContent }));
  ok('social: postările au lang real (nu doar ro)', s0.n > 5 && s0.langs.length >= 1 && s0.dir.join() === 'auto', s0);
  if (s0.panel) {
    ok('social: indiciul despre limba postărilor (în limba interfeței)', s0.hint === trU(L, LANGHINT) && s0.hint !== LANGHINT, s0.hint);
    await p.click('.xl .xl-go'); await p.waitForFunction(() => !document.querySelector('.xl .xl-tg').hidden, null, { timeout: 8000 }).catch(() => { });
    const s1 = await p.evaluate(l => { const els = [...document.querySelectorAll('#infGrid .soc')]; const pre = new RegExp('^«' + l + '» '); return { tr: els.filter(e => pre.test(e.textContent)).length, same: els.filter(e => !pre.test(e.textContent)).map(e => e.lang), n: els.length, calls: window.__trcalls }; }, L);
    ok('social: doar postările din altă limbă sunt traduse (restul rămân)', s1.tr > 0 && s1.same.every(l => l !== L), s1);
    await p.evaluate(() => document.querySelector('#moreSoc') && document.querySelector('#moreSoc').click()); await p.waitForTimeout(1500);
    const s2 = await p.evaluate(l => { const els = [...document.querySelectorAll('#infGrid .soc')]; const pre = new RegExp('^«' + l + '» '); return { n: els.length, pending: els.filter(e => e.lang && e.lang !== l && !pre.test(e.textContent)).length }; }, L);
    ok('social: postările încărcate ulterior se traduc automat', s2.n > 18 && s2.pending === 0, s2);
    await p.click('.xl .xl-tg'); ok('social: „Arată originalul” readuce toate textele', await p.evaluate(l => [...document.querySelectorAll('#infGrid .soc')].every(e => !new RegExp('^«' + l + '» ').test(e.textContent)), L));
  } else ok('social: panou de traducere prezent (există postări în altă limbă)', false, s0);
  await c.close();
}
/* citește starea postărilor afișate: câte diferă de textul original (scurtat ca în card), limbile lor și panoul */
const socState = (p, root) => p.evaluate(r => {
  const els = [...document.querySelectorAll(r + ' .soc[data-pid]')], src = {}; ((window.EDART_SOCIAL && window.EDART_SOCIAL.items) || []).forEach(x => { src[x.id] = (x.text || '').trim(); });
  const sh = o => o.length > 320 ? o.slice(0, 320).replace(/\s+\S*$/, '') + '…' : o;
  const chg = els.filter(e => e.textContent !== sh(src[e.dataset.pid] || ''));
  const q = k => document.querySelector(r + ' .xl ' + k) || document.querySelector('.xl ' + k);
  return { n: els.length, chg: chg.length, langs: [...new Set(chg.map(e => e.lang))], hint: q('.xl-h') && q('.xl-h').textContent, tg: q('.xl-tg') && q('.xl-tg').textContent, tgHidden: q('.xl-tg') && q('.xl-tg').hidden, goHidden: q('.xl-go') && q('.xl-go').hidden };
}, root);
for (const L of ['fr', 'ro', 'en']) { // limbi cu dicționar de postări: traducere automată implicită, etichetă, „Arată originalul”
  ok('social ' + L + ': limba e în SOCL și are fișierul i18n/social/' + L + '.json', SOCL.includes(L) && fs.existsSync(new URL('../i18n/social/' + L + '.json', import.meta.url)), SOCL);
  const { c, p } = await ctx({ lang: L, tr: 'none', name: 'soc-dict-' + L });
  await p.goto(base + (L === 'en' ? '#/social/facebook' : '#/social')); await p.waitForSelector('#infGrid .soc', { timeout: 15000 }).catch(() => { }); // primele postări Instagram sunt în engleză; cele de pe Facebook, în română
  await p.waitForFunction(() => { const t = document.querySelector('.xl .xl-tg'); return t && !t.hidden; }, null, { timeout: 15000 }).catch(() => { });
  const a = await socState(p, '#infGrid');
  ok('social ' + L + ': postările din altă limbă apar traduse (≥ jumătate din cele afișate, lang=' + L + ')', a.n >= 6 && a.chg >= (L === 'en' ? 1 : a.n * 0.4) && a.langs.every(x => x === L), a);
  ok('social ' + L + ': eticheta „traducere automată (NLLB-200)” în limba interfeței', a.hint === trU(L, SOCHINT) && /NLLB-200/.test(a.hint), a.hint);
  ok('social ' + L + ': butonul „Arată originalul” (în limba interfeței), fără buton de traducere locală', a.tg === trU(L, 'Arată originalul') && a.goHidden === true, a);
  await p.click('.xl .xl-tg'); await p.waitForTimeout(200);
  const b2 = await socState(p, '#infGrid');
  ok('social ' + L + ': „Arată originalul” readuce textele originale', b2.chg === 0 && b2.tg === trU(L, 'Arată traducerea'), b2);
  await p.evaluate(() => document.querySelector('#moreSoc') && document.querySelector('#moreSoc').click()); await p.waitForTimeout(800);
  const b3 = await socState(p, '#infGrid');
  ok('social ' + L + ': postările încărcate în modul „original” rămân originale', b3.n > a.n && b3.chg === 0, b3);
  await p.click('.xl .xl-tg'); await p.waitForTimeout(200);
  const b4 = await socState(p, '#infGrid');
  ok('social ' + L + ': „Arată traducerea” traduce din nou, inclusiv postările încărcate ulterior', b4.chg > a.chg && b4.langs.every(x => x === L) && b4.tg === trU(L, 'Arată originalul'), b4);
  await c.close();
}
{ // căutarea: după ce dicționarul de postări e încărcat, se potrivește și se afișează textul tradus (nu doar originalul)
  const { c, p } = await ctx({ lang: 'fr', tr: 'none', name: 'soc-search' });
  await p.goto(base + '#/social'); await p.waitForSelector('#infGrid .soc[data-xl]', { timeout: 15000 }).catch(() => { }); await p.waitForTimeout(300);
  await p.click('#btnSearch'); await p.fill('#q', 'à la recherche de la lumière'); await p.waitForTimeout(300);
  const q = await p.evaluate(() => [...document.querySelectorAll('#qres a')].map(a => ({ h: a.getAttribute('href'), t: a.textContent })));
  ok('căutare: postarea se găsește după textul tradus și fragmentul e în limba interfeței', q.some(x => x.h === '#/social/instagram' && /^À la recherche de la lumière/.test(x.t)), q.slice(0, 3));
  await c.close();
}
{ // banda „Din social” de pe prima pagină: aceeași traducere, aceeași etichetă
  const { c, p } = await ctx({ lang: 'fr', tr: 'none', name: 'soc-dict-home' });
  await p.goto(base); await p.evaluate(() => { const e = document.querySelector('#socialHome'); e && e.scrollIntoView(); }); await p.waitForSelector('#socialHome .soc', { timeout: 20000 }).catch(() => { });
  await p.waitForFunction(() => !!document.querySelector('#socialHome .xl .xl-tg'), null, { timeout: 15000 }).catch(() => { });
  const h = await socState(p, '#socialHome');
  ok('social home: panoul cu etichetă apare în banda de pe prima pagină și postările sunt traduse', h.n >= 1 && h.chg >= 1 && h.hint === trU('fr', SOCHINT) && h.tg === trU('fr', 'Arată originalul'), h);
  await p.click('#socialHome .xl .xl-tg'); await p.waitForTimeout(200);
  const h2 = await socState(p, '#socialHome'); ok('social home: „Arată originalul” funcționează și în bandă', h2.chg === 0, h2);
  await c.close();
}
{ // dicționar indisponibil (404): postările rămân în original, cu panoul de traducere locală
  const { c, p } = await ctx({ lang: 'fr', tr: 'available', name: 'soc-dict-404' });
  await p.route('**/i18n/social/fr.json*', r => r.fulfill({ status: 404, body: '' }));
  await p.goto(base + '#/social'); await p.waitForSelector('#infGrid .soc', { timeout: 15000 }).catch(() => { }); await p.waitForTimeout(1200);
  const f = await socState(p, '#infGrid');
  ok('social: fără dicționar, postările rămân originale și apare panoul de traducere locală', f.n >= 6 && f.chg === 0 && f.hint === trU('fr', LANGHINT) && f.goHidden === false, f); await c.close();
}
/* ───────── 6. pagini statice prerandate ───────── */
{ // articole statice: limbile cu articole scrise → fără notă și fără lang=ro; celelalte → română + notă
  for (const L of READY.filter(c => c !== 'ro')) {
    const h = await fetch(base + L + '/articol/fotografii-simple/').then(x => x.text());
    const own = ARTL.includes(L), hasNote = /class="note artro"/.test(h), roDiv = /<div id="readable" lang="ro"/.test(h), hl = new RegExp('<html lang="' + L + '(?:-[A-Z][a-z]{3})?"').test(h);   /* zh → zh-Hans, sr → sr-Cyrl */
    ok('static /' + L + '/articol/…: ' + (own ? 'articol tradus (fără notă, fără lang=ro)' : 'rămâne în română, cu notă'), hl && (own ? !hasNote && !roDiv : hasNote && roDiv), { hl, hasNote, roDiv });
  }
}
{ // articole traduse automat (ARTM): nota apare doar la ele, cu link spre originalul românesc; în aplicație și în paginile statice
  for (const L of READY.filter(c => c !== 'ro' && ARTL.includes(c))) {
    const h = await fetch(base + L + '/articol/fotografii-simple/').then(x => x.text()), mt = ARTM.includes(L);
    const has = /<p class="note artmt">/.test(h) && /<a href="\/articol\/fotografii-simple\/" data-lgro="1">/.test(h);
    ok('static /' + L + '/articol/…: ' + (mt ? 'notă „traducere automată” + link spre original' : 'fără notă de traducere automată'), mt === has, { mt, has });
  }
  const L = ARTM[0];
  if (!L) ok('ARTM: nicio limbă cu articole traduse automat (testul omis)', true);
  else {
    { const { c, p } = await ctx({ lang: L, name: 'artmt-spa' });
      await p.goto(base + '#/blog/fotografii-simple'); await p.waitForSelector('.note.artmt').catch(() => { }); await p.waitForTimeout(400);
      const s = await p.evaluate(() => ({ n: document.querySelectorAll('.note.artmt').length, a: !!document.querySelector('.note.artmt a[data-lgro]'), lang: document.documentElement.lang, art: !!document.querySelector('#readable'), ro: !!document.querySelector('.note.artro') }));
      ok('ARTM /' + L + ': în aplicație apare nota „traducere automată” + linkul spre original', s.n === 2 && s.a && s.lang === L && s.art && !s.ro, s);
      await p.click('.note.artmt a[data-lgro]'); await p.waitForFunction(() => document.documentElement.lang === 'ro', null, { timeout: 6000 }).catch(() => { }); await p.waitForTimeout(600);
      const t = await p.evaluate(() => ({ lang: document.documentElement.lang, hash: location.hash, n: document.querySelectorAll('.note.artmt').length, art: !!document.querySelector('#readable') }));
      ok('ARTM: click pe „Citește originalul” (aplicație) → același articol în română, fără notă', t.lang === 'ro' && /blog\/fotografii-simple/.test(t.hash) && t.n === 0 && t.art, t);
      await c.close(); }
    { const { c, p } = await ctx({ lang: null, name: 'artmt-static' });
      await p.goto(base + L + '/articol/fotografii-simple/'); await p.waitForSelector('.note.artmt a[data-lgro]').catch(() => { }); await p.waitForTimeout(400);
      await p.click('.note.artmt a[data-lgro]'); await p.waitForFunction(() => document.documentElement.lang === 'ro', null, { timeout: 6000 }).catch(() => { }); await p.waitForTimeout(500);
      const t = await p.evaluate(() => ({ path: location.pathname, lang: document.documentElement.lang, n: document.querySelectorAll('.note.artmt').length }));
      ok('ARTM: click pe „Citește originalul” (pagină statică) → /articol/…/ în română', t.path === '/articol/fotografii-simple/' && t.lang === 'ro' && t.n === 0, t);
      await c.close(); }
  }
}
{ // static, articol rămas în română: nota, panoul de traducere locală, subsolul (doar dacă există o limbă fără articole)
  const L = NOART;
  if (!L) ok('static: toate limbile au articole scrise (blocul cu traducere locală omis)', true);
  else {
  const { c, p } = await ctx({ lang: null, tr: 'available', name: 'static-art', locale: 'ro-RO' });
  await p.goto(base + L + '/articole/'); await p.waitForTimeout(500);
  const href = await p.evaluate(() => { const a = document.querySelector('a[href*="articol/"]'); return a && a.getAttribute('href'); });
  await p.goto(base + (href || '').replace(/^\//, '')); await p.waitForSelector('.note.artro').catch(() => { }); await p.waitForTimeout(500);
  const s = await p.evaluate(() => ({ url: location.pathname, note: !!document.querySelector('.note.artro'), rd: !!document.querySelector('#readable'), rl: document.querySelector('#readable') && document.querySelector('#readable').lang, h1: document.querySelector('h1').lang, panel: !!document.querySelector('.xl .xl-go'), foot: [...document.querySelectorAll('#lgFoot a')].slice(0, 4).map(a => a.getAttribute('href')), n: document.querySelectorAll('#lgFoot a').length, cur: document.querySelector('#lgFoot [aria-current]') && document.querySelector('#lgFoot [aria-current]').getAttribute('hreflang') }));
  ok('static /' + L + '/articol/…: nota, #readable, lang=ro, panoul de traducere', s.note && s.rd && s.rl === 'ro' && s.h1 === 'ro' && s.panel, s);
  ok('static: subsol cu 30 de linkuri către aceeași pagină în fiecare limbă', s.n === 30 && s.foot[0] === s.url.replace(new RegExp('^/' + L + '/'), '/') && s.foot[2] === s.url.replace(new RegExp('^/' + L + '/'), '/fr/') && s.cur === L, s);
  await p.click('.xl .xl-go'); await p.waitForFunction(() => !document.querySelector('.xl .xl-tg').hidden, null, { timeout: 6000 }).catch(() => { });
  ok('static: traducerea locală funcționează și aici', await p.evaluate(l => new RegExp('^«' + l + '» ').test(document.querySelector('h1').textContent) && document.querySelectorAll('#readable > *').length > 2, L));
  await p.click('#lgFoot a[hreflang="de"]'); await p.waitForTimeout(900);
  ok('static: click pe limbă din subsol → aceeași pagină în germană', /^\/de\/articol/.test(await p.evaluate(() => location.pathname)) && await p.evaluate(() => document.documentElement.lang) === 'de', await p.evaluate(() => location.pathname));
  await c.close();
  }
}
{ // prima pagină din aplicație în temele alternative (hero-ul vechi: galerie, hârtie, contrast) și mesajul din „Verifică actualizări”: niciun text românesc în limbile traduse.
  // (Lacună reală găsită într-o revizuire: aceste ramuri nu erau vizitate de colectarea textelor, deci rămâneau în română în toate limbile.)
  const ROHERO = ['Vezi portofoliul', 'Cursuri IA', 'lucrări și modele', 'categorii de produse', 'expoziții personale', 'Artist vizual', 'formator IA', 'Semnează', 'Calculatorul de mai jos', 'Arta lui Eugen Demetercă', 'Ești la zi'];
  for (const L of ['fr', 'ja', 'yi']) {
    for (const th of ['galerie', 'hartie', 'contrast']) {
      const { c, p } = await ctx({ name: 'hero-' + L + '-' + th });
      await c.addInitScript(([l, t]) => { try { localStorage.setItem('edart.lang', JSON.stringify(l)); localStorage.setItem('edart.theme', JSON.stringify(t)); localStorage.setItem('edart.lgsug', '1'); } catch (e) { } }, [L, th]);
      await p.goto(base + '#/'); await p.waitForSelector('.hero', { timeout: 6000 }).catch(() => { }); await p.waitForTimeout(900);
      const r = await p.evaluate(rs => { const t = document.querySelector('#app').innerText; return { theme: document.documentElement.dataset.theme, hero: !!document.querySelector('.hero:not(.ath)'), left: rs.filter(x => t.includes(x)), n: t.length }; }, ROHERO);
      ok('prima pagină, tema ' + th + ', limba ' + L + ': hero-ul vechi, fără text românesc', r.theme === th && r.hero && !r.left.length && r.n > 300, r);
      if (th === 'galerie') { // „Verifică actualizări”: mesajul (toast) apare în limba paginii
        await p.click('#btnAspect'); await p.waitForTimeout(500); await p.click('#btnRefresh'); await p.waitForSelector('.toast', { timeout: 6000 }).catch(() => { });
        const tt = await p.evaluate(() => ((document.querySelector('.toast') || {}).textContent || '').trim());
        ok('„Verifică actualizări” în ' + L + ': mesajul este tradus', tt && tt === trU(L, 'Ești la zi.'), [tt, trU(L, 'Ești la zi.')]);
      }
      await c.close();
    }
  }
}
{ // root ro: lista statică din HTML (fără JS) și 404
  const r = await fetch(base).then(x => x.text()); const m = /<ul id="lgFoot" data-notr>([\s\S]*?)<\/ul>/.exec(r);
  ok('rădăcina servește lista de limbi cu linkuri reale (fără JS)', m && (m[1].match(/<a href="\/[a-z]*\/?"[^>]*hreflang=/g) || []).length === 30, m && m[1].slice(0, 200));
  const hl = (r.match(/<link rel="alternate" hreflang=/g) || []).length; ok('rădăcina păstrează hreflang în <head> (30 + x-default)', hl === 31, hl);
  const f = await fetch(base + '404.html').then(x => x.text()); const m2 = /<ul id="lgFoot" data-notr>([\s\S]*?)<\/ul>/.exec(f);
  ok('404: lista de limbi duce la paginile de start ale limbilor', m2 && /href="\/fr\/"/.test(m2[1]) && /href="\/"/.test(m2[1]), m2 && m2[1].slice(0, 120));
  const j = await fetch(base + 'ja/').then(x => x.text()); ok('/ja/: lista de limbi conține 30 de linkuri și marchează ja', (j.match(/hreflang="[a-z]+"[^>]*>/g) || []).length >= 30 && /hreflang="ja" aria-current="true"/.test(j));
}

await b.close();
const bad = res.filter(r => !r[0]);
for (const r of res) console.log((r[0] ? 'ok   ' : 'FAIL ') + r[1]);
console.log('\n' + (res.length - bad.length) + '/' + res.length + ' trec; ERORI consolă:', errs.length, errs.slice(0, 8));
process.exit(bad.length || errs.length ? 1 : 0);
