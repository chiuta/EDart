#!/usr/bin/env bash
# Construiește site-ul exact ca în .github/workflows/pages.yml, într-un director local.
# Folosire:  tools/build-site.sh [director_ieșire=_site] [--prod]
#   fără --prod: pentru dezvoltare (imaginile din media/ sunt legate simbolic, JS/CSS rămân necomprimate)
#   cu --prod:   ca în producție (copiază media/, minifică JS/CSS cu esbuild, adaugă ?v=<hash> la resurse)
# Serverul local de test:  (cd <director> && python3 -m http.server <port>)
set -euo pipefail
cd "$(dirname "$0")/.."
OUT="_site"; PROD=0
for a in "$@"; do case "$a" in --prod) PROD=1 ;; *) OUT="$a" ;; esac; done
ROOT="$PWD"
rm -rf "$OUT"; mkdir -p "$OUT/i18n/social"
node build-single.mjs >/dev/null
FILES="index.html favicon.svg favicon.ico favicon-32.png favicon-48.png og-default.jpg icon-96.png icon-192.png icon-512.png icon-maskable-512.png apple-touch-icon.png manifest.webmanifest robots.txt css js fonts .well-known"
for f in $FILES; do [ -e "$f" ] && cp -r "$f" "$OUT/"; done
if [ "$PROD" = 1 ]; then cp -r media "$OUT/"; else ln -s "$ROOT/media" "$OUT/media"; fi
cp i18n/*.js "$OUT/i18n/"
cp i18n/social/*.json "$OUT/i18n/social/"
touch "$OUT/.nojekyll"
[ -f CNAME ] && cp CNAME "$OUT/" || true
cp dist/edart-single.html "$OUT/edart-single.html"
node tools/prerender.mjs "$OUT" | tail -n 2
if [ "$PROD" = 1 ]; then
  [ -d node_modules/esbuild ] || npm install --no-save --no-audit --no-fund esbuild >/dev/null
  for f in "$OUT"/js/*.js; do npx esbuild "$f" --minify --target=es2019 --allow-overwrite --outfile="$f" --log-level=warning; done
  npx esbuild "$OUT/css/style.css" --minify --allow-overwrite --outfile="$OUT/css/style.css" --log-level=warning
  V="${GITHUB_SHA:-$(git rev-parse HEAD 2>/dev/null || echo dev00000)}"; V="${V:0:8}"
  find "$OUT" -name '*.html' -exec sed -i -E "s#(src|href)=\"(/?)(js|css)/([A-Za-z0-9.-]+\.(js|css))\"#\1=\"\2\3/\4?v=$V\"#g" {} +
fi
echo "site construit în $OUT ($( [ "$PROD" = 1 ] && echo producție || echo dezvoltare ))"
