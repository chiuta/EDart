#!/usr/bin/env node
// Importă postări Facebook / Instagram (din exportul oficial Meta) și videoclipuri YouTube (flux RSS public)
// în js/social.js. Poate fi rulat de mai multe ori: combină cu ce există deja (fără dubluri).
//
// Exemple:
//   node tools/import-social.mjs --facebook export-fb/your_facebook_activity/posts/your_posts__check_ins__photos_and_videos_1.json --fb-root export-fb
//   node tools/import-social.mjs --instagram export-ig/your_instagram_activity/media/posts_1.json --ig-root export-ig
//   node tools/import-social.mjs --youtube @handle        (sau --youtube UCxxxxxxxxxxxxxxxxxxxxxx)
//
// Exportul se cere din: Facebook/Instagram → Setări → Centrul de conturi → Informațiile tale → Descarcă informațiile (format JSON).
import { readFile, writeFile, mkdir, copyFile } from 'node:fs/promises';
import { existsSync } from 'node:fs';
import path from 'node:path';
import vm from 'node:vm';

const args = Object.fromEntries(process.argv.slice(2).reduce((a, x, i, arr) => (x.startsWith('--') ? [...a, [x.slice(2), arr[i + 1] && !arr[i + 1].startsWith('--') ? arr[i + 1] : true]] : a), []));
const OUT = args.out || 'js/social.js';
const MEDIA = args['media-dir'] || 'media/social';

// Meta scrie textul UTF-8 ca și cum ar fi latin1 („mojibake”); îl reparăm.
const fix = (s) => { try { return Buffer.from(String(s ?? ''), 'latin1').toString('utf8'); } catch { return String(s ?? ''); } };
const iso = (ts) => new Date(ts * 1000).toISOString().slice(0, 10);

async function existing() {
  if (!existsSync(OUT)) return [];
  const ctx = { window: {} };
  vm.runInNewContext(await readFile(OUT, 'utf8'), ctx);
  return (ctx.window.EDART_SOCIAL && ctx.window.EDART_SOCIAL.items) || [];
}
async function localMedia(root, uri) {
  if (!uri || !root) return null;
  const src = path.join(root, uri);
  if (!existsSync(src)) return null;
  await mkdir(MEDIA, { recursive: true });
  const name = path.basename(uri);
  await copyFile(src, path.join(MEDIA, name));
  return `${MEDIA}/${name}`;
}

async function facebook(file, root) {
  const arr = JSON.parse(await readFile(file, 'utf8')), out = [];
  for (const p of arr) {
    const text = fix((p.data || []).map((d) => d.post).filter(Boolean).join('\n\n') || p.title || '');
    let img = null;
    for (const a of p.attachments || []) for (const d of a.data || []) if (d.media && /\.(jpe?g|png|webp)$/i.test(d.media.uri || '')) { img = img || await localMedia(root, d.media.uri); }
    if (!text && !img) continue;
    out.push({ id: 'fb' + p.timestamp, src: 'facebook', date: iso(p.timestamp), text, img, url: 'http://facebook.com/eugen.de.16' });
  }
  return out;
}
async function instagram(file, root) {
  const arr = JSON.parse(await readFile(file, 'utf8')), out = [];
  for (const p of arr) {
    const m = (p.media || [])[0]; if (!m) continue;
    const ts = m.creation_timestamp || p.creation_timestamp;
    const uri = m.uri || '';
    out.push({ id: 'ig' + ts, src: 'instagram', date: iso(ts), text: fix(m.title || p.title || ''), img: /\.(jpe?g|png|webp)$/i.test(uri) ? await localMedia(root, uri) : null, url: 'https://www.instagram.com/artedvibe' });
  }
  return out;
}
async function youtube(who) {
  let id = who;
  if (!/^UC[\w-]{22}$/.test(who)) {
    const h = who.startsWith('@') ? who : '@' + who;
    const html = await (await fetch('https://www.youtube.com/' + h)).text();
    const m = html.match(/"channelId":"(UC[\w-]{22})"/) || html.match(/channel_id=(UC[\w-]{22})/);
    if (!m) throw new Error('Nu am găsit ID-ul canalului pentru ' + h);
    id = m[1];
  }
  const xml = await (await fetch('https://www.youtube.com/feeds/videos.xml?channel_id=' + id)).text();
  const dec = (s) => s.replace(/&amp;/g, '&').replace(/&lt;/g, '<').replace(/&gt;/g, '>').replace(/&quot;/g, '"').replace(/&#39;/g, "'");
  return [...xml.matchAll(/<entry>([\s\S]*?)<\/entry>/g)].map(([, e]) => {
    const g = (re) => (e.match(re) || [])[1] || '';
    const vid = g(/<yt:videoId>(.*?)<\/yt:videoId>/);
    return { id: 'yt' + vid, src: 'youtube', date: g(/<published>(.*?)T/), text: dec(g(/<media:title>([\s\S]*?)<\/media:title>/)) + (g(/<media:description>([\s\S]*?)<\/media:description>/) ? '\n\n' + dec(g(/<media:description>([\s\S]*?)<\/media:description>/)).slice(0, 600) : ''), video: vid, img: `https://i.ytimg.com/vi/${vid}/hqdefault.jpg`, url: 'https://www.youtube.com/watch?v=' + vid };
  });
}

let all = await existing();
const add = (xs) => { const seen = new Set(all.map((x) => x.id)); for (const x of xs) if (!seen.has(x.id)) { all.push(x); seen.add(x.id); } return xs.length; };
if (args.facebook) console.log('Facebook:', add(await facebook(args.facebook, args['fb-root'])));
if (args.instagram) console.log('Instagram:', add(await instagram(args.instagram, args['ig-root'])));
if (args.youtube) console.log('YouTube:', add(await youtube(args.youtube)));
all.sort((a, b) => b.date.localeCompare(a.date));
await mkdir(path.dirname(OUT), { recursive: true });
await writeFile(OUT, `/* Generat de tools/import-social.mjs — ${new Date().toISOString().slice(0, 10)} */\nwindow.EDART_SOCIAL = JSON.parse(${JSON.stringify(JSON.stringify({ items: all }))});\n`);
console.log('Total în', OUT + ':', all.length);
