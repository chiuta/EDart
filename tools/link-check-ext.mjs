#!/usr/bin/env node
/* link-check-ext — audit al linkurilor EXTERNE (cu curl; fără dependențe).
   Pas 1:  node tools/link-check.mjs <site> --externals /tmp/ext.json      (inventarul URL-urilor externe)
   Pas 2:  node tools/link-check-ext.mjs /tmp/ext.json [--out /tmp/ext-result.json] [--concurrency 3] [--timeout 20] [--sample 3]
   Pentru fiecare URL: HEAD (curl -sIL), apoi GET dacă HEAD e respins; clasifică: ok / redirecționat / moartă / blocată / neverificabil / eroare.
   · gazdele refuzate de proxy-ul mediului (CONNECT 403/407) sunt „neverificabil din mediu”, NU moarte;
   · Facebook / Instagram cer autentificare pentru postări: se verifică doar un eșantion (--sample) ca să se documenteze comportamentul,
     restul rămân „neverificabil (cere autentificare)”; nu se insistă după 429 (nu ocolim limite);
   · videoclipurile YouTube se verifică prin oEmbed (200 = există; 401 = există, încorporarea dezactivată; 404 = șters/privat);
   · șabloanele de distribuire (…?url=, …/embed/) nu sunt pagini: sunt raportate ca atare; URL-urile trunchiate de Facebook („...”) sunt marcate. */
import fs from 'node:fs';
import { execFile } from 'node:child_process';

const args = process.argv.slice(2), pos = [], opt = { out: '', conc: 3, timeout: 20, sample: 3 };
for (let i = 0; i < args.length; i++) {
  const a = args[i], eq = a.indexOf('='), k = a.startsWith('--') && eq > 0 ? a.slice(0, eq) : a, v = a.startsWith('--') && eq > 0 ? a.slice(eq + 1) : null, val = () => (v !== null ? v : args[++i]);
  if (k === '--out') opt.out = val(); else if (k === '--concurrency') opt.conc = Math.max(1, +val() || 3); else if (k === '--timeout') opt.timeout = Math.max(5, +val() || 20); else if (k === '--sample') opt.sample = Math.max(0, +val() || 0);
  else if (k.startsWith('-')) { console.error('opțiune necunoscută: ' + k); process.exit(2); } else pos.push(a);
}
if (!pos[0]) { console.error('Folosire: node tools/link-check-ext.mjs <inventar.json> [--out rezultat.json] [--concurrency N] [--timeout S] [--sample N]'); process.exit(2); }
const inv = JSON.parse(fs.readFileSync(pos[0], 'utf8'));
const UA = 'edart-link-audit/1.0 (+https://edart.fediverse.ro)';

const curl = (argv) => new Promise(res => execFile('curl', argv, { timeout: (opt.timeout + 10) * 1000, maxBuffer: 4 << 20 }, (err, out, errTxt) => res({ code: err ? (err.code === 'ENOENT' ? -1 : err.status ?? err.code) : 0, out: String(out || ''), err: String(errTxt || '') })));
const FMT = '%{http_code}\t%{url_effective}\t%{num_redirects}\t%{size_download}';
async function probe(url, method) {
  const a = ['-sS', '-L', '--max-redirs', '6', '-m', String(opt.timeout), '-A', UA, '-o', '/dev/null', '-w', FMT];
  if (method === 'HEAD') a.unshift('-I'); else a.push('-r', '0-2047');
  const r = await curl([...a, url]);
  const [code, eff, redirs, size] = r.out.trim().split('\t');
  return { http: +code || 0, final: eff || url, redirects: +redirs || 0, curlExit: r.code, err: r.err.trim().split('\n').pop().slice(0, 160) };
}
const loginish = u => /\/(?:accounts\/login|login)(?:[/?]|$)|checkpoint|consent\.(?:google|youtube)/i.test(u);
function classify(url, r) {
  const host = new URL(url).hostname;
  if (r.http === 0) {
    if (/CONNECT tunnel failed|response 40[37]|proxy/i.test(r.err) || r.curlExit === 56 || r.curlExit === 97) return ['neverificabil', 'gazdă refuzată de proxy-ul mediului (' + (r.err || 'CONNECT refuzat') + ')'];
    if (r.curlExit === 6) return ['moartă', 'domeniul nu se rezolvă (curl 6)'];
    if (r.curlExit === 28) return ['neverificabil', 'timeout ' + opt.timeout + ' s'];
    return ['neverificabil', 'eroare curl ' + r.curlExit + (r.err ? ': ' + r.err : '')];
  }
  if (loginish(r.final) && !loginish(url)) return ['neverificabil', 'redirecționat la pagina de autentificare (' + r.http + ')'];
  if (r.http === 404 || r.http === 410) return ['moartă', 'HTTP ' + r.http];
  if (r.http === 401 || r.http === 403 || r.http === 429 || r.http === 999 || r.http === 451) return ['neverificabil', 'HTTP ' + r.http + ' (blocat / cere autentificare / limită de cereri)'];
  if (r.http >= 500) return ['eroare', 'HTTP ' + r.http + ' (eroare de server)'];
  if (r.http >= 400) return ['moartă', 'HTTP ' + r.http];
  const moved = (() => { try { const a = new URL(url), b = new URL(r.final); return a.hostname !== b.hostname ? 'mutat pe ' + b.hostname : (a.pathname.replace(/\/$/, '') !== b.pathname.replace(/\/$/, '') ? 'redirecționat la ' + b.pathname : ''); } catch (e) { return ''; } })();
  return [moved ? 'redirecționat' : 'ok', 'HTTP ' + r.http + (moved ? ' · ' + moved : '')];
}
async function check(url) {
  let r = await probe(url, 'HEAD');
  if (r.http === 0 || r.http >= 400 || r.http === 405 || r.http === 501) { const g = await probe(url, 'GET'); if (g.http !== 0 || r.http === 0) r = { ...g, via: 'GET' }; }
  else r.via = 'HEAD';
  return r;
}
async function ytOembed(url) {
  const id = new URL(url).searchParams.get('v');
  const r = await curl(['-sS', '-m', String(opt.timeout), '-A', UA, '-o', '/dev/null', '-w', '%{http_code}', 'https://www.youtube.com/oembed?format=json&url=' + encodeURIComponent('https://www.youtube.com/watch?v=' + id)]);
  const c = +r.out.trim() || 0;
  if (c === 200) return ['ok', 'oEmbed 200'];
  if (c === 401) return ['ok', 'oEmbed 401: există, dar încorporarea este dezactivată de proprietar (iframe-ul din aplicație nu va merge)'];
  if (c === 404) return ['moartă', 'oEmbed 404: videoclip șters sau privat'];
  return ['neverificabil', 'oEmbed ' + (c || 'fără răspuns: ' + r.err.trim().slice(0, 100))];
}

