#!/usr/bin/env node
// drift-check — arată când edart.ro (originalul) s-a schimbat față de copia din js/data.js.
// Pentru categoriile active compară: lucrări noi / retrase, titluri, prețuri, variante (dimensiuni), serii (n/N);
// în plus verifică regulile de preț de pe original: reducerile din pagina principală și suplimentul pentru bumbac.
// NU modifică nimic (nici js/data.js): doar raportează; decizia aparține proprietarului / artistului.
// Politicos cu edart.ro: User-Agent clar, ≥ 1 s între cereri, secvențial, cel mult 15 cereri, respectă robots.txt.
//
//   node tools/drift-check.mjs                    # raport lizibil, în română (progresul merge pe stderr)
//   node tools/drift-check.mjs --json             # JSON pe stdout (include „raport_md”, gata de pus într-un issue)
//   node tools/drift-check.mjs --fixture DIR      # citește paginile salvate din DIR (fără rețea) — pentru teste
//   opțiuni: --md FIȘIER · --data js/data.js · --known tools/drift-known.json|none · --base URL (doar teste) · --help
//
// Cod de ieșire: 0 = totul coincide · 1 = există diferențe · 2 = originalul nu a putut fi citit sau înțeles
// (rețea, robots.txt, structură schimbată) — adică NU se poate spune că „totul e bine”. Vezi docs/drift.md.
import fs from 'node:fs';
import path from 'node:path';
import vm from 'node:vm';
import { fileURLToPath } from 'node:url';

export const UA = 'EDart-drift-check/1.0 (+https://edart.fediverse.ro)';
export const ORIGINAL = 'https://edart.ro';
export const COPIE = 'https://edart.fediverse.ro';
export const MAX_CERERI = 15;          // plafon dur, inclusiv robots.txt, redirecționări și reîncercări
export const PAUZA_MS = 1000;          // pauza minimă între două cereri
const TIMEOUT_MS = 20000, MAX_OCTETI = 4 * 1024 * 1024, MAX_REDIRECT = 2, MAX_ASTEPTARE_MS = 30000;
const AICI = path.dirname(fileURLToPath(import.meta.url));
const RADACINA = path.join(AICI, '..');

/** Pagina/fișierul nu poate fi citit sau înțeles → cod de ieșire 2. */
export class EroareCitire extends Error { constructor(m, extra) { super(m); this.name = 'EroareCitire'; Object.assign(this, extra); } }

/* ───────────────────────── utilitare de text ───────────────────────── */
const sleep = ms => new Promise(r => setTimeout(r, ms));
/** Text sigur pentru afișare: fără caractere de control/direcție, spații comprimate. */
export const clean = s => String(s ?? '').replace(/[\u200b-\u200f\u202a-\u202e\u2066-\u2069\ufeff]/g, '').replace(/[\u0000-\u001f\u007f-\u009f]/g, ' ').replace(/\s+/g, ' ').trim();
/** Formă de comparație: fără diacritice, litere mici, doar [a-z0-9] separate prin spațiu. */
export const norm = s => String(s ?? '').normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase().replace(/[^a-z0-9]+/g, ' ').trim();
export const slugOf = s => norm(s).replace(/ /g, '-');
const ENT = { nbsp: ' ', amp: '&', lt: '<', gt: '>', quot: '"', apos: "'", hellip: '…', ndash: '–', mdash: '—', lsquo: '‘', rsquo: '’', ldquo: '“', rdquo: '”', laquo: '«', raquo: '»', bdquo: '„', times: '×', euro: '€' };
export const decodeEntities = s => String(s).replace(/&(?:#(\d+)|#x([0-9a-f]+)|([a-z][a-z0-9]*));/gi, (m, d, h, n) => {
  if (d || h) { const cp = d ? +d : parseInt(h, 16); return cp > 0 && cp <= 0x10ffff ? String.fromCodePoint(cp) : m; }
  const v = ENT[n.toLowerCase()]; return v === undefined ? m : v;
});
const INLINE = /<\/?(?:span|strong|b|em|i|u|a|font|small|sup|sub|mark|abbr|cite|code|del|ins|s)\b[^>]*>/gi;
/** HTML → text simplu (etichetele „în rând” se lipesc, cele de bloc devin spațiu). */
export const textOf = html => clean(decodeEntities(String(html).replace(INLINE, '').replace(/<[^>]*>/g, ' ')));
const fara = html => String(html).replace(/<!--[\s\S]*?-->/g, '').replace(/<(script|style|noscript)\b[\s\S]*?<\/\1>/gi, '');
const trimSep = s => String(s).replace(/^[\s\-–—:,;]+|[\s\-–—:,;]+$/g, '');
/** Ce a răspuns de fapt serverul (mărime, tip, titlul paginii, începutul textului): arată dacă e o pagină de întreținere, de blocare etc. */
export function descrieRaspuns(r) {
  const t = String(r.text || ''), ti = /<title\b[^>]*>([\s\S]*?)<\/title>/i.exec(t);
  const titlu = ti ? textOf(ti[1]).slice(0, 80) : '', corp = textOf(fara(t).replace(/<head\b[\s\S]*?<\/head>/i, '').replace(/<title\b[\s\S]*?<\/title>/i, '')).slice(0, 100);
  return `${r.octeti ?? t.length} octeți${r.tip ? `, ${clean(String(r.tip).split(';')[0]).slice(0, 40)}` : ''}${titlu ? `, titlu „${titlu}”` : ''}${corp ? `, text: „${corp}”` : ', fără text'}`;
}

