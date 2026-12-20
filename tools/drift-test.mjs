// Teste pentru tools/drift-check.mjs — fără dependențe (rulează cu executorul de teste încorporat în Node):
//   node --test tools/drift-test.mjs
// Folosesc pagini salvate (fragmente reduse, din răspunsurile reale ale edart.ro) din tools/fixtures/drift/ok și un
// instantaneu al datelor, tools/fixtures/drift/data.js, ca testele să nu depindă de prețurile curente din js/data.js.
// Testele „de rețea” pornesc un server local pe 127.0.0.1 (nu se face nicio cerere către edart.ro).
import test, { after } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import http from 'node:http';
import { execFile } from 'node:child_process';
import { fileURLToPath } from 'node:url';
import * as dc from './drift-check.mjs';

const AICI = path.dirname(fileURLToPath(import.meta.url));
const FX = path.join(AICI, 'fixtures/drift'), OK = path.join(FX, 'ok'), SCRIPT = path.join(AICI, 'drift-check.mjs');
const OPT = { data: path.join(FX, 'data.js'), known: path.join(FX, 'known.json'), acum: new Date('2026-12-20T12:00:00Z') };

/** Copie a paginilor „ok”, cu înlocuiri: mut = { 'limitata.html': [[căutat, înlocuit], …] } (text = prima apariție; RegExp cu /g = toate). */
function variante(mut = {}) {
  const dir = temp('drift-fx-');
  for (const f of fs.readdirSync(OK)) fs.copyFileSync(path.join(OK, f), path.join(dir, f));
  for (const [f, reguli] of Object.entries(mut)) {
    let s = fs.readFileSync(path.join(dir, f), 'utf8');
    for (const [a, b] of reguli) { const re = a instanceof RegExp; assert.ok(re ? new RegExp(a.source).test(s) : s.includes(a), `${f}: nu găsesc „${a}”`); s = s.replace(a, b); }
    fs.writeFileSync(path.join(dir, f), s);
  }
  return dir;
}
const TEMP = [], temp = prefix => { const d = fs.mkdtempSync(path.join(os.tmpdir(), prefix)); TEMP.push(d); return d; };   // directoare temporare, șterse la sfârșit
after(() => { for (const d of TEMP) fs.rmSync(d, { recursive: true, force: true }); });
const ruleaza = (dir, extra = {}) => dc.ruleaza({ ...OPT, fixture: dir, ...extra });
const tipuri = r => r.diferente.map(d => d.tip).sort();

/* ───────────── 1) citirea legendelor reale ───────────── */
test('legende reale: titlu, dimensiuni, prețuri, serie', () => {
  const l = dc.citesteLegenda('“Melting ballerina”- canvas 70 x 70 cm – serie 2/10 – 700 lei');
  assert.equal(l.titlu, 'Melting ballerina'); assert.equal(l.serie, '2/10');
  assert.deepEqual(l.optiuni.map(o => [o.dims, o.pret, o.moneda]), [['70x70 cm', 700, 'lei']]);

  const d = dc.citesteLegenda('“Deco dancer”- 30×20 cm -140 lei/\u00a0 40×30 cm 220 lei/ canvas 70×50 cm – 360 lei');   // separatori neregulați, ca pe original
  assert.deepEqual(d.optiuni.map(o => [o.dims, o.pret]), [['30x20 cm', 140], ['40x30 cm', 220], ['70x50 cm', 360]]);

  const n = dc.citesteLegenda('Fotografie premiată de National Geographic Romania – “Divinitate” – 20×30 cm – 150 lei/ 30×40 cm – 230 lei/ canvas 50×70 cm – 370 lei');
  assert.equal(n.titlu, 'Divinitate'); assert.match(n.nota, /National Geographic/); assert.deepEqual(n.optiuni.map(o => o.pret), [150, 230, 370]);

  const c = dc.citesteLegenda('Calendar fenWOMENall – format A3- 5o lei/ format A3 oversize 55 lei');           // „5o” = greșeală de tastare pe original
  assert.equal(c.titlu, 'Calendar fenWOMENall');
  assert.deepEqual(c.optiuni.map(o => [dc.cheieEticheta(o.eticheta), o.pret, o.suspect]), [['a3', 50, true], ['a3 oversize', 55, false]]);
  const m = dc.citesteLegenda('Calendar mic – 25 lei'); assert.equal(m.titlu, 'Calendar mic'); assert.equal(m.optiuni[0].pret, 25);

  assert.equal(dc.citesteLegenda('Toate imaginile în formatul din calendarul A3/ A3 oversize').fara_pret, true);   // nu e lucrare
  assert.equal(dc.citesteLegenda('“X”- 50 × 70 cm – 700 lei 600 lei').ambiguu, true);                             // două prețuri → neinterpretat
  assert.equal(dc.citesteLegenda('“X”- 50 × 70 cm – 150 EUR').optiuni[0].moneda, 'EUR');
  assert.equal(dc.norm('Răsărit în Capadocia'), 'rasarit in capadocia'); assert.equal(dc.decodeEntities('&#8220;A&#8221; &amp; B&nbsp;C'), '“A” & B C');
});

