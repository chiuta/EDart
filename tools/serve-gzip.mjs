#!/usr/bin/env node
// Server static minimal pentru măsurători de performanță: comprimă textul și trimite Cache-Control: max-age=600, ca GitHub Pages.
// (python3 -m http.server nu comprimă, deci ar umfla cifrele cu 60–75 % la HTML/JS/CSS/JSON.)
// Folosire:  node tools/serve-gzip.mjs <director_site> [port=8812]            gzip, ca pe GitHub Pages
//            BR=1 node tools/serve-gzip.mjs <director_site> [port=8812]       brotli: arată ce s-ar câștiga pe un hosting cu brotli
// Doar pe 127.0.0.1; fără dependențe.
import http from 'node:http';
import fs from 'node:fs';
import path from 'node:path';
import zlib from 'node:zlib';

const root = path.resolve(process.argv[2] || '.'), port = +process.argv[3] || 8812, BR = !!process.env.BR;
const MT = { '.html': 'text/html; charset=utf-8', '.js': 'text/javascript; charset=utf-8', '.mjs': 'text/javascript; charset=utf-8', '.css': 'text/css; charset=utf-8', '.json': 'application/json; charset=utf-8', '.svg': 'image/svg+xml', '.xml': 'application/xml; charset=utf-8', '.webmanifest': 'application/manifest+json', '.txt': 'text/plain; charset=utf-8', '.png': 'image/png', '.jpg': 'image/jpeg', '.jpeg': 'image/jpeg', '.webp': 'image/webp', '.ico': 'image/x-icon', '.woff2': 'font/woff2', '.ttf': 'font/ttf', '.woff': 'font/woff' };
const TEXT = /^(text\/|application\/(json|xml|manifest\+json)|image\/svg)/;
const cache = new Map();   // fișier comprimat o singură dată (brotli pe fișiere mari e lent)
const enc = buf => BR ? zlib.brotliCompressSync(buf, { params: { [zlib.constants.BROTLI_PARAM_QUALITY]: 6, [zlib.constants.BROTLI_PARAM_SIZE_HINT]: buf.length } }) : zlib.gzipSync(buf, { level: 6 });

http.createServer((req, res) => {
  let u; try { u = decodeURIComponent(new URL(req.url, 'http://x').pathname); } catch (e) { res.writeHead(400); return res.end(); }
  let f = path.join(root, u);
  if (f !== root && !f.startsWith(root + path.sep)) { res.writeHead(403); return res.end(); }
  fs.stat(f, (e, st) => {
    if (!e && st.isDirectory()) { if (!u.endsWith('/')) { res.writeHead(301, { Location: u + '/' }); return res.end(); } f = path.join(f, 'index.html'); }
    fs.readFile(f, (e2, buf) => {
      let code = 200, ext = path.extname(f).toLowerCase();
      if (e2) { code = 404; ext = '.html'; buf = (() => { try { return fs.readFileSync(path.join(root, '404.html')); } catch (e3) { return Buffer.from('not found'); } })(); }
      const ct = MT[ext] || 'application/octet-stream';
      const h = { 'Content-Type': ct, 'Cache-Control': 'max-age=600', 'Vary': 'Accept-Encoding' };
      const want = (BR ? /\bbr\b/ : /\bgzip\b/).test(req.headers['accept-encoding'] || '');
      if (TEXT.test(ct) && want && buf.length > 150) {
        const k = f + '|' + buf.length; if (!cache.has(k)) cache.set(k, enc(buf));
        buf = cache.get(k); h['Content-Encoding'] = BR ? 'br' : 'gzip';
      }
      h['Content-Length'] = buf.length; res.writeHead(code, h); res.end(req.method === 'HEAD' ? undefined : buf);
    });
  });
}).listen(port, '127.0.0.1', () => console.log('servește ' + root + ' pe http://127.0.0.1:' + port + '/ (' + (BR ? 'brotli' : 'gzip') + ')'));
