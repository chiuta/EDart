#!/usr/bin/env bash
# Verificări rapide, deterministe și FĂRĂ browser. Le rulează `npm run check` și .github/workflows/ci.yml (jobul „checks”).
# Folosire:  tools/check.sh [director_site=_site]
#   Site-ul trebuie construit înainte:  tools/build-site.sh _site --prod   (sau:  npm run check, care face ambele).
# Verificările scrise separat (i18n-check, seo-check, link-check) rulează doar dacă fișierul există; cele lipsă sunt sărite cu o notă,
# deci scriptul rămâne valid indiferent de ordinea în care sunt integrate ramurile.
set -uo pipefail
cd "$(dirname "$0")/.."
SITE="${1:-_site}"
[ -d "$SITE" ] || { echo "Directorul $SITE nu există — rulează întâi: tools/build-site.sh $SITE --prod" >&2; exit 2; }

GH="${GITHUB_ACTIONS:-}"                      # în Actions: grupuri pliabile și adnotări
grp()  { [ -n "$GH" ] && echo "::group::$1" || echo "── $1"; }
endg() { [ -n "$GH" ] && echo "::endgroup::" || true; }
warn() { [ -n "$GH" ] && echo "::warning::$1" || echo "! $1"; }
fail() { [ -n "$GH" ] && echo "::error::$1" || echo "✗ $1"; }
FAILED=0

run() {                                       # run <titlu> <comandă…>
  local title="$1"; shift
  grp "$title"
  if "$@"; then endg; echo "✓ $title"; else endg; fail "$title a eșuat"; FAILED=$((FAILED + 1)); fi
}
opt() {                                       # opt <script.mjs> [argumente…] — rulează doar dacă scriptul există
  local f="$1"; shift
  if [ -f "$f" ]; then run "node $f $*" node "$f" "$@"; else echo "· $f nu există (încă) — sărit"; fi
}

# .well-known/security.txt (RFC 9116): Contact obligatoriu, Expires o singură dată, în viitor; avertisment sub 30 de zile.
check_security_txt() {
  node --input-type=module - ".well-known/security.txt" <<'JS'
import fs from 'node:fs';
const f = process.argv[2], t = fs.readFileSync(f, 'utf8'), lines = t.split(/\r?\n/);
const all = k => lines.filter(l => l.toLowerCase().startsWith(k.toLowerCase() + ':')).map(l => l.slice(k.length + 1).trim());
const bad = [];
const contact = all('Contact'), exp = all('Expires');
if (!contact.length) bad.push('lipsește „Contact:”');
if (exp.length !== 1) bad.push('„Expires:” trebuie să apară exact o dată');
else {
  const d = new Date(exp[0]);
  if (isNaN(d)) bad.push('„Expires:” nu e o dată ISO 8601 validă: ' + exp[0]);
  else {
    const days = Math.floor((d - Date.now()) / 864e5);
    if (days < 0) bad.push('security.txt a expirat la ' + exp[0] + ' — reînnoiește „Expires:”');
    else { console.log(`Contact: ${contact.join(', ')}; Expires ${exp[0]} (peste ${days} de zile)`); if (days < 30) console.log(process.env.GITHUB_ACTIONS ? `::warning::security.txt expiră în ${days} zile` : `! security.txt expiră în ${days} zile`); }
  }
}
if (bad.length) { console.error(bad.join('\n')); process.exit(1); }
JS
}

# Antetele de securitate există în trei locuri care trebuie să rămână identice: meta CSP din index.html, _headers (Netlify/Cloudflare Pages) și
# deploy/nginx-edart-headers.conf (nginx). Verifică CSP (meta + `frame-ancestors 'none'`), Permissions-Policy și lista de antete.
check_headers_consistency() {
  node --input-type=module - <<'JS'
import fs from 'node:fs';
const rd = f => fs.readFileSync(f, 'utf8'), bad = [];
const idx = rd('index.html'), hd = rd('_headers'), ng = rd('deploy/nginx-edart-headers.conf');
const dirs = s => s.split(';').map(x => x.trim()).filter(Boolean);
const sameSet = (a, b) => JSON.stringify([...a].sort()) === JSON.stringify([...b].sort());
const meta = (/<meta http-equiv="Content-Security-Policy" content="([^"]*)"/.exec(idx) || [])[1];
const hCsp = (/^\s*Content-Security-Policy:\s*(.+?)\s*$/m.exec(hd) || [])[1];
const nCsp = (/^add_header Content-Security-Policy "([^"]*)"/m.exec(ng) || [])[1];
if (!meta || !hCsp || !nCsp) bad.push('nu am găsit CSP în index.html / _headers / nginx-edart-headers.conf');
else {
  const want = [...dirs(meta), "frame-ancestors 'none'"];
  if (!sameSet(want, dirs(hCsp))) bad.push('CSP din _headers diferă de meta CSP (+ frame-ancestors \'none\')');
  if (!sameSet(want, dirs(nCsp))) bad.push('CSP din deploy/nginx-edart-headers.conf diferă de meta CSP (+ frame-ancestors \'none\')');
}
const hPp = (/^\s*Permissions-Policy:\s*(.+?)\s*$/m.exec(hd) || [])[1];
const nPp = (/^add_header Permissions-Policy '([^']*)'/m.exec(ng) || [])[1];
if (!hPp || !nPp || hPp !== nPp) bad.push('Permissions-Policy diferă între _headers și deploy/nginx-edart-headers.conf');
const hNames = [...hd.split(/\r?\n/).filter(l => /^\s+[A-Za-z-]+:/.test(l) && !/^\s+Cache-Control:/i.test(l)).map(l => l.trim().split(':')[0].toLowerCase())];
const nNames = [...ng.matchAll(/^add_header ([A-Za-z-]+) /gm)].map(m => m[1].toLowerCase());
if (!sameSet(new Set(hNames), new Set(nNames))) bad.push('lista antetelor diferă: _headers=' + [...new Set(hNames)].sort() + ' | nginx=' + [...new Set(nNames)].sort());
if (bad.length) { console.error(bad.join('\n')); process.exit(1); }
console.log('CSP identică în index.html (meta), _headers și nginx (+ frame-ancestors); Permissions-Policy și lista de antete concordă');
JS
}

run "node tools/i18n-test.mjs" node tools/i18n-test.mjs
opt tools/i18n-check.mjs
opt tools/seo-check.mjs "$SITE"
opt tools/link-check.mjs "$SITE"
opt tools/font-check.mjs "$SITE"
run ".well-known/security.txt (RFC 9116)" check_security_txt
run "antete de securitate concordante (index.html, _headers, nginx)" check_headers_consistency

if [ "$FAILED" -gt 0 ]; then fail "$FAILED verificări au eșuat"; exit 1; fi
echo "Toate verificările disponibile au trecut."
