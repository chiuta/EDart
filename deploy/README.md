# Publicare cu antete HTTP reale (în afara GitHub Pages)

Site-ul se publică acum pe **GitHub Pages**, care nu permite antete HTTP proprii. Ce lipsește și de ce contează, plus pașii concreți
pentru a muta site-ul pe un server propriu (nginx / YunoHost) sau pe o platformă cu fișier `_headers` (Netlify, Cloudflare Pages),
sunt aici. Contextul general de securitate: [`docs/security.md`](../docs/security.md).

## Ce nu poate face GitHub Pages (măsurat cu `curl -I`, 2026-12-20)

| Antet / funcție | GitHub Pages | Cu antete proprii (acest director) |
|---|---|---|
| `Strict-Transport-Security` (HSTS) | lipsește | `max-age=31536000; includeSubDomains` |
| `X-Content-Type-Options: nosniff` | lipsește | da |
| CSP ca antet, cu `frame-ancestors 'none'` | doar `<meta>` (fără `frame-ancestors`) | da, același text + `frame-ancestors 'none'` |
| `X-Frame-Options` (anti-clickjacking) | lipsește | `DENY` |
| `Permissions-Policy`, COOP, CORP | lipsesc | restrictiv (vezi `nginx-edart-headers.conf`) |
| `Cache-Control` | `max-age=600` pe tot | HTML: revalidare; resurse versionate/fonturi/media: 1 an, `immutable` |
| Compresie | gzip | gzip + brotli (opțional) |

Rămân în vigoare măsurile din pagină: CSP în `<meta>`, `Referrer-Policy` în `<meta>`, garda anti-încadrare din `js/pre.js` (cel mai bun efort).

## Conținutul directorului

- `nginx-edart.conf` — blocurile `server` (HTTP→HTTPS, HTTPS) și locațiile; include antetele din fișierul de mai jos.
- `nginx-edart-headers.conf` — toate antetele de securitate într-un singur loc (nginx nu moștenește `add_header` într-un `location` care are propriile `add_header`).
- `../_headers` — aceleași antete pentru Netlify / Cloudflare Pages.

CSP-ul apare în trei locuri (`index.html`, `_headers`, `nginx-edart-headers.conf`). `tools/check.sh` (rulat de CI) verifică ca directivele să fie identice
și ca `Permissions-Policy` să fie aceeași; dacă modifici CSP-ul, schimbă-l în toate trei.

## Varianta A — Netlify sau Cloudflare Pages (cel mai simplu)

```bash
npm ci
tools/build-site.sh _site --prod
cp _headers _site/_headers          # fișierul trebuie să fie în directorul publicat
# Netlify:           netlify deploy --dir=_site --prod
# Cloudflare Pages:  npx wrangler pages deploy _site
```

`_headers` nu se copiază automat în `_site`: pe GitHub Pages ar fi servit ca fișier text public, fără niciun efect. Reguli folosite (valabile pe ambele
platforme): `/*` cu antetele de securitate; reguli de cache pentru `fonts/` și subfolderele `media/` fără suprapunere cu `/*`, ca valorile de
`Cache-Control` să nu se combine. JS/CSS nu primesc `immutable` aici (nu se poate distinge `?v=<hash>`); pe nginx se poate.

## Varianta B — server propriu (nginx; YunoHost)

### B1. Pregătire
1. DNS: înregistrare `A`/`AAAA` pentru `edart.fediverse.ro` către server (acum este `CNAME` către GitHub Pages — notează valoarea veche pentru revenire).
2. Certificat TLS: Let's Encrypt (`certbot`) sau, pe YunoHost, `yunohost domain add edart.fediverse.ro` urmat de `yunohost domain cert install edart.fediverse.ro`.
3. Director de publicare: `sudo mkdir -p /var/www/edart-releases && sudo chown $USER /var/www/edart-releases`.

### B2. Construiește și publică (schimbare atomică, cu păstrarea ultimelor versiuni)
```bash
npm ci
tools/build-site.sh _site --prod
REL=/var/www/edart-releases/$(date +%Y%m%d-%H%M%S)
rsync -a _site/ "utilizator@server:$REL/"
ssh utilizator@server "ln -sfn $REL /var/www/edart && ls -dt /var/www/edart-releases/* | tail -n +4 | xargs -r rm -rf"
```
`root /var/www/edart;` din configurație indică legătura simbolică; revenirea la o versiune anterioară = `ln -sfn <director-vechi> /var/www/edart`.
`_site/` conține deja `.well-known/security.txt`; `.nojekyll` și `CNAME` rămân în director, dar configurația le ascunde (404).

### B3. nginx obișnuit (Debian/Ubuntu)
```bash
sudo install -d /etc/nginx/snippets
sudo install -m 644 deploy/nginx-edart-headers.conf /etc/nginx/snippets/edart-headers.conf
sudo install -m 644 deploy/nginx-edart.conf /etc/nginx/conf.d/edart.conf      # conf.d/ este inclus în contextul `http`, deci `map`-ul de la început e valid
sudo nginx -t && sudo systemctl reload nginx
```
Dacă certificatul nu e încă emis, comentează temporar blocul HTTPS, pornește doar blocul de pe portul 80, rulează `certbot`, apoi reactivează.

### B4. YunoHost
YunoHost generează singur blocurile `server` ale domeniului (TLS, redirecționare 80→443, HSTS) și include `/etc/nginx/conf.d/<domeniu>.d/*.conf` în blocul HTTPS.
De aceea nu se folosesc cele două blocuri `server` din `nginx-edart.conf`:

