#!/usr/bin/env node
// Importă local conținutul de pe edart.ro: imaginile (în ./media) și textele integrale ale articolelor (js/articles.js).
// Rulează-l pe calculatorul tău (Node >= 24), DOAR cu acordul autorului (Eugen Demetercă) pentru conținutul său.
//   node tools/import-edart.mjs            # descarcă imagini + articole
//   node tools/import-edart.mjs --rewrite  # în plus, schimbă adresele imaginilor din js/data.js către ./media (site independent de edart.ro)
import { readFile, writeFile, mkdir, access } from 'node:fs/promises';
import { dirname } from 'node:path';
const BASE = 'https://edart.ro/wp-content/uploads/';
const UA = { 'User-Agent': 'EDart-importer/1.0 (+uz personal, cu acordul autorului)' };
const sleep = ms => new Promise(r => setTimeout(r, ms));
const data = await readFile('js/data.js', 'utf8');
const urls = [...new Set(data.match(/https:\/\/edart\.ro\/wp-content\/uploads\/[^'"\s)]+\.(?:jpe?g|png|webp)/gi) || [])];
console.log(urls.length, 'imagini în data.js');
let ok = 0, fail = 0;
for (const u of urls) {
  const rel = u.slice(BASE.length), out = 'media/' + rel;
  try { await access(out); ok++; continue; } catch {}
  try {
    const r = await fetch(u, { headers: UA }); if (!r.ok) throw new Error(r.status);
    await mkdir(dirname(out), { recursive: true }); await writeFile(out, Buffer.from(await r.arrayBuffer())); ok++;
  } catch (e) { fail++; console.warn('eșec', rel, e.message); }
  await sleep(150);
}
console.log('imagini descărcate:', ok, 'eșecuri:', fail);

const posts = { 'fotografii-simple': 'vrei-sa-faci-cele-mai-bune-fotografii-e-simplu', 'prelucrata-sau-nu': 'fotografia-prelucrata-sau-neprelucrata', 'making-of-fire-punk': 'making-of-fire-punk-sau-cum-ajungi-de-la-ou-la-ilustratie' };
const dec = s => s.replace(/&#(\d+);/g, (_, n) => String.fromCodePoint(+n)).replace(/&#x([0-9a-f]+);/gi, (_, n) => String.fromCodePoint(parseInt(n, 16))).replace(/&nbsp;/g, ' ').replace(/&amp;/g, '&').replace(/&quot;/g, '"').replace(/&lt;/g, '<').replace(/&gt;/g, '>').replace(/&hellip;/g, '…');
const res = {};
for (const [id, slug] of Object.entries(posts)) {
  const html = await (await fetch('https://edart.ro/' + slug + '/', { headers: UA })).text();
  const art = (html.match(/<article[\s\S]*?<\/article>/i) || [html])[0].replace(/<(script|style)[\s\S]*?<\/\1>/gi, '');
  const blocks = [...art.matchAll(/<(h[2-4]|p|li)\b[^>]*>([\s\S]*?)<\/\1>/gi)].map(m => ({ h: /^h/i.test(m[1]), t: dec(m[2].replace(/<[^>]+>/g, '')).replace(/\s+/g, ' ').trim() })).filter(b => b.t);
  res[id] = blocks; console.log(id, blocks.length, 'blocuri');
  await sleep(300);
}
await writeFile('js/articles.js', '/* text integral importat cu tools/import-edart.mjs */\n(function(){var A=' + JSON.stringify(res) + ';(window.EDART.posts||[]).forEach(function(p){if(A[p.id]&&A[p.id].length)p.full=A[p.id];});})();\n');
console.log('scris js/articles.js');
if (process.argv.includes('--rewrite')) { await writeFile('js/data.js', data.split(BASE).join('media/')); console.log('adrese imagini rescrise către ./media'); }