test('robots.txt: grupul propriu, * și $, cea mai lungă regulă', () => {
  const g = dc.citesteRobots('User-agent: *\nDisallow: /wp-admin/\nAllow: /wp-admin/admin-ajax.php\n\nUser-agent: *\nDisallow: /privat$\nDisallow: /*.json\nCrawl-delay: 3\n');
  assert.equal(dc.robotsPermite(g, '/portfolio/calendare/'), true);
  assert.equal(dc.robotsPermite(g, '/wp-admin/x'), false); assert.equal(dc.robotsPermite(g, '/wp-admin/admin-ajax.php'), true);
  assert.equal(dc.robotsPermite(g, '/privat'), false); assert.equal(dc.robotsPermite(g, '/privat/altceva'), true);
  assert.equal(dc.robotsPermite(g, '/a/b.json'), false); assert.equal(dc.robotsPermite(dc.citesteRobots('User-agent: *\nDisallow:\n'), '/oricare'), true);
  assert.equal(dc.robotsPauzaMs(g), 3000);
  const s = dc.citesteRobots('User-agent: *\nAllow: /\n\nUser-agent: EDart-drift-check\nDisallow: /portfolio/\n');
  assert.equal(dc.robotsPermite(s, '/portfolio/x/'), false); assert.equal(dc.robotsPermite(s, '/'), true);
});

/* ───────────── 2) comparația pe pagini salvate ───────────── */
test('starea de referință coincide cu datele → cod 0 (diferențele cunoscute sunt doar listate)', async () => {
  const r = await ruleaza(OK);
  assert.equal(r.cod_iesire, 0); assert.equal(r.stare, 'identic'); assert.equal(r.diferente.length, 0); assert.equal(r.erori.length, 0);
  assert.equal(r.cunoscute.length, 2); assert.equal(r.rezumat.lucrari_original, 29); assert.equal(r.rezumat.lucrari_copie, 29);
  assert.deepEqual(r.reguli_original, { reduceri: [{ qty: 5, off: 5 }, { qty: 10, off: 10 }], bumbac: [30] });
  assert.ok(r.observatii.some(o => o.tip === 'pret_suspect'), '„5o lei” trebuie semnalat');
  assert.equal(r.observatii.filter(o => o.tip === 'ortografie').length, 2);           // Vacanta / Vacanta te asteapta (doar diacritice)
  assert.equal(r.lucrari_original.length, 29); assert.ok(r.lucrari_original.some(w => w.slug === 'melting-ballerina' && w.serie === '2/10' && w.optiuni[0].pret === 700));
  assert.equal(r.observatii.filter(o => o.tip === 'pret_in_text').length, 0);
});

