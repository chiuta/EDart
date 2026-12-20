// Teste de accesibilitate (tastatură, focus, mișcare, e-mail, ferestre). Documentație: docs/a11y.md
// Rulare: node tools/a11y-test.mjs [http://127.0.0.1:8791/]   (site construit cu tools/build-site.sh + server static)
import { chromium } from './pw.mjs';
const base = (process.argv[2] || 'http://127.0.0.1:8791/').replace(/\/?$/, '/');
const b = await chromium.launch({ args: ['--no-sandbox'] });
let bad = 0, nr = 0; const errs = [];
const ok = (name, cond, extra) => { nr++; if (!cond) bad++; console.log((cond ? 'ok   ' : 'FAIL ') + name + (cond ? '' : '  ← ' + JSON.stringify(extra))); };

async function open(path, o = {}) {
  const ctx = await b.newContext({ viewport: { width: o.w || 1280, height: o.h || 900 }, reducedMotion: o.reduce ? 'reduce' : 'no-preference', permissions: o.noClipboard ? [] : ['clipboard-read', 'clipboard-write'] });
  await ctx.addInitScript(([ls, fail, noclip]) => {
    try { for (const k in ls) localStorage.setItem('edart.' + k, JSON.stringify(ls[k])); } catch (e) { }
    if (fail) document.execCommand = () => false;
    if (noclip) Object.defineProperty(navigator, 'clipboard', { value: undefined, configurable: true });
  }, [Object.assign({ lang: 'ro' }, o.ls || {}), !!o.copyFails, !!o.noClipboard]);
  const p = await ctx.newPage(); p.mailto = [];
  p.on('pageerror', e => errs.push(path + ': ' + e.message)); p.on('console', m => { if (m.type() === 'error') errs.push(path + ': ' + m.text()); });
  const cdp = await ctx.newCDPSession(p); await cdp.send('Page.enable'); cdp.on('Page.frameRequestedNavigation', e => { if (/^mailto:/i.test(e.url)) p.mailto.push(e.url); });
  await p.goto(base.replace(/\/$/, '') + path, { waitUntil: 'load' }); await p.waitForTimeout(o.wait || 1300); p.ctx = ctx; return p;
}
const changed = (p, ms = 1500) => p.evaluate(async ms => { // câți pixeli ai mozaicului se schimbă în `ms` și cât din canvas e pictat
  const c = document.querySelector('#hero'), g = c.getContext('2d'), w = c.width, h = c.height, s = () => g.getImageData(0, 0, w, h).data, a = s();
  await new Promise(r => setTimeout(r, ms)); const d = s(); let ch = 0, nz = 0;
  for (let i = 0; i < a.length; i += 4) { if (a[i] !== d[i] || a[i + 1] !== d[i + 1] || a[i + 2] !== d[i + 2]) ch++; if (d[i + 3] > 0) nz++; }
  return { ch, painted: nz / (w * h) };
}, ms);
const clip = p => p.evaluate(() => navigator.clipboard.readText().catch(() => 'ERR'));