/* clasificarea intrărilor din inventar */
const items = [], skipped = [];
const sampleOf = (arr, n) => (arr.length <= n ? arr : Array.from({ length: n }, (_, i) => arr[Math.floor(i * (arr.length - 1) / Math.max(1, n - 1))]));
const groups = { social: { instagram: [], facebook: [] }, yt: [] };
for (const e of inv) {
  const u = e.url, kinds = e.kinds.join('+');
  let h; try { h = new URL(u); } catch (x) { continue; }
  if (/\.\.\.|…/.test(u)) { skipped.push({ url: u, status: 'trunchiată', note: 'URL tăiat de Facebook („...”): nu poate funcționa; apare doar ca text în postare', kinds, count: e.count }); continue; }
  if (/[?=]$|\/embed\/$|\/uploads\/$|instagram\.com\/p\/$/.test(u)) { skipped.push({ url: u, status: 'șablon', note: 'șablon de distribuire/încorporare folosit de aplicație, nu o pagină', kinds, count: e.count }); continue; }
  if (/(^|\.)instagram\.com$/.test(h.hostname) && /^\/p\//.test(h.pathname)) { groups.social.instagram.push(e); continue; }
  if (/(^|\.)facebook\.com$/.test(h.hostname) && /\/(photo\.php|posts|photo|videos|permalink\.php|reel)/.test(h.pathname + h.search)) { groups.social.facebook.push(e); continue; }
  if (/(^|\.)youtube\.com$/.test(h.hostname) && h.pathname === '/watch') { groups.yt.push(e); continue; }
  items.push(e);
}
const results = [];
const note = (e, status, why, extra) => results.push({ url: e.url, host: new URL(e.url).hostname, status, note: why, kinds: e.kinds.join('+'), count: e.count, ...extra });
async function pool(list, fn) { let i = 0; await Promise.all(Array.from({ length: opt.conc }, async () => { for (; i < list.length;) { const e = list[i++]; await fn(e); await new Promise(r => setTimeout(r, 120)); } })); }

await pool(items, async e => { const r = await check(e.url), [st, why] = classify(e.url, r); note(e, st, why, { http: r.http, final: r.final === e.url ? undefined : r.final, via: r.via }); });
await pool(groups.yt, async e => { const [st, why] = await ytOembed(e.url); note(e, st, why, { via: 'oEmbed' }); });
for (const net of ['instagram', 'facebook']) {
  const all = groups.social[net], smp = new Set(sampleOf(all, opt.sample).map(e => e.url));
  let stop = false;
  for (const e of all) {
    if (!smp.has(e.url) || stop) { note(e, 'neverificabil', 'postare ' + net + ': cere autentificare; neverificabil fără cont (nu se insistă; verificat doar un eșantion)', { via: 'nesondat' }); continue; }
    const r = await check(e.url), [st, why] = classify(e.url, r);
    note(e, st, why + ' [eșantion]', { http: r.http, final: r.final === e.url ? undefined : r.final, via: r.via });
    if (r.http === 429) stop = true;
    await new Promise(r2 => setTimeout(r2, 1500));
  }
}
for (const s of skipped) results.push({ ...s, host: new URL(s.url).hostname, via: '-' });
results.sort((a, b) => a.host.localeCompare(b.host) || a.url.localeCompare(b.url));
if (opt.out) fs.writeFileSync(opt.out, JSON.stringify(results, null, 1));
const tally = {}; for (const r of results) tally[r.status] = (tally[r.status] || 0) + 1;
console.log('link-check-ext:', results.length, 'URL-uri;', Object.entries(tally).map(([k, v]) => k + ' ' + v).join(' · '));
const interesting = results.filter(r => !['ok'].includes(r.status) && !(r.via === 'nesondat'));
for (const r of interesting) console.log(' ', r.status.padEnd(14), r.url.slice(0, 110).padEnd(110), r.note);
process.exitCode = results.some(r => r.status === 'moartă') ? 1 : 0;   // 1 doar la linkuri clar moarte (404/410/domeniu inexistent); blocate/neverificabile nu contează