test('un preț scris în textul paginii, în afara legendelor, este doar semnalat (observație)', async () => {
  const r = await ruleaza(variante({ 'limitata.html': [['<div class="page-content">', '<div class="page-content"><p>Transport: 15 lei pentru comenzi mici.</p>']] }));
  assert.equal(r.cod_iesire, 0); assert.match(r.observatii.find(o => o.tip === 'pret_in_text').mesaj, /15 lei/);
});

test('fără lista de diferențe cunoscute: exact cele două diferențe de titlu → cod 1', async () => {
  const r = await ruleaza(OK, { known: 'none' });
  assert.equal(r.cod_iesire, 1); assert.deepEqual(tipuri(r), ['titlu', 'titlu']);
  assert.deepEqual(r.diferente.map(d => [d.original, d.copie]).sort(), [['Calendar mic', 'Calendar mic de birou'], ['Răsărit în Capadoccia', 'Răsărit în Capadocia']]);
  assert.match(r.raport_md, /Intrări gata de lipit/);
});

test('o intrare cunoscută nu mai acoperă diferența dacă originalul se schimbă din nou', async () => {
  const r = await ruleaza(variante({ 'foto.html': [['Răsărit în Capadoccia', 'Răsărit în Capadocia di Sus']] }));
  assert.equal(r.cod_iesire, 1); assert.deepEqual(r.diferente.map(d => [d.tip, d.original]), [['titlu', 'Răsărit în Capadocia di Sus']]);
  assert.ok(r.observatii.some(o => /nu mai corespunde/.test(o.mesaj)), 'intrarea veche trebuie semnalată ca fiind de ștears');
});

test('prețuri, serii, variante, lucrări noi/dispărute, categorie nouă, reduceri, bumbac → cod 1', async () => {
  const dir = variante({
    'limitata.html': [['serie 2/10 &#8211; 700 lei', 'serie 2/10 &#8211; 750 lei'], ['serie 3/50', 'serie 4/50']],          // preț + serie
    'deschisa.html': [['canvas 85×50 cm', 'canvas 80×50 cm']],                                                              // variantă schimbată
    'foto.html': [['Golful Kotor', 'Golful Kotorului'], ['mai scump cu 30%', 'mai scump cu 35%']],                         // (imagine identică → titlu) + bumbac
    'home.html': [['10 produse de același fel = 10% reducere', '10 produse de același fel = 12% reducere'],
      ['<h2 class="gal-title"><a href="https://edart.ro/portfolio/cursuri/">', '<h2 class="gal-title"><a href="https://edart.ro/portfolio/postere/">Postere</a></h2><h2 class="gal-title"><a href="https://edart.ro/portfolio/cursuri/">']],
  });
  const r = await ruleaza(dir);
  assert.equal(r.cod_iesire, 1);
  assert.deepEqual(tipuri(r), ['bumbac', 'categorie_noua', 'pret', 'reducere', 'serie', 'titlu', 'varianta']);
  const pret = r.diferente.find(d => d.tip === 'pret'); assert.deepEqual([pret.titlu, pret.original, pret.copie], ['Melting ballerina', '750 lei', '700 lei']);
  assert.match(r.raport_md, /Melting ballerina/); assert.ok(r.raport_md.length < 60000);
});

test('lucrare nouă pe original și lucrare dispărută → cod 1', async () => {
  const nou = '<figure><img src="https://edart.ro/wp-content/uploads/2026/12/Noua.jpg"><figcaption>&#8220;Lucrare nouă&#8221;- canvas 50 × 70 cm &#8211; serie 1/10 &#8211; 800 lei</figcaption></figure>\n</div></div></div></main>';
  const r = await ruleaza(variante({ 'limitata.html': [['</div></div></div></main>', nou]], 'deschisa.html': [[/<figure[^>]*>(?:(?!<\/figure>)[\s\S])*Thoughts[\s\S]*?<\/figure>\n/.exec(fs.readFileSync(path.join(OK, 'deschisa.html'), 'utf8'))[0], '']] }));
  assert.deepEqual(tipuri(r), ['disparut', 'nou']);
  assert.deepEqual(r.diferente.map(d => d.titlu).sort(), ['Lucrare nouă', 'Thoughts']);
});