/* ───────────────────────── numere, prețuri, dimensiuni ───────────────────────── */
const PRET = /(?<![\w.,])(\d+(?:[.,]\d+)?)([oO]?)[ \t]*(lei|ron|euro|eur|€|usd|\$)(?![\p{L}\d])/giu;
const numar = s => /^\d{1,3}(\.\d{3})+(,\d+)?$/.test(s) ? parseFloat(s.replace(/\./g, '').replace(',', '.')) : parseFloat(String(s).replace(',', '.'));
/** Prețurile dintr-un text: „700 lei”, „5o lei” (litera o în loc de 0 → suspect), „150 EUR”. */
export function gasestePreturi(text) {
  const out = [];
  for (const m of String(text).matchAll(PRET)) {
    const suspect = !!m[2], pret = numar(m[1] + (suspect ? '0' : ''));
    const moneda = /^(lei|ron)$/i.test(m[3]) ? 'lei' : /^(€|eur|euro)$/i.test(m[3]) ? 'EUR' : 'USD';
    if (Number.isFinite(pret)) out.push({ pret, moneda, suspect, index: m.index });
  }
  return out;
}
const DIM = /(\d{1,3}(?:[.,]\d+)?)\s*[x×X✕*]\s*(\d{1,3}(?:[.,]\d+)?)\s*(cm|mm|m)(?![\p{L}])/iu;
/** „70 x 70 cm” / „50×70 cm” → „70x70 cm” (formă de comparație). */
export const gasesteDimensiuni = text => { const m = DIM.exec(String(text)); return m ? `${m[1].replace(',', '.')}x${m[2].replace(',', '.')} ${m[3].toLowerCase()}` : null; };
const SERIE = /serie\s*(\d+)\s*\/\s*(\d+)/i;
const STOP = new Set(['format', 'canvas', 'panza', 'hartie', 'foto', 'ex', 'cm', 'mm', 'lei', 'sintetica', 'sintetic', 'rama']);
export const cheieEticheta = s => norm(s).split(' ').filter(w => w && !STOP.has(w)).join(' ');
const fmtNum = n => String(Math.round(n * 100) / 100).replace('.', ',');
const fmtPret = o => o.pret == null ? 'fără preț' : `${fmtNum(o.pret)} ${o.moneda || 'lei'}`;
const fmtDims = d => d ? d.replace('x', ' × ') : '';
export const stemImagine = u => { try { u = decodeURIComponent(String(u)); } catch { /* rămâne cum e */ } return String(u).split(/[?#]/)[0].split('/').pop().replace(/\.\w{2,5}$/, '').replace(/-\d+x\d+$/, '').toLowerCase(); };

/* ───────────────────────── legenda unei lucrări (de pe original) ───────────────────────── */
/**
 * Citește o legendă („figcaption”) precum:
 *   „Melting ballerina”- canvas 70 x 70 cm – serie 2/10 – 700 lei
 *   „Geometric woman”- 20×30 cm – 140 lei/ 30×40 cm – 220 lei/ canvas 50×70 cm – 360 lei
 *   Calendar fenWOMENall – format A3- 5o lei/ format A3 oversize 55 lei
 * Întoarce { titlu, nota, serie, optiuni:[{eticheta, dims, pret, moneda, suspect}], brut } sau
 * { fara_pret:true } (legendă care nu pare o lucrare de vânzare) sau { ambiguu:true } (mai multe prețuri într-o variantă).
 */
export function citesteLegenda(brut) {
  const t = clean(brut); if (!t) return null;
  const sm = SERIE.exec(t), serie = sm ? `${sm[1]}/${sm[2]}` : null;
  let titlu = null, nota = '', rest = t;
  const q = /[“„"«‟]([^”"»“„]{1,160})[”"»“]/.exec(t);
  if (q) { titlu = clean(q[1]); nota = trimSep(t.slice(0, q.index)); rest = t.slice(q.index + q[0].length); }
  const parts = rest.replace(new RegExp(SERIE.source, 'gi'), (m, a, b) => `serie ${a}\u2044${b}`).split('/').map(s => s.replace(/\u2044/g, '/'));
  if (!titlu) {
    if (!gasestePreturi(rest).length) return { fara_pret: true, brut: t };
    const f = parts[0], d = /^(.*?)\s+[-–—]\s+(.*)$/.exec(f), pr = gasestePreturi(f)[0];
    if (d) { titlu = clean(d[1]); parts[0] = d[2]; }
    else if (pr) { titlu = clean(trimSep(f.slice(0, pr.index))); parts[0] = f.slice(pr.index); }
    else return { fara_pret: true, brut: t };
  }
  if (!titlu) return null;
  const optiuni = [];
  for (const p of parts) {
    const pr = gasestePreturi(p);
    if (pr.length > 1) return { titlu, nota, serie, optiuni: [], ambiguu: true, brut: t };
    const dims = gasesteDimensiuni(p);
    if (!pr.length && !dims) continue;
    const eticheta = trimSep(clean((pr.length ? p.slice(0, pr[0].index) : p).replace(new RegExp(SERIE.source, 'gi'), ' ')).replace(/(\s*[-–—]\s*){2,}/g, ' - '));
    optiuni.push({ eticheta, dims, pret: pr.length ? pr[0].pret : null, moneda: pr.length ? pr[0].moneda : null, suspect: !!(pr.length && pr[0].suspect) });
  }
  return { titlu, nota, serie, optiuni, brut: t };
}

/** Pagina unei categorii de pe original → lucrările din legende. Aruncă EroareCitire dacă structura nu e cea așteptată. */
export function citestePaginaCategorie(html) {
  const m = /<main\b[^>]*>([\s\S]*?)<\/main>/i.exec(fara(html));
  if (!m) throw new EroareCitire('nu găsesc elementul <main> (structura paginii s-a schimbat sau pagina nu e cea așteptată)');
  const main = m[1], lucrari = [], ignorate = [], probleme = [], vazute = new Set();
  let legende = 0;
  for (const f of main.matchAll(/<figure\b[^>]*>([\s\S]*?)<\/figure>/gi)) {
    const cap = /<figcaption\b[^>]*>([\s\S]*?)<\/figcaption>/i.exec(f[1]); if (!cap) continue;
    const brut = textOf(cap[1]); if (!brut) continue;
    legende++; if (vazute.has(brut)) continue; vazute.add(brut);
    const r = citesteLegenda(brut);
    if (!r) continue;
    if (r.fara_pret) { ignorate.push({ brut, motiv: 'fără preț' }); continue; }
    if (r.ambiguu) probleme.push(`legendă neinterpretată (mai multe prețuri într-o variantă): „${brut.slice(0, 120)}”`);   // lucrarea rămâne în listă (după titlu), dar prețurile ei nu se pot verifica
    const im = /<img\b[^>]*?\s(?:data-)?src=["']([^"']+)["']/i.exec(f[1]);
    lucrari.push({ ...r, neinterpretat: !!r.ambiguu, slug: slugOf(r.titlu), img: im ? stemImagine(im[1]) : null });
  }
  if (!legende) throw new EroareCitire('nicio legendă (<figcaption>) în <main> (structura paginii s-a schimbat?)');
  if (!lucrari.length && !probleme.length) throw new EroareCitire('legendele găsite nu conțin nicio lucrare cu preț (structura sau formatul s-au schimbat?)');
  const fl = textOf(main.replace(/<figcaption\b[\s\S]*?<\/figcaption>/gi, ' ')), pretText = gasestePreturi(fl).map(p => fl.slice(Math.max(0, p.index - 40), p.index + 25).trim());
  return { lucrari, ignorate, probleme, legende, pretText, text: textOf(main) };
}

const normUrl = u => { try { const x = new URL(u, ORIGINAL); return `https://${x.host.replace(/^www\./, '')}${x.pathname.replace(/\/?$/, '/')}`; } catch { return null; } };
/** Pagina principală de pe original → categoriile din grila „Portofoliu” + regulile de reducere. */
export function citestePaginaPrincipala(html) {
  const b = fara(html), categorii = [], vazute = new Set();
  const adauga = (href, titlu) => { const url = normUrl(href); if (!url || !/^https:\/\/edart\.ro\/portfolio\/[^/]+\/$/.test(url) || vazute.has(url)) return; vazute.add(url); categorii.push({ url, titlu: textOf(titlu) }); };
  for (const m of b.matchAll(/<h2\b[^>]*\bclass=["'][^"']*\bgal-title\b[^"']*["'][^>]*>\s*<a\b[^>]*\bhref=["']([^"']+)["'][^>]*>([\s\S]*?)<\/a>/gi)) adauga(m[1], m[2]);
  if (!categorii.length) for (const m of b.matchAll(/<a\b[^>]*\bhref=["']([^"']*\/portfolio\/[^"']+)["'][^>]*>([\s\S]*?)<\/a>/gi)) adauga(m[1], m[2]);
  if (!categorii.length) throw new EroareCitire('nu găsesc lista categoriilor pe pagina principală (structura s-a schimbat?)');
  const text = textOf(b), reduceri = [];
  for (const m of text.matchAll(/(\d+)\s+produse?\b[^=%]{0,60}=\s*(\d+)\s*%/gi)) if (!reduceri.some(r => r.qty === +m[1])) reduceri.push({ qty: +m[1], off: +m[2] });
  return { categorii, reduceri };
}
/** Procentele pentru „bumbac” dintr-un text (propoziții care conțin „bumbac” și „NN%”). */
export const procenteBumbac = text => { const o = []; for (const s of String(text).split(/(?<=[.!?])\s+/)) if (/bumbac/i.test(s)) for (const m of s.matchAll(/(\d{1,3})\s*%/g)) o.push(+m[1]); return o; };

/* ───────────────────────── robots.txt ───────────────────────── */
export function citesteRobots(text) {
  const grupuri = []; let cur = null, dupaAgent = false;
  for (let linie of String(text).split(/\r?\n/)) {
    linie = linie.replace(/#.*/, '').trim(); const m = /^([A-Za-z-]+)\s*:\s*(.*)$/.exec(linie); if (!m) continue;
    const k = m[1].toLowerCase(), v = m[2].trim();
    if (k === 'user-agent') { if (!cur || !dupaAgent) { cur = { agenti: [], reguli: [], delay: null }; grupuri.push(cur); } cur.agenti.push(v.toLowerCase()); dupaAgent = true; continue; }
    dupaAgent = false;
    if (!cur) continue;
    if (k === 'allow' || k === 'disallow') cur.reguli.push({ permite: k === 'allow', tipar: v });
    else if (k === 'crawl-delay' && Number.isFinite(parseFloat(v))) cur.delay = parseFloat(v);
  }
  return grupuri;
}
const PRODUS = 'edart-drift-check';
const potriveste = (tipar, cale) => { const ancora = tipar.endsWith('$'), t = ancora ? tipar.slice(0, -1) : tipar; return new RegExp('^' + t.split('*').map(x => x.replace(/[.+?^${}()|[\]\\]/g, '\\$&')).join('.*') + (ancora ? '$' : '')).test(cale); };
const grupuriAplicabile = grupuri => { const spec = grupuri.filter(g => g.agenti.some(a => a && a !== '*' && PRODUS.includes(a))); return spec.length ? spec : grupuri.filter(g => g.agenti.includes('*')); };
/** Cea mai lungă regulă potrivită câștigă; la egalitate câștigă „Allow”; fără regulă = permis. */
export function robotsPermite(grupuri, cale) {
  let best = null;
  for (const g of grupuriAplicabile(grupuri)) for (const r of g.reguli) {
    if (!r.tipar || !potriveste(r.tipar, cale)) continue;
    const len = r.tipar.replace(/[*$]/g, '').length;
    if (!best || len > best.len || (len === best.len && r.permite && !best.permite)) best = { len, permite: r.permite };
  }
  return best ? best.permite : true;
}
export const robotsPauzaMs = grupuri => { const d = grupuriAplicabile(grupuri).map(g => g.delay).filter(x => x != null); return d.length ? Math.min(MAX_ASTEPTARE_MS, Math.max(0, Math.max(...d) * 1000)) : 0; };

/* ───────────────────────── cititoare de pagini ───────────────────────── */
const esteLocal = base => ['127.0.0.1', 'localhost', '[::1]'].includes(new URL(base).hostname);
const aceeasiGazda = (a, b) => a.protocol === b.protocol && a.host.replace(/^www\./, '') === b.host.replace(/^www\./, '');

/** Citire din rețea: secvențială, cu pauză, plafon de cereri, robots.txt, User-Agent clar și redirecționări doar în același domeniu. */
export function cititorRetea({ base, pauza = PAUZA_MS, log = () => {}, env = process.env }) {
  const baza = new URL(base);
  // Pauza mai mică de 1 s se poate cere (DRIFT_PAUSA_MS) DOAR pentru un server local de test; pentru edart.ro rămâne ≥ 1 s.
  const pauzaDeBaza = esteLocal(base) && env.DRIFT_PAUSA_MS !== undefined && Number.isFinite(+env.DRIFT_PAUSA_MS) ? Math.max(0, +env.DRIFT_PAUSA_MS) : Math.max(PAUZA_MS, pauza);
  const st = { cereri: 0, ultima: 0, pauza: pauzaDeBaza, reguli: null, esecuri: 0 };
  async function cerere(u) {
    for (let incercare = 0; ; incercare++) {
      if (st.esecuri >= 2) throw new EroareCitire('rețea indisponibilă (două eșecuri la rând) — renunț la restul cererilor');
      if (st.cereri >= MAX_CERERI) throw new EroareCitire(`limita de ${MAX_CERERI} cereri a fost atinsă`);
      const asteapta = st.ultima ? Math.max(0, st.pauza - (Date.now() - st.ultima)) : 0;
      if (asteapta) await sleep(asteapta);
      st.cereri++;
      let r;
      try {
        const res = await fetch(u, { headers: { 'User-Agent': UA, Accept: 'text/html,text/plain;q=0.9,*/*;q=0.5', 'Accept-Language': 'ro-RO,ro;q=0.9' }, redirect: 'manual', signal: AbortSignal.timeout(TIMEOUT_MS) });
        const buf = Buffer.from(await res.arrayBuffer());
        st.ultima = Date.now(); st.esecuri = 0;
        if (buf.length > MAX_OCTETI) throw new EroareCitire('răspuns neobișnuit de mare — îl ignor');
        r = { status: res.status, headers: res.headers, text: buf.toString('utf8'), octeti: buf.length };
      } catch (e) {
        st.ultima = Date.now(); if (e instanceof EroareCitire) throw e;
        st.esecuri++; const cod = (e.cause && (e.cause.code || e.cause.message)) || e.name || e.message;
        if (incercare === 0 && st.esecuri < 2) { log(`  eșec de rețea (${cod}); reîncerc o dată`); continue; }
        throw new EroareCitire(`eroare de rețea: ${cod}`);
      }
      log(`  [${st.cereri}/${MAX_CERERI}] GET ${u} → ${r.status}`);
      if ([429, 502, 503, 504].includes(r.status) && incercare === 0) {
        const ra = parseFloat(r.headers.get('retry-after')); await sleep(Math.min(MAX_ASTEPTARE_MS, Number.isFinite(ra) ? ra * 1000 : st.pauza * 2)); continue;
      }
      return r;
    }
  }
  async function ia(url, { robots = true } = {}) {
    let u = new URL(url), salturi = 0;
    for (;;) {
      if (!aceeasiGazda(u, baza)) throw new EroareCitire(`adresa ${u.href} nu este pe domeniul verificat — nu o citesc`);
      if (robots && st.reguli && !robotsPermite(st.reguli, u.pathname)) throw new EroareCitire(`robots.txt interzice ${u.pathname} — nu o citesc`);
      const r = await cerere(u.href);
      if ([301, 302, 303, 307, 308].includes(r.status)) {
        const loc = r.headers.get('location'); if (!loc) throw new EroareCitire(`redirecționare fără destinație (HTTP ${r.status})`);
        if (++salturi > MAX_REDIRECT) throw new EroareCitire('prea multe redirecționări');
        u = new URL(loc, u); continue;
      }
      return { status: r.status, text: r.text, octeti: r.octeti, tip: r.headers.get('content-type') || '', url: u.href, redirectionat: salturi > 0 };
    }
  }
  return {
    get cereri() { return st.cereri; }, get pauza() { return st.pauza; },
    async robots() {
      const r = await ia(new URL('/robots.txt', baza).href, { robots: false });
      if (r.status === 200) { st.reguli = citesteRobots(r.text); st.pauza = Math.max(st.pauza, robotsPauzaMs(st.reguli)); }
      else if (r.status >= 500 || r.status === 429) throw new EroareCitire(`robots.txt inaccesibil (HTTP ${r.status}) — nu citesc nimic fără el`);
      else st.reguli = [];     // 4xx: nu există robots.txt → fără restricții
      return r;
    },
    citeste: (url) => ia(url),
  };
}
/** Citire din director (teste): robots.txt (opțional), home.html și <id-categorie>.html. */
export function cititorFixture(dir) {
  let reguli = null;
  const fisier = nume => { const f = path.join(dir, nume); if (!fs.existsSync(f)) throw new EroareCitire(`lipsește fișierul ${f}`); return fs.readFileSync(f, 'utf8'); };
  return {
    cereri: 0, pauza: 0,
    async robots() { const f = path.join(dir, 'robots.txt'); reguli = fs.existsSync(f) ? citesteRobots(fs.readFileSync(f, 'utf8')) : []; return { status: fs.existsSync(f) ? 200 : 404 }; },
    async citeste(url, nume) {
      const cale = new URL(url).pathname;
      if (reguli && !robotsPermite(reguli, cale)) throw new EroareCitire(`robots.txt interzice ${cale} — nu o citesc`);
      const text = fisier(nume); return { status: 200, text, octeti: Buffer.byteLength(text), url: `fixture:${nume}`, redirectionat: false };
    },
  };
}

/* ───────────────────────── datele copiei (js/data.js) ───────────────────────── */
export function incarcaDate(fisier) {
  const sursa = fs.readFileSync(fisier, 'utf8');
  const ctx = { window: {} }; ctx.window.window = ctx.window; vm.createContext(ctx);
  vm.runInContext(sursa, ctx, { filename: fisier, timeout: 5000 });
  const D = ctx.window.EDART;
  if (!D || !Array.isArray(D.categories) || !Array.isArray(D.items)) throw new EroareCitire(`${fisier} nu definește window.EDART (categories, items)`);
  return { D, OFF: Array.from(ctx.window.EDART_OFF || []), sursa };
}
const slugPagina = it => `${slugOf(it.title)}-${it.id}`;
/** Lucrările copiei pentru o categorie, în aceeași formă ca cele citite de pe original. */
export function lucrariCopie(D, cat) {
  const optiuni = it => (it.options || []).map(o => ({ eticheta: String(o.l ?? ''), dims: gasesteDimensiuni(o.l), pret: o.p == null ? null : +o.p, moneda: 'lei' }));
  const its = D.items.filter(i => i.cat === cat.id);
  if (cat.kind !== 'simple') return its.map(it => ({ titlu: it.title, slug: slugOf(it.title), img: it.img ? stemImagine(it.img) : null, serie: it.series || null, optiuni: optiuni(it), ids: [it.id], pagina: `${COPIE}/lucrare/${slugPagina(it)}/` }));
  // categorii „simple” (calendare): variantele aceluiași produs sunt articole separate („Titlu — A3”); le grupăm după titlul de dinainte de „ — ”
  const grupe = new Map();
  for (const it of its) {
    const cap = clean(String(it.title).split(/\s+[—–-]\s+/)[0]), k = slugOf(cap);
    const g = grupe.get(k) || { titlu: cap, slug: k, img: null, serie: null, optiuni: [], ids: [], pagina: `${COPIE}/lucrare/${slugPagina(it)}/` };
    g.optiuni.push(...optiuni(it)); g.ids.push(it.id); grupe.set(k, g);
  }
  return [...grupe.values()];
}

/* ───────────────────────── comparația ───────────────────────── */
const descrie = w => (w.optiuni.length ? w.optiuni.map(o => `${o.dims ? fmtDims(o.dims) + ': ' : o.eticheta ? o.eticheta + ': ' : ''}${fmtPret(o)}`).join('; ') : 'fără preț') + (w.serie ? ` (serie ${w.serie})` : '');
const prefixTokeni = (a, b) => { const x = a.split('-'), y = b.split('-'), [s, l] = x.length <= y.length ? [x, y] : [y, x]; return s.length >= 2 && s.every((t, i) => l[i] === t); };
function imperecheaza(O, C) {
  const perechi = [], uO = new Set(), uC = new Set();
  const pas = (cand, cum) => { O.forEach((o, i) => { if (uO.has(i)) return; const j = C.findIndex((c, jj) => !uC.has(jj) && cand(o, c)); if (j >= 0) { perechi.push({ o, c: C[j], cum }); uO.add(i); uC.add(j); } }); };
  pas((o, c) => o.slug === c.slug, 'titlu');
  pas((o, c) => o.img && c.img && o.img === c.img, 'imagine');
  pas((o, c) => prefixTokeni(o.slug, c.slug), 'prefix');
  return { perechi, doarO: O.filter((_, i) => !uO.has(i)), doarC: C.filter((_, j) => !uC.has(j)) };
}
function imperecheazaOptiuni(Oo, Cc) {
  const O = Oo.slice(), C = Cc.slice(), perechi = [];
  const scoate = (arr, f) => { const i = arr.findIndex(f); return i < 0 ? null : arr.splice(i, 1)[0]; };
  for (const a of O.slice()) if (a.dims) { const b = scoate(C, x => x.dims === a.dims); if (b) { perechi.push([a, b]); O.splice(O.indexOf(a), 1); } }
  for (const a of O.slice()) { const k = !a.dims && cheieEticheta(a.eticheta); if (!k) continue; const b = scoate(C, x => !x.dims && cheieEticheta(x.eticheta) === k); if (b) { perechi.push([a, b]); O.splice(O.indexOf(a), 1); } }
  // o variantă fără dimensiune/etichetă (ex. „Calendar mic – 25 lei”) se compară doar după preț cu varianta rămasă în copie
  const farCheie = x => !x.dims && !cheieEticheta(x.eticheta);
  if (O.length && O.length === C.length && (O.every(farCheie) || C.every(farCheie))) { O.forEach((a, i) => perechi.push([a, C[i]])); return { perechi, schimbate: [], doarO: [], doarC: [] }; }
  // restul: variante înlocuite (aceeași poziție în listă, altă dimensiune/etichetă) — raportate ca „schimbate”
  const n = Math.min(O.length, C.length);
  return { perechi, schimbate: O.slice(0, n).map((a, i) => [a, C[i]]), doarO: O.slice(n), doarC: C.slice(n) };
}
const camp = o => o.dims ? fmtDims(o.dims) : (o.eticheta || '');
/** Compară lucrările de pe original cu cele din copie pentru o categorie → { dif, obs }. */
export function comparaCategorie(cat, orig, copie, pagina) {
  const dif = [], obs = [];
  const D = (tip, w, x) => dif.push({ tip, categorie: cat.id, categorie_titlu: cat.title, lucrare: w.slug, titlu: w.titlu, ...x, pagina });
  const { perechi, doarO, doarC } = imperecheaza(orig, copie);
  for (const o of doarO) D('nou', o, { original: o.neinterpretat ? 'legendă neinterpretată' : descrie(o), copie: '—' });
  for (const c of doarC) D('disparut', c, { original: '—', copie: descrie(c), pagina_copie: c.pagina });
  for (const { o, c, cum } of perechi) {
    const Dc = (tip, x) => D(tip, c, { pagina_copie: c.pagina, ...x });
    if (o.titlu !== c.titlu) {
      if (cum === 'titlu') obs.push({ tip: 'ortografie', categorie: cat.id, mesaj: `${cat.short || cat.title}: titlul „${o.titlu}” (original) ≈ „${c.titlu}” (copie) — diferă doar prin diacritice, majuscule sau punctuație` });
      else Dc('titlu', { original: o.titlu, copie: c.titlu });
    }
    if (o.neinterpretat) continue;                       // legendă pe care nu am înțeles-o (eroare raportată separat): nu inventăm diferențe
    if ((o.serie || null) !== (c.serie || null)) Dc('serie', { original: o.serie || 'fără serie', copie: c.serie || 'fără serie' });
    if (!o.optiuni.length) { if (c.optiuni.length) Dc('pret', { camp: 'preț', original: 'fără preț în legendă', copie: descrie({ optiuni: c.optiuni, serie: null }) }); continue; }
    const { perechi: po, schimbate, doarO: oo, doarC: oc } = imperecheazaOptiuni(o.optiuni, c.optiuni);
    for (const [a, b] of po) {
      if (a.pret == null || b.pret == null || a.moneda !== (b.moneda || 'lei') || Math.abs(a.pret - b.pret) > 0.004) Dc('pret', { camp: camp(a) || camp(b) || 'preț', original: fmtPret(a), copie: fmtPret(b) });
      if (a.suspect) obs.push({ tip: 'pret_suspect', categorie: cat.id, mesaj: `${cat.short || cat.title}: „${o.titlu}” — prețul apare scris cu litera „o” în loc de cifra 0 în legendă; citit ca ${fmtPret(a)}` });
    }
    for (const [a, b] of schimbate) Dc('varianta', { camp: camp(a) || camp(b) || 'variantă', original: `${camp(a) ? camp(a) + ': ' : ''}${fmtPret(a)}`, copie: `${camp(b) ? camp(b) + ': ' : ''}${fmtPret(b)}` });
    for (const a of oo) Dc('optiune_noua', { camp: camp(a) || 'variantă', original: fmtPret(a), copie: '—' });
    for (const b of oc) Dc('optiune_disparuta', { camp: camp(b) || 'variantă', original: '—', copie: fmtPret(b) });
  }
  return { dif, obs };
}

/** Diferențe recunoscute explicit de proprietar (tools/drift-known.json). */
export function incarcaCunoscute(f) {
  if (f === 'none' || f === false) return [];
  const p = f || path.join(AICI, 'drift-known.json');
  if (!fs.existsSync(p)) { if (f) throw new EroareCitire(`lipsește fișierul cu diferențe cunoscute: ${p}`); return []; }
  let j; try { j = JSON.parse(fs.readFileSync(p, 'utf8')); } catch (e) { throw new EroareCitire(`${p} nu este JSON valid: ${e.message}`); }
  const l = Array.isArray(j) ? j : j && j.cunoscute;
  if (!Array.isArray(l)) throw new EroareCitire(`${p}: lipsește lista „cunoscute”`);
  for (const k of l) if (!k || ['tip', 'categorie', 'original', 'copie'].some(x => typeof k[x] !== 'string')) throw new EroareCitire(`${p}: fiecare intrare cere „tip”, „categorie”, „original” și „copie” (texte)`);
  return l;
}
const sepotriveste = (k, d) => k.tip === d.tip && k.categorie === d.categorie && (k.lucrare == null || k.lucrare === d.lucrare) && (k.camp == null || k.camp === d.camp) && clean(k.original) === clean(d.original) && clean(d.copie) === clean(k.copie);
export function aplicaCunoscute(dif, known) {
  const noi = [], cunoscute = [], folosite = new Set();
  for (const d of dif) { const i = known.findIndex(k => sepotriveste(k, d)); if (i >= 0) { folosite.add(i); cunoscute.push({ ...d, motiv: clean(known[i].motiv || '') }); } else noi.push(d); }
  return { noi, cunoscute, nefolosite: known.filter((_, i) => !folosite.has(i)) };
}
const cunoscutaCa = d => ({ tip: d.tip, categorie: d.categorie, ...(d.lucrare ? { lucrare: d.lucrare } : {}), ...(d.camp ? { camp: d.camp } : {}), original: d.original, copie: d.copie, motiv: '' });

/* ───────────────────────── rularea completă ───────────────────────── */
export async function ruleaza(o = {}) {
  const log = o.log || (() => {});
  const { D, OFF, sursa } = incarcaDate(path.resolve(o.data || path.join(RADACINA, 'js/data.js')));
  const known = incarcaCunoscute(o.known);
  const base = o.base ? new URL(o.base).origin : ORIGINAL, rew = u => u.startsWith(ORIGINAL) ? base + u.slice(ORIGINAL.length) : u;
  const cititor = o.fixture ? cititorFixture(path.resolve(o.fixture)) : cititorRetea({ base, log, env: o.env || process.env });
  const cats = D.categories.filter(c => c.kind !== 'page' && c.orig);      // categoriile cu prețuri; „cursuri” (kind page) nu are
  const sarite = D.categories.filter(c => !cats.includes(c)).map(c => c.id);
  const urlCat = c => normUrl(c.orig);
  const cunoscuteUrl = new Set([...sursa.matchAll(/https?:\/\/(?:www\.)?edart\.ro\/portfolio\/[a-z0-9-]+\/?/gi)].map(m => normUrl(m[0])).concat(D.categories.map(urlCat)).filter(Boolean));
  const pagini = [], erori = [], dif = [], obs = [], textePrint = [], citite = [];
  let lucrariOriginal = 0, lucrariCopieN = 0, printCitite = 0, home = null, robotsOk = true;
  const reguli = { reduceri: null, bumbac: null };      // regulile de preț așa cum le-am citit de pe original
  const nota = (r, nume) => pagini.push({ pagina: nume, url: r.url, status: r.status, octeti: r.octeti, ...(r.redirectionat ? { redirectionat: true } : {}) });
  const pecaz = (nume, e) => { if (!(e instanceof EroareCitire)) throw e; erori.push({ pagina: nume, motiv: e.message }); return e; };
  // Pagina nu e cea așteptată (HTTP ≠ 200 sau structură schimbată): în eroare apare și ce am primit de fapt, ca să se poată diagnostica fără altă cerere.
  const primit = (r, f) => { if (r.status !== 200) throw new EroareCitire(`HTTP ${r.status} [${descrieRaspuns(r)}]`); try { return f(r.text); } catch (e) { if (e instanceof EroareCitire) e.message += ` [HTTP ${r.status}; ${descrieRaspuns(r)}]`; throw e; } };

  log(`Verific copia față de ${o.fixture ? 'paginile salvate din ' + o.fixture : base} (${cats.length} categorii cu prețuri)…`);
  try { const r = await cititor.robots(); nota(r, 'robots.txt'); } catch (e) { pecaz('robots.txt', e); robotsOk = false; }

  if (robotsOk) {
    try {                                                    // 1) pagina principală: categorii + reduceri
      const r = await cititor.citeste(base + '/', 'home.html'); nota(r, 'pagina principală');
      home = primit(r, citestePaginaPrincipala); reguli.reduceri = home.reduceri;
    } catch (e) { pecaz('pagina principală', e); }

    const lipsa = [];                                        // categorii cu 404/410 (de confirmat cu lista de pe pagina principală)
    for (const cat of cats) {                                // 2) fiecare categorie activă
      const url = rew(cat.orig); let pag;
      try {
        const r = await cititor.citeste(url, cat.id + '.html'); nota(r, `categoria „${cat.short || cat.title}”`);
        if (r.status === 404 || r.status === 410) { lipsa.push({ cat, motiv: `HTTP ${r.status}` }); continue; }
        pag = primit(r, citestePaginaCategorie);
      } catch (e) { pecaz(`categoria „${cat.short || cat.title}”`, e); continue; }
      for (const p of pag.probleme) erori.push({ pagina: `categoria „${cat.short || cat.title}”`, motiv: p });
      for (const t of pag.pretText) obs.push({ tip: 'pret_in_text', categorie: cat.id, mesaj: `${cat.short || cat.title}: apare un preț în textul paginii, în afara legendelor lucrărilor (neverificat): „…${t}…”` });
      for (const ig of pag.ignorate) obs.push({ tip: 'legenda_ignorata', categorie: cat.id, mesaj: `${cat.short || cat.title}: legendă fără preț, ignorată — „${ig.brut.slice(0, 100)}”` });
      const copie = lucrariCopie(D, cat); lucrariOriginal += pag.lucrari.length; lucrariCopieN += copie.length;
      for (const w of pag.lucrari) citite.push({ categorie: cat.id, titlu: w.titlu, slug: w.slug, ...(w.serie ? { serie: w.serie } : {}), optiuni: w.optiuni.map(({ eticheta, dims, pret, moneda }) => ({ eticheta, dims, pret, moneda })) });
      if (cat.kind !== 'simple') printCitite++;
      if (cat.kind !== 'simple' || /bumbac/i.test(pag.text)) textePrint.push(pag.text);
      const c = comparaCategorie(cat, pag.lucrari, copie, url); dif.push(...c.dif); obs.push(...c.obs);
    }
    for (const { cat, motiv } of lipsa) {                    // 404/410: dispariție doar dacă și pagina principală nu o mai listează
      if (home && !home.categorii.some(g => g.url === urlCat(cat))) dif.push({ tip: 'categorie_disparuta', categorie: cat.id, categorie_titlu: cat.title, lucrare: cat.id, titlu: cat.title, original: `pagina nu mai există (${motiv})`, copie: cat.orig, pagina: rew(cat.orig) });
      else erori.push({ pagina: `categoria „${cat.short || cat.title}”`, motiv: `${motiv}, dar pagina principală tot o listează / nu am putut-o citi — nu pot confirma ce s-a întâmplat` });
    }
    if (home) {                                              // 3) categorii noi / nelistate; reguli de preț
      const grila = new Set(home.categorii.map(g => g.url));
      for (const g of home.categorii) if (!cunoscuteUrl.has(g.url)) dif.push({ tip: 'categorie_noua', categorie: 'portofoliu', categorie_titlu: 'Portofoliu', lucrare: slugOf(g.titlu), titlu: g.titlu, original: g.url, copie: '—', pagina: base + '/' });
      for (const cat of cats) if (!grila.has(urlCat(cat)) && !lipsa.some(x => x.cat === cat)) obs.push({ tip: 'nota', categorie: cat.id, mesaj: `${cat.short || cat.title}: categoria nu mai apare în grila de pe pagina principală a originalului (pagina ei există încă)` });
      const cd = (D.site && D.site.discounts) || [];
      const fd = r => `${r.qty} produse = ${r.off}% reducere`;
      if (!home.reduceri.length) dif.push({ tip: 'reducere', categorie: 'reguli', categorie_titlu: 'Reguli de preț', lucrare: 'reduceri', titlu: 'Reduceri', original: 'nu mai găsesc reduceri pe pagina principală', copie: cd.map(fd).join('; ') || '—', pagina: base + '/' });
      else {
        for (const r of home.reduceri) { const x = cd.find(y => y.qty === r.qty); if (!x || x.off !== r.off) dif.push({ tip: 'reducere', categorie: 'reguli', categorie_titlu: 'Reguli de preț', lucrare: 'reduceri', titlu: 'Reduceri', camp: `${r.qty} produse`, original: fd(r), copie: x ? fd(x) : '—', pagina: base + '/' }); }
        for (const x of cd) if (!home.reduceri.some(r => r.qty === x.qty)) dif.push({ tip: 'reducere', categorie: 'reguli', categorie_titlu: 'Reguli de preț', lucrare: 'reduceri', titlu: 'Reduceri', camp: `${x.qty} produse`, original: '—', copie: fd(x), pagina: base + '/' });
      }
    }
    if (textePrint.length && D.site && D.site.cottonExtra != null) {   // supliment bumbac (din textele categoriilor cu tablouri/fotografii)
      const copieP = Math.round(D.site.cottonExtra * 100), gasite = [...new Set(textePrint.flatMap(procenteBumbac))];
      const toate = printCitite >= cats.filter(c => c.kind !== 'simple').length;   // „nu mai apare” se spune doar dacă am citit toate paginile care îl au
      if (gasite.length || toate) reguli.bumbac = gasite;
      const rb = x => ({ tip: 'bumbac', categorie: 'reguli', categorie_titlu: 'Reguli de preț', lucrare: 'bumbac', titlu: 'Pânză de bumbac', original: x, copie: `+${copieP}%`, pagina: base + '/' });
      if (!gasite.length) { if (toate) dif.push(rb('procentul pentru bumbac nu mai apare în textele originalului')); }
      else for (const p of gasite) if (p !== copieP) dif.push(rb(`+${p}%`));
    }
  }

  const { noi, cunoscute, nefolosite } = aplicaCunoscute(dif, known);
  if (!erori.length) for (const k of nefolosite) obs.push({ tip: 'nota', mesaj: `Intrarea din drift-known.json (${k.tip}, ${k.categorie}: „${clean(k.original)}” ↔ „${clean(k.copie)}”) nu mai corespunde niciunei diferențe — poate fi ștearsă` });
  const cod = noi.length ? 1 : erori.length ? 2 : 0;
  const rezumat = { diferente: noi.length, cunoscute: cunoscute.length, observatii: obs.length, erori: erori.length, lucrari_original: lucrariOriginal, lucrari_copie: lucrariCopieN };
  const res = {
    versiune: 1, verificat_la: (o.acum || new Date()).toISOString(), sursa: o.fixture ? `fixture:${o.fixture}` : base + '/', user_agent: o.fixture ? null : UA,
    cereri: cititor.cereri, pauza_ms: cititor.pauza, cod_iesire: cod, stare: cod === 1 ? 'diferente' : cod === 2 ? 'eroare' : 'identic', incomplet: erori.length > 0,
    categorii_verificate: cats.map(c => c.id), categorii_sarite: sarite, categorii_dezactivate: OFF,
    rezumat, reguli_original: reguli, lucrari_original: citite, pagini, diferente: noi.map(d => ({ ...d, cunoscuta_ca: cunoscutaCa(d) })), cunoscute, observatii: obs, erori,
  };
  res.raport_md = formatMd(res);
  return res;
}

/** Rezultat pentru o eroare neașteptată / de configurare (cod 2). */
export function rezultatEroare(e, o = {}) {
  const motiv = e instanceof EroareCitire ? e.message : `eroare internă: ${e && e.message || e}`;
  const res = { versiune: 1, verificat_la: new Date().toISOString(), sursa: o.fixture ? `fixture:${o.fixture}` : (o.base || ORIGINAL) + '/', user_agent: UA, cereri: 0, pauza_ms: PAUZA_MS, cod_iesire: 2, stare: 'eroare', incomplet: true, categorii_verificate: [], categorii_sarite: [], categorii_dezactivate: [], rezumat: { diferente: 0, cunoscute: 0, observatii: 0, erori: 1, lucrari_original: 0, lucrari_copie: 0 }, reguli_original: { reduceri: null, bumbac: null }, lucrari_original: [], pagini: [], diferente: [], cunoscute: [], observatii: [], erori: [{ pagina: '—', motiv }] };
  res.raport_md = formatMd(res); return res;
}

/* ───────────────────────── raportul ───────────────────────── */
const ETICHETE = { pret: 'preț diferit', varianta: 'variantă (dimensiune) schimbată', optiune_noua: 'variantă nouă pe original', optiune_disparuta: 'variantă dispărută de pe original', serie: 'serie diferită', titlu: 'titlu diferit', nou: 'lucrare nouă pe original', disparut: 'lucrare dispărută de pe original', categorie_noua: 'categorie nouă pe original', categorie_disparuta: 'categorie dispărută de pe original', reducere: 'reduceri diferite', bumbac: 'supliment bumbac diferit' };
const eticheta = t => ETICHETE[t] || t;
const dataRo = iso => iso.replace('T', ' ').replace(/:\d\d(?:\.\d+)?Z$/, ' UTC');
const rezultatText = res => res.cod_iesire === 0 ? `Totul coincide${res.cunoscute.length ? ` (${res.cunoscute.length} diferențe cunoscute, ignorate)` : ''}.`
  : res.cod_iesire === 1 ? `${res.diferente.length} ${res.diferente.length === 1 ? 'diferență nouă' : 'diferențe noi'} față de edart.ro${res.incomplet ? ' (verificare incompletă: vezi erorile)' : ''}. Decizia aparține proprietarului/artistului; nimic nu s-a modificat.`
  : 'Originalul nu a putut fi citit sau înțeles complet — NU se poate spune că totul coincide.';
const reguliText = res => { const r = res.reguli_original || {}, p = []; if (r.reduceri) p.push(r.reduceri.length ? 'reduceri ' + r.reduceri.map(x => `${x.qty} produse = ${x.off}%`).join(', ') : 'reduceri: niciuna găsită'); if (r.bumbac) p.push(r.bumbac.length ? 'bumbac ' + r.bumbac.map(x => `+${x}%`).join(', ') : 'bumbac: procent negăsit'); return p.length ? 'citite de pe original — ' + p.join(' · ') : ''; };
/** Raportul lizibil, în română, pentru terminal. */
export function formatText(res) {
  const L = [];
  L.push('Verificare edart.ro ↔ copie (js/data.js)', `  data:   ${dataRo(res.verificat_la)}`, `  sursa:  ${res.sursa}${res.user_agent ? ` — ${res.cereri} cereri, ≥ ${Math.round(res.pauza_ms / 100) / 10} s între ele, robots.txt respectat` : ''}`);
  L.push(`  citit:  ${res.categorii_verificate.length ? res.categorii_verificate.join(', ') : '—'}${res.categorii_sarite.length ? ` · fără prețuri, neverificate: ${res.categorii_sarite.join(', ')}` : ''}${res.categorii_dezactivate.length ? ` · dezactivate în copie (ignorate): ${res.categorii_dezactivate.join(', ')}` : ''}`);
  const rg = reguliText(res); if (rg) L.push(`  reguli: ${rg}`);
  L.push(`  lucrări: ${res.rezumat.lucrari_original} pe original · ${res.rezumat.lucrari_copie} în copie`, '');
  const sec = (titlu, lista, f) => { if (!lista.length) return; L.push(`${titlu} (${lista.length})`); lista.forEach((x, i) => L.push(...f(x, i + 1))); L.push(''); };
  const dif = (d, i) => [` ${i}. [${eticheta(d.tip)}] ${d.categorie_titlu} · ${d.titlu}${d.camp ? ` · ${d.camp}` : ''}`, `      original: ${d.original}`, `      copie:    ${d.copie}`, ...(d.motiv ? [`      motiv:    ${d.motiv}`] : [])];
  sec('DIFERENȚE NOI', res.diferente, dif);
  sec('DIFERENȚE CUNOSCUTE (recunoscute în tools/drift-known.json; nu schimbă codul de ieșire)', res.cunoscute, dif);
  sec('ERORI DE CITIRE', res.erori, (e, i) => [` ${i}. ${e.pagina}: ${e.motiv}`]);
  sec('OBSERVAȚII (nu schimbă codul de ieșire)', res.observatii, (x, i) => [` ${i}. ${x.mesaj}`]);
  L.push(`REZULTAT: ${rezultatText(res)} Cod de ieșire: ${res.cod_iesire}.`);
  return L.join('\n') + '\n';
}
const mdEsc = (s, max = 200) => { s = clean(s); if (s.length > max) s = s.slice(0, max - 1) + '…'; return s.replace(/[\\`*_{}\[\]<>|#~]/g, m => '\\' + m).replace(/@/g, '@\u200b'); };
/** Raportul în Markdown (corpul issue-ului de pe GitHub), cu text provenit din pagini curățat de marcaje. */
export function formatMd(res) {
  const L = [];
  L.push(`Verificare automată a copiei (\`js/data.js\`) față de [edart.ro](${ORIGINAL}/) — ${dataRo(res.verificat_la)}.`, '');
  L.push(`**Rezultat:** ${mdEsc(rezultatText(res), 400)}`, '');
  if (res.sursa && !res.sursa.startsWith('fixture:')) L.push(`Citit: ${res.pagini.length} pagini (${res.cereri} cereri) · ${res.rezumat.lucrari_original} lucrări pe original, ${res.rezumat.lucrari_copie} în copie · categorii: ${res.categorii_verificate.join(', ') || '—'}.`, '');
  { const rg = reguliText(res); if (rg) L.push(`Reguli ${mdEsc(rg, 300)}.`, ''); }
  const tabel = (lista, cuMotiv) => {
    L.push(`| Tip | Categorie | Lucrare | Original (edart.ro) | Copie (js/data.js) |${cuMotiv ? ' Motiv |' : ''}`, `|---|---|---|---|---|${cuMotiv ? '---|' : ''}`);
    for (const d of lista) {
      const lucr = d.pagina_copie ? `[${mdEsc(d.titlu, 80)}](${d.pagina_copie})` : mdEsc(d.titlu, 80);
      L.push(`| ${eticheta(d.tip)} | ${mdEsc(d.categorie_titlu, 60)} | ${lucr}${d.camp ? ` · ${mdEsc(d.camp, 40)}` : ''} | ${mdEsc(d.original)} | ${mdEsc(d.copie)} |${cuMotiv ? ` ${mdEsc(d.motiv || '')} |` : ''}`);
    }
    L.push('');
  };
  if (res.diferente.length) { L.push(`### Diferențe noi (${res.diferente.length})`, ''); tabel(res.diferente, false); }
  if (res.erori.length) { L.push(`### Erori de citire (${res.erori.length})`, '', 'Verificarea este incompletă: nu se poate spune că totul coincide.', ''); res.erori.forEach(e => L.push(`- ${mdEsc(e.pagina, 80)}: ${mdEsc(e.motiv, 420)}`)); L.push(''); }
  if (res.cunoscute.length) { L.push(`### Diferențe cunoscute (${res.cunoscute.length})`, '', 'Recunoscute în `tools/drift-known.json`; nu schimbă rezultatul.', ''); tabel(res.cunoscute, true); }
  if (res.observatii.length) { L.push(`### Observații (${res.observatii.length})`, ''); res.observatii.forEach(x => L.push(`- ${mdEsc(x.mesaj, 300)}`)); L.push(''); }
  if (res.diferente.length) {
    L.push('### Ce urmează', '', '1. Verifică cu artistul ce este corect (prețuri, titluri, lucrări). Nimic nu s-a modificat automat.',
      '2. Dacă originalul s-a schimbat: actualizează `js/data.js` (și, la nevoie, textele traduse).',
      '3. Dacă diferența este intenționată: adaug-o în lista `cunoscute` din `tools/drift-known.json` (intrările de mai jos sunt gata de lipit; completează „motiv”).',
      '4. Issue-ul se închide singur la prima verificare fără diferențe noi. Detalii: `docs/drift.md`.', '',
      '<details><summary>Intrări gata de lipit în <code>tools/drift-known.json</code></summary>', '', '```json', JSON.stringify(res.diferente.map(d => d.cunoscuta_ca), null, 2).replace(/`/g, "'"), '```', '', '</details>', '');
  }
  let md = L.join('\n');
  if (md.length > 60000) md = md.slice(0, 59800) + '\n\n… raport trunchiat (prea lung pentru un issue); rulează `node tools/drift-check.mjs` pentru varianta completă.\n';
  return md;
}

/* ───────────────────────── linia de comandă ───────────────────────── */
const AJUTOR = `Folosire: node tools/drift-check.mjs [opțiuni]
  --json            ieșire JSON pe stdout (include „raport_md”)
  --md FIȘIER       scrie și raportul Markdown în FIȘIER
  --fixture DIR     citește paginile salvate din DIR (robots.txt, home.html, <categorie>.html), fără rețea
  --data FIȘIER     alt js/data.js (implicit js/data.js)
  --known FIȘIER    diferențe cunoscute (implicit tools/drift-known.json; „none” = niciuna)
  --base URL        înlocuiește https://edart.ro (doar pentru teste, pe un server local)
Cod de ieșire: 0 = totul coincide · 1 = diferențe · 2 = originalul nu a putut fi citit/înțeles.
Pe un calculator din spatele unui proxy: NODE_USE_ENV_PROXY=1 node tools/drift-check.mjs
`;
export function citesteArgs(argv) {
  const o = { json: false };
  for (let i = 0; i < argv.length; i++) {
    let [a, v] = /^--[^=]+=/.test(argv[i]) ? [argv[i].slice(0, argv[i].indexOf('=')), argv[i].slice(argv[i].indexOf('=') + 1)] : [argv[i], undefined];
    const val = () => { if (v !== undefined) return v; if (i + 1 >= argv.length) throw new EroareCitire(`${a} cere o valoare`); return argv[++i]; };
    if (a === '--json') o.json = true;
    else if (a === '--md') o.md = val();
    else if (a === '--fixture') o.fixture = val();
    else if (a === '--data') o.data = val();
    else if (a === '--known') o.known = val();
    else if (a === '--base') o.base = val();
    else if (a === '-h' || a === '--help') o.help = true;
    else throw new EroareCitire(`opțiune necunoscută: ${a}`);
  }
  return o;
}
export async function main(argv, io = { out: s => process.stdout.write(s), err: s => process.stderr.write(s) }) {
  let o; try { o = citesteArgs(argv); } catch (e) { io.err(`drift-check: ${e.message}\n${AJUTOR}`); return 2; }
  if (o.help) { io.out(AJUTOR); return 0; }
  let res;
  try { res = await ruleaza({ ...o, log: s => io.err(s + '\n') }); } catch (e) { if (!(e instanceof EroareCitire)) io.err(`drift-check: ${e && e.stack || e}\n`); res = rezultatEroare(e, o); }
  if (o.md) { try { fs.writeFileSync(o.md, res.raport_md); } catch (e) { io.err(`drift-check: nu pot scrie ${o.md}: ${e.message}\n`); return 2; } }
  io.out(o.json ? JSON.stringify(res, null, 2) + '\n' : formatText(res));
  return res.cod_iesire;
}
const esteProgramulPrincipal = () => { try { return fs.realpathSync(process.argv[1]) === fs.realpathSync(fileURLToPath(import.meta.url)); } catch { return false; } };
if (esteProgramulPrincipal()) {
  // ATENȚIE: un cod de ieșire 1 înseamnă „diferențe”; erorile neașteptate trebuie să dea 2, nu codul implicit 1 al lui Node.
  process.on('uncaughtException', e => { console.error('drift-check: eroare neașteptată:', e && e.stack || e); process.exit(2); });
  process.on('unhandledRejection', e => { console.error('drift-check: eroare neașteptată:', e && e.stack || e); process.exit(2); });
  main(process.argv.slice(2)).then(c => { process.exitCode = c; });
}