1. `sudo install -m 644 deploy/nginx-edart-headers.conf /etc/nginx/snippets/edart-headers.conf`, apoi **șterge din el linia `Strict-Transport-Security`**
   (YunoHost trimite deja HSTS prin `headers-more`; altfel antetul apare de două ori).
2. Pune blocul `map $arg_v $edart_cache_versioned { … }` din `nginx-edart.conf` în `/etc/nginx/conf.d/edart-map.conf` (nivel `http`).
3. Pune conținutul dintre marcajele `LOCAȚII (început)` și `LOCAȚII (sfârșit)` în `/etc/nginx/conf.d/edart.fediverse.ro.d/edart.conf`.
4. Asigură-te că niciun alt pachet nu ocupă rădăcina domeniului (altfel apare `duplicate location`; `nginx -t` o arată). Alternativă: instalezi `my_webapp`
   la rădăcina domeniului și păstrezi doar `map`-ul, antetele și locațiile `fonts/`, `media/`, `js|css|i18n` (adaptează `root`).
5. `sudo nginx -t && sudo systemctl reload nginx`. După `yunohost tools regen-conf nginx` verifică încă o dată că fișierele tale au rămas.

Notă: în `server.tpl.conf` din YunoHost (ramura `dev`), HTTPS este `listen 443 ssl http2`, certificatele sunt în `/etc/yunohost/certs/<domeniu>/`
(`crt.pem`, `key.pem`), iar `add_header` apare doar la încărcările XMPP; HSTS se setează cu `more_set_headers`.

### B5. Verificare (înainte și după mutarea DNS)
`securityheaders.com` nu a putut fi accesat din mediul în care s-a lucrat; echivalentul din linia de comandă:

```bash
H=https://edart.fediverse.ro
curl -sI $H/ | grep -iE '^(strict-transport|x-content-type|x-frame|referrer-policy|permissions-policy|cross-origin|content-security|cache-control|content-type)'
curl -sI "$H/js/app.js?v=abcd1234"  | grep -i '^cache-control'     # → public, max-age=31536000, immutable
curl -sI "$H/js/social.js"          | grep -i '^cache-control'     # → public, max-age=0, must-revalidate (încărcat fără ?v=)
curl -sI "$H/fonts/Hiatus.woff2"    | grep -i '^cache-control'     # → immutable
curl -sI "$H/media/portret.webp"    | grep -i '^cache-control'     # → max-age=86400
curl -sI -H 'Accept-Encoding: br, gzip' $H/ | grep -i '^content-encoding'   # br (dacă modulul brotli e activ) sau gzip
curl -sI $H/.well-known/security.txt | grep -iE '^(HTTP|content-type)'       # 200, text/plain; charset=utf-8
curl -s -o /dev/null -w '%{http_code}\n' $H/.nojekyll                        # 404
curl -s -o /dev/null -w '%{http_code}\n' $H/nu-exista-xyz                    # 404 (cu pagina 404.html)
curl -sI http://edart.fediverse.ro/ | grep -iE '^(HTTP|location)'            # 301 → https
```
Încadrarea: dintr-o pagină de pe alt domeniu (de ex. `python3 -m http.server` pe alt port, cu un `<iframe src="https://edart.fediverse.ro/">`)
browserul trebuie să refuze afișarea (consola: „Refused to display … in a frame because an ancestor violates … frame-ancestors 'none'”).
Verificarea automată în Chromium: `node .github/scripts/security-e2e.mjs <URL>` (pentru garda din `js/pre.js`; pe un server cu antete reale cadrul este refuzat și mai devreme).

### B6. HSTS preload (opțional, practic ireversibil)
Linia cu `preload` este comentată în `nginx-edart-headers.conf` și nu e în `_headers`. Înscrierea în lista de preîncărcare se face pe domeniul înregistrat
(`fediverse.ro`), nu pe subdomeniul `edart.fediverse.ro`, și cere ca TOT domeniul și toate subdomeniile lui să funcționeze exclusiv prin HTTPS
(`max-age` ≥ 1 an, `includeSubDomains`, `preload` pe domeniul rădăcină); scoaterea din listă durează luni. Cerințele exacte: hstspreload.org.
Până atunci rămâne doar HSTS obișnuit, fără `preload`.

### B7. Brotli (opțional)
Pe Debian/Ubuntu: `sudo apt install libnginx-mod-http-brotli-filter libnginx-mod-http-brotli-static`, apoi decomentează liniile `brotli` din `nginx-edart.conf`.
Pe YunoHost modulul nu vine implicit; gzip rămâne activ.

## Reguli de cache (și capcanele lor)

- HTML, `sitemap.xml`, `robots.txt`, `security.txt`: `max-age=0, must-revalidate` (ETag → 304).
- JS/CSS/`i18n/*.js` **cu** `?v=<hash>` (adăugat de build în HTML): 1 an, `immutable`. **Fără** `?v=`: revalidare. Motivul: `js/social.js`, `js/articles.js`, `js/soctr.js`
  și `i18n/social/*.json` se încarcă de `js/app.js` fără versiune; marcate imuabile, ar rămâne vechi un an la vizitatori.
- `fonts/` și `media/` (în afară de `media/portret.webp`): 1 an, `immutable`, deci un fișier înlocuit sub **același nume** nu mai ajunge la vizitatorii vechi.
  Regula: schimbi conținutul → schimbi numele (de ex. `Hiatus.woff2` → `Hiatus-2.woff2` și actualizezi CSS-ul). Pentru fișiere cu nume fix există reguli separate (portretul: 1 zi).
- Pictograme, `favicon`, `og-default.jpg`, `manifest.webmanifest`: 1 zi.