/* ───────────── 3) originalul nu poate fi citit → cod 2 (niciodată „totul e bine”) ───────────── */
test('structură schimbată: fără legende / fără <main> / legendă cu două prețuri → cod 2', async () => {
  const fara = await ruleaza(variante({ 'limitata.html': [[/<figcaption/g, '<div'], [/<\/figcaption>/g, '</div>']] }));
  assert.equal(fara.cod_iesire, 2); assert.equal(fara.stare, 'eroare'); assert.match(fara.erori[0].motiv, /legend/);
  const faraMain = await ruleaza(variante({ 'foto.html': [['<main', '<section'], ['</main>', '</section>']] }));
  assert.equal(faraMain.cod_iesire, 2); assert.match(faraMain.erori[0].motiv, /<main>/);
  const dublu = await ruleaza(variante({ 'deschisa.html': [['Thoughts”- 20×30 cm &#8211; 140 lei', 'Thoughts”- 20×30 cm &#8211; 140 lei 130 lei']] }));
  assert.equal(dublu.cod_iesire, 2); assert.match(dublu.erori[0].motiv, /mai multe prețuri/);
});

test('pagină de întreținere în loc de pagini reale → cod 2, iar eroarea arată ce s-a primit', async () => {
  const intretinere = '<!doctype html><html><head><title>Site în mentenanță</title><style>p{}</style></head><body><h1>Revenim în curând</h1><script>var x=1</script></body></html>';
  const dir = variante({}); for (const f of ['home.html', 'limitata.html', 'deschisa.html', 'foto.html', 'calendare.html']) fs.writeFileSync(path.join(dir, f), intretinere);
  const r = await ruleaza(dir);
  assert.equal(r.cod_iesire, 2); assert.equal(r.stare, 'eroare'); assert.equal(r.erori.length, 5); assert.equal(r.rezumat.lucrari_original, 0);
  assert.match(r.erori[0].motiv, /titlu „Site în mentenanță”/); assert.match(r.erori[0].motiv, /text: „Revenim în curând”/); assert.doesNotMatch(r.erori[0].motiv, /var x/);
  assert.match(r.raport_md, /Erori de citire \(5\)/); assert.match(r.raport_md, /NU se poate spune că totul coincide/);
  const d = dc.descrieRaspuns({ text: '<title>A &amp; B</title><body>x</body>', octeti: 7, tip: 'text/html; charset=UTF-8' });
  assert.equal(d, '7 octeți, text/html, titlu „A & B”, text: „x”');
});

test('o pagină lipsește → cod 2; diferențele găsite rămân raportate (cod 1)', async () => {
  const dir = variante({}); fs.rmSync(path.join(dir, 'home.html'));
  const r = await ruleaza(dir); assert.equal(r.cod_iesire, 2); assert.match(r.erori[0].motiv, /lipsește fișierul/);
  assert.equal(r.observatii.filter(o => /nu mai corespunde/.test(o.mesaj)).length, 0, 'cu erori nu se spune că intrările cunoscute sunt de ștears');
  const dir2 = variante({ 'limitata.html': [['serie 2/10 &#8211; 700 lei', 'serie 2/10 &#8211; 750 lei']] }); fs.rmSync(path.join(dir2, 'home.html'));
  const r2 = await ruleaza(dir2); assert.equal(r2.cod_iesire, 1); assert.equal(r2.incomplet, true); assert.equal(r2.diferente.length, 1);
});

test('robots.txt care interzice paginile → cod 2, fără să le citească', async () => {
  const dir = variante({}); fs.writeFileSync(path.join(dir, 'robots.txt'), 'User-agent: *\nDisallow: /portfolio/\n');
  const r = await ruleaza(dir); assert.equal(r.cod_iesire, 2); assert.equal(r.erori.filter(e => /robots\.txt interzice/.test(e.motiv)).length, 4);
});