/* 1) „Sari la conținut”: nu iese din pagină, mută focusul în <main>, nu apare „Pagină negăsită” */
console.log('--- 1) link „Sari la conținut”');
for (const [path, lang] of [['/', 'ro'], ['/#/despre', 'ro'], ['/ja/', 'ja'], ['/ja/despre/', 'ja'], ['/yi/', 'yi'], ['/de/lucrare/melting-ballerina-i1/', 'de']]) {
  const p = await open(path, { ls: { lang } }); const h1 = () => p.evaluate(() => (document.querySelector('h1') || {}).textContent), url0 = p.url(), t0 = await h1();
  const a0 = await p.evaluate(() => document.activeElement.tagName); await p.keyboard.press('Tab'); const a1 = await p.evaluate(() => document.activeElement.className); await p.keyboard.press('Enter'); await p.waitForTimeout(400);
  const a2 = await p.evaluate(() => { const a = document.activeElement; return a.tagName + '#' + a.id; });
  ok(`${path}: la încărcare focusul nu e pe <main>; Tab → skip; Enter → main#app; URL și h1 neschimbate`, a0 === 'BODY' && a1 === 'skip' && a2 === 'MAIN#app' && p.url() === url0 && (await h1()) === t0, { a0, a1, a2, url: p.url(), t0 });
  await p.ctx.close();
}
{ const p = await open('/#app'); ok('/#app (legătură directă) → prima pagină, fără #app în adresă', !/#app/.test(p.url()) && await p.evaluate(() => !!document.querySelector('.hero')), p.url()); await p.ctx.close(); }

/* 2) numele accesibil al butonului de limbă conține textul vizibil (WCAG 2.5.3) */
console.log('--- 2) buton limbă: etichetă în nume');
for (const lang of ['ro', 'ja', 'yi', 'de']) {
  const p = await open('/#/', { ls: { lang } }); const r = await p.evaluate(() => { const e = document.querySelector('#btnLang'); return { vis: document.querySelector('#btnLangC').textContent.trim(), name: e.getAttribute('aria-label') }; });
  ok(`${lang}: nume „${r.name}” conține textul vizibil „${r.vis}”`, r.name && r.name.toLowerCase().includes(r.vis.toLowerCase()), r); await p.ctx.close();
}

/* 3) hero: mișcare redusă / animații oprite / buton Pauză / filă ascunsă / în afara ecranului */
console.log('--- 3) hero (mozaic)');
{ const p = await open('/#/'); const d = await changed(p), bt = await p.evaluate(() => { const e = document.querySelector('.hero-ctl'); return e && { pressed: e.getAttribute('aria-pressed'), name: e.getAttribute('aria-label'), w: e.offsetWidth }; });
  ok('normal: mozaicul se mișcă, canvasul e pictat, butonul „Pauză” există (aria-pressed=false, nume, ≥24px)', d.ch > 0 && d.painted > .03 && bt && bt.pressed === 'false' && bt.name && bt.w >= 24, { d, bt });
  await p.click('.hero-ctl'); await p.waitForTimeout(300); const d2 = await changed(p, 1000), st = await p.evaluate(() => localStorage.getItem('edart.hero'));
  ok('buton Pauză: 0 pixeli schimbați, cadru rămas pictat, aria-pressed=true, memorat în edart.hero', d2.ch === 0 && d2.painted > .03 && st === 'false' && await p.evaluate(() => document.querySelector('.hero-ctl').getAttribute('aria-pressed') === 'true'), { d2, st });
  await p.reload({ waitUntil: 'load' }); await p.waitForTimeout(1200); ok('pauza se păstrează după reîncărcare', (await changed(p, 900)).ch === 0, null);
  await p.focus('.hero-ctl'); await p.keyboard.press('Enter'); await p.waitForTimeout(300); ok('tastatură: Enter pe buton → mozaicul pornește din nou', (await changed(p, 900)).ch > 0, null);
  const hid = v => p.evaluate(v => { Object.defineProperty(document, 'hidden', { configurable: true, get: () => v }); document.dispatchEvent(new Event('visibilitychange')); }, v);
  await hid(true); await p.waitForTimeout(250); ok('filă ascunsă (visibilitychange) → fără animație', (await changed(p, 800)).ch === 0, null); await hid(false); await p.waitForTimeout(300); ok('filă vizibilă → animația repornește', (await changed(p, 800)).ch > 0, null);
  await p.evaluate(() => { document.documentElement.style.scrollBehavior = 'auto'; window.scrollTo(0, 3500); }); await p.waitForTimeout(500);
  const off = await p.evaluate(async () => { const c = document.querySelector('#hero'), g = c.getContext('2d'), s = () => g.getImageData(0, 0, c.width, c.height).data, a = s(); await new Promise(r => setTimeout(r, 900)); const d = s(); for (let i = 0; i < a.length; i++) if (a[i] !== d[i]) return false; return true; });
  ok('hero în afara ecranului → fără redesenare (IntersectionObserver)', off, null); await p.ctx.close(); }
for (const [nume, o] of [['prefers-reduced-motion', { reduce: true }], ['animații oprite (edart.motion=false)', { ls: { motion: false } }], ['temă întunecată + mișcare redusă', { reduce: true, ls: { theme: 'galerie' } }]]) {
  const p = await open('/#/', o); const d = await changed(p);
  ok(`${nume}: un singur cadru static (0 pixeli schimbați în 1,5 s), canvas pictat (${(d.painted * 100).toFixed(0)}%)`, d.ch === 0 && d.painted > .03, d);
  if (o.reduce) { const px = () => p.evaluate(() => { const c = document.querySelector('#hero'), d = c.getContext('2d').getImageData(0, 0, c.width, c.height).data; let s = 0; for (let i = 0; i < d.length; i += 7) s = (s * 31 + d[i]) % 1e9; return s; }); const a = await px(); await p.mouse.move(300, 250); await p.mouse.move(700, 450, { steps: 8 }); await p.waitForTimeout(300); ok(`${nume}: mouse-ul nu schimbă mozaicul`, a === await px(), null); }
  await p.ctx.close();
}

/* 4) coș și e-mail */
console.log('--- 4) coș, contact, e-mail');
{ const p = await open('/#/portofoliu/limitata'); ok('prima vizită: edart.cart nu există în localStorage', await p.evaluate(() => localStorage.getItem('edart.cart') === null), null);
  await p.click('button.pick >> nth=0'); await p.waitForSelector('.viewer.ss .ssadd'); await p.click('.viewer.ss .ssadd'); await p.waitForTimeout(250); ok('după adăugare: edart.cart scris', await p.evaluate(() => !!localStorage.getItem('edart.cart')), null);
  await p.keyboard.press('Escape'); await p.goto(base + '#/cerere'); await p.waitForTimeout(500);
  await p.click('#copyCart'); await p.waitForTimeout(350); const st = await p.evaluate(() => document.querySelector('#cartStat').textContent);
  ok('Copiază textul: clipboard + confirmare în regiunea aria-live', /Aș dori o ofertă/.test(await clip(p)) && /copiat/i.test(st) && await p.evaluate(() => document.querySelector('#cartStat').getAttribute('aria-live') === 'polite'), st);
  await p.click('#clearCart'); await p.waitForTimeout(300); ok('după „Golește”: cheia edart.cart a dispărut', await p.evaluate(() => localStorage.getItem('edart.cart') === null), null); await p.ctx.close(); }
{ const cart = Array.from({ length: 36 }, (_, k) => ({ id: 'i' + (1 + k % 10), oi: 0, cotton: k % 3 === 0, q: 1 + k % 4, extra: k % 2 ? 'dimensiune specială ' + k : '' }));
  const p = await open('/#/cerere', { ls: { cart } }); await p.click('#copyCart'); await p.waitForTimeout(350); const full = await clip(p); await p.click('#mailCart'); await p.waitForTimeout(1800);
  const u = p.mailto[0] || '', body = u ? decodeURIComponent(/&body=(.*)$/.exec(u)[1]) : '';
  ok(`cerere lungă (${full.length} caractere): linkul mailto ≤ 1800, începutul textului + notă că restul e copiat`, u && u.length <= 1800 && full.startsWith(body.slice(0, 80)) && /copiat în clipboard/.test(body) && /prea lung/.test(await p.evaluate(() => document.querySelector('#cartStat').textContent)), { len: u.length, tail: body.slice(-120) });
  ok('cerere lungă: tăiat la capăt de rând (fără „•” rămas singur)', !/•\s*$/.test(body.split('\n\n[Textul')[0]), body.slice(-160)); await p.ctx.close(); }
{ const cart = Array.from({ length: 36 }, (_, k) => ({ id: 'i' + (1 + k % 10), oi: 0, cotton: false, q: 1, extra: 'notă ' + k }));
  const p = await open('/#/cerere', { ls: { cart }, noClipboard: true, copyFails: true }); await p.click('#mailCart'); await p.waitForTimeout(1800);
  const r = await p.evaluate(() => { const x = document.querySelector('#cartFull'); return { hidden: x.hidden, sel: x.selectionEnd - x.selectionStart, len: x.value.length, focus: document.activeElement === x, st: document.querySelector('#cartStat').textContent }; });
  ok('copiere eșuată: caseta cu textul complet apare selectată și cu focus; mesajul live spune ce să facă', !r.hidden && r.len > 3000 && r.sel === r.len && r.focus && /Ctrl\+C/.test(r.st), r); await p.ctx.close(); }
{ const p = await open('/#/contact'); const t = await p.evaluate(() => document.body.innerText);
  ok('contact: textul „Formularul deschide aplicația ta de e-mail; nu trimitem date către niciun server” păstrat', /Formularul deschide aplicația ta de e-mail; nu trimitem date către niciun server/.test(t), null);
  await p.fill('#cn', 'Ana Test'); await p.fill('#ce', 'ana@example.com'); await p.fill('#cm', 'Salut, vreau detalii.'); await p.click('#cform button[type=submit]'); await p.waitForTimeout(400);
  ok('contact: se deschide mailto scurt + confirmare în regiunea live', p.mailto.length === 1 && p.mailto[0].length < 1800 && /e-mail/i.test(await p.evaluate(() => document.querySelector('#cstat').textContent)), p.mailto.map(x => x.length));
  await p.click('#copyMsg'); await p.waitForTimeout(350); ok('contact: „Copiază textul” pune mesajul în clipboard', /Salut, vreau detalii\./.test(await clip(p)), null); await p.ctx.close(); }

/* 5) ferestre: dialogul de limbă, prezentarea (slideshow), meniul de distribuire, lightbox */
console.log('--- 5) ferestre');
{ const p = await open('/#/despre'); await p.focus('#btnLang'); await p.keyboard.press('Enter'); await p.waitForSelector('#dlgLang[open]');
  const seq = []; for (let i = 0; i < 40; i++) { await p.keyboard.press('Tab'); seq.push(await p.evaluate(() => !!document.activeElement.closest('#dlgLang'))); }
  ok('dialog limbă: focusul rămâne în dialog la 40×Tab', seq.every(Boolean), seq.filter(x => !x).length);
  await p.keyboard.type('fr'); await p.keyboard.press('Escape'); await p.waitForTimeout(250); ok('dialog limbă: Escape închide, focusul revine pe #btnLang', await p.evaluate(() => !document.querySelector('#dlgLang').open && document.activeElement.id === 'btnLang'), null); await p.ctx.close(); }
{ const p = await open('/#/portofoliu/limitata'); await p.focus('button.pick'); const op = await p.evaluate(() => document.activeElement.dataset.open); await p.keyboard.press('Enter'); await p.waitForSelector('.viewer.ss'); await p.waitForTimeout(500);
  const o = await p.evaluate(() => { const v = document.querySelector('.viewer.ss'); return { role: v.getAttribute('role'), modal: v.getAttribute('aria-modal'), name: v.getAttribute('aria-label'), inside: v.contains(document.activeElement), inert: ['main', 'header', 'footer'].every(s => document.querySelector(s).inert) }; });
  ok('slideshow: role=dialog, aria-modal, nume, focus în interior la deschidere, fundalul inert', o.role === 'dialog' && o.modal === 'true' && o.name && o.inside && o.inert, o);
  const seq = []; for (let i = 0; i < 40; i++) { await p.keyboard.press('Tab'); seq.push(await p.evaluate(() => !!document.activeElement.closest('.viewer.ss'))); } ok('slideshow: focusul rămâne în fereastră la 40×Tab', seq.every(Boolean), seq.filter(x => !x).length);
  await p.focus('.viewer.ss [data-ss=snd]'); const a0 = await p.evaluate(() => document.querySelector('[data-ss=snd]').getAttribute('aria-pressed')); await p.keyboard.press('Space'); ok('slideshow: Space pe un buton îl activează (nu pornește/oprește redarea)', a0 !== await p.evaluate(() => document.querySelector('[data-ss=snd]').getAttribute('aria-pressed')), a0);
  await p.click('.viewer.ss [data-ss=gal]'); await p.waitForTimeout(300); await p.keyboard.press('Escape'); await p.waitForTimeout(250); ok('Escape în galerie închide doar galeria; focusul revine pe butonul „galerie”', await p.evaluate(() => !!document.querySelector('.viewer.ss') && !document.querySelector('.ssgal') && document.activeElement.dataset.ss === 'gal'), null);
  await p.click('.viewer.ss [data-ss=share]'); await p.waitForTimeout(300); const m = await p.evaluate(() => { const s = document.querySelector('.sshare'); return s && { kids: [...s.children].every(c => c.getAttribute('role') === 'menuitem'), focus: !!s.querySelector(':focus') }; }); if (m) { ok('meniu distribuire: toate elementele au role=menuitem, focus pe prima opțiune', m.kids && m.focus, m); await p.keyboard.press('Escape'); await p.waitForTimeout(250); ok('Escape în meniu închide doar meniul; focus pe butonul „distribuie”', await p.evaluate(() => !!document.querySelector('.viewer.ss') && !document.querySelector('.sshare') && document.activeElement.dataset.ss === 'share'), null); }
  await p.keyboard.press('Escape'); await p.waitForTimeout(300); ok('Escape închide slideshow-ul; focusul revine pe cardul care l-a deschis', await p.evaluate(op => !document.querySelector('.viewer.ss') && document.activeElement.dataset.open === op, op), op);
  await p.click('button.pick >> nth=0'); await p.waitForSelector('.viewer.ss'); await p.waitForTimeout(400); await p.click('.viewer.ss [data-det]'); await p.waitForSelector('#dlgLight[open]'); await p.keyboard.press('Escape'); await p.waitForTimeout(300);
  ok('lightbox (Detalii): Escape îl închide, focusul revine pe cardul din pagină (nu pe BODY)', await p.evaluate(() => !document.querySelector('#dlgLight').open && document.activeElement !== document.body && !!document.activeElement.closest('main')), await p.evaluate(() => document.activeElement.tagName + '#' + document.activeElement.id)); await p.ctx.close(); }

/* 6) focus vizibil și neîntrerupt de overflow, în temele atelier / galerie / contrast */
console.log('--- 6) inele de focus');
for (const th of ['atelier', 'galerie', 'contrast']) for (const path of ['/#/', '/#/portofoliu/limitata', '/ja/']) {
  const p = await open(path, { ls: { theme: th, lang: path === '/ja/' ? 'ja' : 'ro' }, wait: 1500 }); const prob = []; const seen = new Set();
  for (let i = 0; i < 80; i++) {
    await p.keyboard.press('Tab'); const r = await p.evaluate(() => {
      const el = document.activeElement; if (!el || el === document.body) return null; const cs = getComputedStyle(el), rc = el.getBoundingClientRect(), ow = parseFloat(cs.outlineWidth) || 0, oo = parseFloat(cs.outlineOffset) || 0, has = cs.outlineStyle !== 'none' && ow > 0;
      const ext = has ? Math.max(0, ow + oo) : 0; let clipped = null;
      for (let a = el.parentElement; a && a !== document.documentElement; a = a.parentElement) { const c = getComputedStyle(a); if (c.overflow === 'visible' && c.overflowX === 'visible' && c.overflowY === 'visible') continue; const ar = a.getBoundingClientRect(); if (rc.left - ext < ar.left - .5 || rc.top - ext < ar.top - .5 || rc.right + ext > ar.right + .5 || rc.bottom + ext > ar.bottom + .5) { clipped = a.tagName + '.' + String(a.className).split(' ')[0]; break; } }
      return { k: el.tagName + el.id + el.className + (el.getAttribute('href') || el.textContent || '').slice(0, 20), nm: el.tagName + (el.className ? '.' + String(el.className).split(' ')[0] : ''), has, shadow: cs.boxShadow !== 'none', clipped };
    });
    if (!r) break; if (seen.has(r.k)) continue; seen.add(r.k); if ((!r.has && !r.shadow) || r.clipped) prob.push(r.nm + (r.clipped ? ' tăiat de ' + r.clipped : ' fără inel'));
  }
  ok(`${th} ${path}: ${seen.size} elemente focalizabile, toate cu inel vizibil și netăiat`, prob.length === 0, prob.slice(0, 5)); await p.ctx.close();
}

/* 7) banda portocalie: text mare și aldin (prag 3:1) chiar și la dimensiunea minimă a textului */
console.log('--- 7) banda portocalie');
for (const fs of [90, 100, 150]) {
  const p = await open('/#/', { ls: { fs } }); const m = await p.evaluate(() => { const e = document.querySelector('.marq-in'), cs = getComputedStyle(e), bg = getComputedStyle(e.parentElement).backgroundColor; return { size: parseFloat(cs.fontSize), weight: +cs.fontWeight, fg: cs.color, bg }; });
  const lum = s => { const [r, g, b] = s.match(/\d+/g).slice(0, 3).map(v => { v /= 255; return v <= .04045 ? v / 12.92 : Math.pow((v + .055) / 1.055, 2.4); }); return .2126 * r + .7152 * g + .0722 * b; }, a = lum(m.fg), c = lum(m.bg), ratio = (Math.max(a, c) + .05) / (Math.min(a, c) + .05);
  ok(`text ${fs}%: ${m.size.toFixed(1)}px/${m.weight} (≥18,66px și ≥700 = text mare), contrast ${ratio.toFixed(2)}:1 ≥ 3:1`, m.size >= 18.66 && m.weight >= 700 && ratio >= 3, m); await p.ctx.close();
}
await b.close();
ok('fără erori JS / de consolă în tot parcursul', errs.length === 0, errs.slice(0, 5));
console.log(`\n${nr - bad}/${nr} trec`); process.exit(bad ? 1 : 0);