/* ───────────── 4) linia de comandă ───────────── */
const cli = (args, env = {}) => new Promise(res => {
  const e = { ...process.env, ...env }; delete e.NODE_USE_ENV_PROXY;
  execFile(process.execPath, [SCRIPT, ...args], { env: e, timeout: 60000 }, (err, stdout, stderr) => res({ cod: err ? (typeof err.code === 'number' ? err.code : 99) : 0, stdout, stderr }));
});
test('CLI: --json și --md, coduri de ieșire 0 / 1 / 2', async () => {
  const md = path.join(temp('drift-md-'), 'raport.md');
  const a = await cli(['--fixture', OK, '--data', OPT.data, '--known', OPT.known, '--json', '--md', md]);
  assert.equal(a.cod, 0); const j = JSON.parse(a.stdout);
  assert.equal(j.cod_iesire, 0); assert.equal(j.versiune, 1); assert.equal(fs.readFileSync(md, 'utf8'), j.raport_md);
  const b = await cli(['--fixture', OK, '--data', OPT.data, '--known', 'none']); assert.equal(b.cod, 1); assert.match(b.stdout, /DIFERENȚE NOI \(2\)/);
  const c = await cli(['--fixture', path.join(os.tmpdir(), 'nu-exista-drift'), '--data', OPT.data, '--known', 'none']); assert.equal(c.cod, 2);
  const d = await cli(['--nu-exista']); assert.equal(d.cod, 2); assert.match(d.stderr, /opțiune necunoscută/);
  const e = await cli(['--fixture', OK, '--data', path.join(os.tmpdir(), 'lipsa-data.js'), '--json']); assert.equal(e.cod, 2); assert.equal(JSON.parse(e.stdout).stare, 'eroare');   // eroare internă ≠ „diferențe”
});

/* ───────────── 5) rețeaua: server local (politețe, robots, erori) ───────────── */
const PAGINI = { '/robots.txt': 'robots.txt', '/': 'home.html', '/portfolio/tablouri-serie-limitata/': 'limitata.html', '/portfolio/serie-deschisa/': 'deschisa.html', '/portfolio/fotografie/': 'foto.html', '/portfolio/calendare/': 'calendare.html' };
async function server(dir, over = {}) {
  const log = []; let activ = 0, maxActiv = 0;
  const srv = http.createServer((req, res) => {
    activ++; maxActiv = Math.max(maxActiv, activ); res.on('close', () => activ--);
    log.push({ t: Date.now(), cale: req.url, ua: req.headers['user-agent'], metoda: req.method });
    const o = over[req.url]; if (o && o(req, res, log.filter(x => x.cale === req.url).length)) return;
    const f = PAGINI[req.url]; if (!f) { res.writeHead(404); return res.end('nu există'); }
    res.writeHead(200, { 'content-type': f.endsWith('.txt') ? 'text/plain; charset=utf-8' : 'text/html; charset=UTF-8' }); res.end(fs.readFileSync(path.join(dir, f)));
  });
  await new Promise(r => srv.listen(0, '127.0.0.1', r));
  return { url: `http://127.0.0.1:${srv.address().port}`, log, get maxActiv() { return maxActiv; }, close: () => new Promise(r => srv.close(r)) };
}
const retea = (s, extra = []) => cli(['--base', s.url, '--data', OPT.data, '--known', OPT.known, '--json', ...extra], { DRIFT_PAUSA_MS: '60' });

test('rețea: o cerere pe rând, User-Agent clar, pauză între cereri, doar paginile necesare', async t => {
  const s = await server(OK); t.after(() => s.close());
  const r = await retea(s); assert.equal(r.cod, 0, r.stderr); const j = JSON.parse(r.stdout);
  assert.deepEqual(s.log.map(x => x.cale), Object.keys(PAGINI));                         // robots.txt, pagina principală, 4 categorii — nimic altceva
  assert.ok(s.log.every(x => x.ua === dc.UA && x.metoda === 'GET'), 'User-Agent clar pe toate cererile');
  assert.equal(dc.UA, 'EDart-drift-check/1.0 (+https://edart.fediverse.ro)');
  assert.equal(s.maxActiv, 1, 'fără paralelism');
  for (let i = 1; i < s.log.length; i++) assert.ok(s.log[i].t - s.log[i - 1].t >= 55, `pauză între cererile ${i} și ${i + 1}: ${s.log[i].t - s.log[i - 1].t} ms`);
  assert.equal(j.cereri, 6); assert.ok(j.cereri <= dc.MAX_CERERI);
});

test('rețea: pauza minimă de 1 s nu se poate coborî decât pe un server local', () => {
  assert.equal(dc.cititorRetea({ base: 'https://edart.ro', env: { DRIFT_PAUSA_MS: '0' } }).pauza, 1000);
  assert.equal(dc.cititorRetea({ base: 'https://edart.ro', pauza: 10 }).pauza, 1000);
  assert.equal(dc.cititorRetea({ base: 'http://127.0.0.1:9', env: { DRIFT_PAUSA_MS: '5' } }).pauza, 5);
  assert.equal(dc.MAX_CERERI, 15); assert.equal(dc.PAUZA_MS, 1000);
});

test('rețea: robots.txt interzice categoriile → nicio cerere către ele, cod 2', async t => {
  const s = await server(OK, { '/robots.txt': (q, r) => { r.writeHead(200, { 'content-type': 'text/plain' }); r.end('User-agent: *\nDisallow: /portfolio/\n'); return true; } }); t.after(() => s.close());
  const r = await retea(s); assert.equal(r.cod, 2); assert.deepEqual(s.log.map(x => x.cale), ['/robots.txt', '/']);
  assert.match(JSON.parse(r.stdout).erori.map(e => e.motiv).join(' '), /robots\.txt interzice/);
  const s2 = await server(OK, { '/robots.txt': (q, r) => { r.writeHead(200); r.end('User-agent: EDart-drift-check\nDisallow: /\n'); return true; } }); t.after(() => s2.close());
  assert.equal((await retea(s2)).cod, 2); assert.deepEqual(s2.log.map(x => x.cale), ['/robots.txt']);
});

test('rețea: robots.txt cu eroare de server → nu citește nimic (cod 2); fără robots.txt (404) → citește', async t => {
  const s = await server(OK, { '/robots.txt': (q, r) => { r.writeHead(503, { 'retry-after': '0' }); r.end('indisponibil'); return true; } }); t.after(() => s.close());
  assert.equal((await retea(s)).cod, 2); assert.deepEqual(s.log.map(x => x.cale), ['/robots.txt', '/robots.txt']);   // o singură reîncercare
  const s2 = await server(OK, { '/robots.txt': (q, r) => { r.writeHead(404); r.end('nu există'); return true; } }); t.after(() => s2.close());
  assert.equal((await retea(s2)).cod, 0); assert.equal(s2.log.length, 6);
});

test('rețea: eroare 500 / reîncercare după 503 / redirecționări / cerere neînțeleasă', async t => {
  const s500 = await server(OK, { '/portfolio/fotografie/': (q, r) => { r.writeHead(500); r.end('eroare'); return true; } }); t.after(() => s500.close());
  const a = await retea(s500); assert.equal(a.cod, 2); assert.match(JSON.parse(a.stdout).erori[0].motiv, /HTTP 500 \[.*text: „eroare”\]/);
  assert.equal(s500.log.filter(x => x.cale === '/portfolio/fotografie/').length, 1, '500 nu se reîncearcă');

  const s503 = await server(OK, { '/portfolio/fotografie/': (q, r, n) => { if (n > 1) return false; r.writeHead(503, { 'retry-after': '0' }); r.end('ocupat'); return true; } }); t.after(() => s503.close());
  const b = await retea(s503); assert.equal(b.cod, 0, b.stderr); assert.equal(JSON.parse(b.stdout).cereri, 7);

  const sSt = await server(OK, { '/portfolio/calendare/': (q, r) => { r.writeHead(302, { location: 'https://exemplu.invalid/calendare/' }); r.end(); return true; } }); t.after(() => sSt.close());
  const c = await retea(sSt); assert.equal(c.cod, 2); assert.match(JSON.parse(c.stdout).erori[0].motiv, /nu este pe domeniul verificat/);

  const sBucla = await server(OK, { '/portfolio/calendare/': (q, r) => { r.writeHead(302, { location: '/portfolio/calendare/' }); r.end(); return true; } }); t.after(() => sBucla.close());
  const d = await retea(sBucla); assert.equal(d.cod, 2); assert.ok(sBucla.log.length <= dc.MAX_CERERI); assert.match(JSON.parse(d.stdout).erori[0].motiv, /prea multe redirecționări/);

  const sRed = await server(OK, { '/portfolio/calendare/': (q, r, n) => { if (n > 1) return false; r.writeHead(301, { location: '/portfolio/calendare/' }); r.end(); return true; } }); t.after(() => sRed.close());
  const e = await retea(sRed); assert.equal(e.cod, 0, e.stderr); assert.ok(JSON.parse(e.stdout).pagini.some(p => p.redirectionat));
});

test('rețea: 200 cu altă pagină (ex. verificare anti-bot) → cod 2, fără insistențe, cu descrierea răspunsului', async t => {
  const s = await server(OK, { '/portfolio/calendare/': (q, r) => { r.writeHead(200, { 'content-type': 'text/html; charset=UTF-8' }); r.end('<html><head><title>Just a moment...</title></head><body>Verificăm browserul</body></html>'); return true; } }); t.after(() => s.close());
  const a = await retea(s); assert.equal(a.cod, 2); const j = JSON.parse(a.stdout);
  assert.equal(j.erori.length, 1); assert.match(j.erori[0].motiv, /HTTP 200; .*text\/html, titlu „Just a moment\.\.\.”, text: „Verificăm browserul”/);
  assert.equal(s.log.filter(x => x.cale === '/portfolio/calendare/').length, 1, 'nu insistă');
});

test('rețea: server inaccesibil → cod 2 după o reîncercare, fără a insista', async () => {
  const r = await cli(['--base', 'http://127.0.0.1:1', '--data', OPT.data, '--known', 'none', '--json'], { DRIFT_PAUSA_MS: '20' });
  assert.equal(r.cod, 2); const j = JSON.parse(r.stdout); assert.equal(j.stare, 'eroare'); assert.ok(j.cereri <= 2); assert.match(j.erori[0].motiv, /rețea/);
});

test('rețea: 404 pe o categorie — eroare dacă pagina principală o mai listează, dispariție confirmată dacă nu', async t => {
  const peste = { '/portfolio/calendare/': (q, r) => { r.writeHead(404); r.end('nu există'); return true; } };
  const s = await server(OK, peste); t.after(() => s.close());
  const a = await retea(s); assert.equal(a.cod, 2); assert.match(JSON.parse(a.stdout).erori[0].motiv, /tot o listează/);
  const dir = variante({ 'home.html': [[/<div class="gallery-img[^>]*>(?:(?!<\/div><\/div><\/div>)[\s\S])*portfolio\/calendare\/(?:(?!<\/div><\/div><\/div>)[\s\S])*<\/div><\/div><\/div>\n/, '']] });
  const s2 = await server(dir, peste); t.after(() => s2.close());
  const b = await retea(s2); assert.equal(b.cod, 1, b.stderr); assert.deepEqual(JSON.parse(b.stdout).diferente.map(d => d.tip), ['categorie_disparuta']);
});
