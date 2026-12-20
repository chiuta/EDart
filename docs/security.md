# Securitate — ce există, cum se verifică, ce nu se poate pe GitHub Pages

Document de întreținere pentru https://edart.fediverse.ro (repo `chiuta/EDart`). Cum se raportează o vulnerabilitate: `SECURITY.md` și `/.well-known/security.txt`.
Starea măsurată: 2026-12-20. Publicarea cu antete reale: `deploy/README.md`.

## 1. Pe scurt

- Site static (SPA + 50 de pagini × 30 de limbi pre-randate), fără server propriu, conturi, cookie-uri sau formulare către terți; fără scripturi, fonturi sau imagini de la terți.
  Singurele cereri externe sunt cele trei embed-uri (YouTube, Instagram, Facebook), încărcate doar la cererea vizitatorului.
- Pe GitHub Pages **nu se pot seta antete HTTP**, deci protecțiile care depind de ele (HSTS, `frame-ancestors`, `nosniff`, Permissions-Policy, COOP) lipsesc. Au fost făcute
  toate măsurile posibile **în pagină** și pregătite antetele pentru o gazdă care le permite (`_headers`, `deploy/nginx-edart*.conf`) — migrarea e secțiunea 4.
- Verificările de securitate sunt automatizate: `tools/check.sh` (rapid, fără browser) și `.github/scripts/security-e2e.mjs` (în Chromium: 78 de verificări, 42 de pagini fără nicio încălcare CSP).

## 2. Măsuri în vigoare

### 2.1 Content-Security-Policy (în `<meta>` din `index.html`)

```
default-src 'self'; script-src 'self'; style-src 'self' 'unsafe-inline'; style-src-elem 'self'; style-src-attr 'unsafe-inline';
img-src 'self' data:; media-src 'self' data:; frame-src https://www.instagram.com https://www.facebook.com https://www.youtube-nocookie.com;
connect-src 'self'; object-src 'none'; base-uri 'self'; form-action 'self'
```

- Nicio execuție inline de script (`script-src 'self'`), nicio conexiune în afara originii proprii, fără `<object>`/`<embed>`, `<base>` fixat, formulare doar către propriul domeniu.
- **Nou: `style-src-elem 'self'` + `style-src-attr 'unsafe-inline'`.** Nicăieri în surse sau în JS nu se creează elemente `<style>` (verificat), dar atributele `style="…"` sunt folosite intens
  (inclusiv în HTML-ul embed-urilor). Elementele `<style>` și `<link rel=stylesheet>` sunt acum permise doar de pe același domeniu; atributele rămân permise.
  `style-src 'self' 'unsafe-inline'` e păstrat ca rezervă pentru browserele fără CSP nivel 3 (ele ignoră directivele `-elem`/`-attr`).
  Verificat în Chromium: 0 încălcări pe 42 de pagini (SPA ro/en/ja/yi + statice ro/en/fr/ja/yi/zh, 404, interacțiuni: aspect, căutare, limbă, lightbox) și un test de eficiență
  (un `<style>` inline creat din JS este blocat, un `<script>` inline este blocat, `style="…"` funcționează).
- Limită: într-un `<meta>` nu funcționează `frame-ancestors`, `sandbox` și `report-uri`. Același CSP + `frame-ancestors 'none'` e pus ca antet în `_headers` și în
  `deploy/nginx-edart-headers.conf`. **CSP-ul există în trei locuri** (`index.html`, `_headers`, `nginx-edart-headers.conf`); `tools/check.sh` verifică egalitatea directivelor
  și a `Permissions-Policy` — la o modificare, schimbă-le pe toate trei. Paginile pre-randate și `404.html` derivă din `index.html`; `dist/edart-single.html` nu are CSP (vezi secțiunea 6).
- `Referrer-Policy: strict-origin-when-cross-origin` este setată prin `<meta>`.

### 2.2 Embed-uri (iframe-uri, `js/app.js`)

Cele trei embed-uri (YouTube prin `youtube-nocookie.com`, Instagram, Facebook) au `loading="lazy"`, `referrerpolicy="strict-origin-when-cross-origin"` și `sandbox`:

| Token | Motiv |
|---|---|
| `allow-scripts allow-same-origin` | necesare ca embed-urile să funcționeze; sunt periculoase doar pentru conținut de aceeași origine, iar cele trei gazde sunt cross-origin |
| `allow-popups allow-popups-to-escape-sandbox` | linkurile din embed care se deschid în fereastră nouă (spre youtube.com, instagram.com etc.) funcționează, iar pagina deschisă nu moștenește restricțiile sandbox-ului |
| `allow-presentation` (doar YouTube) | player-ul folosește Presentation API (Cast); fără el apare o eroare în consolă. Ecranul complet **nu** depinde de sandbox, ci de `allowfullscreen`/`allow`, păstrate neschimbate |

Absente în mod intenționat: `allow-top-navigation*` (embed-ul nu poate redirecționa pagina), `allow-forms`, `allow-modals`, `allow-downloads`, `allow-pointer-lock`, `allow-orientation-lock`.
Testat cu gazdele terțe simulate (nu cu serverele reale): atributele de mai sus și 0 încălcări CSP (`frame-src` permite gazdele).

### 2.3 Garda anti-clickjacking (`js/pre.js`)

Cel mai bun efort în absența antetelor (`frame-ancestors 'none'` / `X-Frame-Options: DENY` sunt soluția reală, secțiunea 4).
Garda se activează doar când **pagina e servită de pe gazda canonică** (din `<link rel=canonical>`, fără `www.`) **și** e încadrată de o origine diferită. Atunci:

1. `<html>` primește `visibility:hidden !important` (conținutul nu mai poate fi „pescuit” cu clicuri),
2. încearcă `top.location.replace(location.href)` — reușește dacă cadrul are `allow-top-navigation`; altfel Chromium blochează navigarea fără gest,
3. la primul gest (`pointerdown`, `keydown`, `touchstart`) reîncearcă navigarea — gestul o permite,
4. scrie un avertisment în consolă.

Nu afectează: pagina deschisă direct, o copie `edart-single.html` salvată local (`file:`), previzualizările (localhost, claude.ai — gazda nu e cea canonică) și un părinte de aceeași origine.
Abatere față de ideea inițială `documentElement.hidden = true` (`display:none`): într-un document cu `display:none` nu ajung evenimente de pointer, deci gestul de la pasul 3 nu ar putea declanșa niciodată.
Scenarii verificate în Chromium (A–G în `security-e2e.mjs`): sus-nivel vizibil; părinte de aceeași origine vizibil; încadrat de alt site → ascuns + avertisment; `sandbox="allow-scripts allow-forms"` → ascuns;
gazdă necanonică încadrată → vizibil; `allow-top-navigation` → fereastra de sus ajunge pe site-ul real; primul clic în cadrul ascuns → idem.
**Limite:** un `sandbox` fără `allow-scripts` oprește orice script, deci și garda; browserele pot schimba regulile pentru navigarea ferestrei de sus. Nu o considera o protecție completă.

### 2.4 Lanțul de aprovizionare și CI

| Măsură | Detalii |
|---|---|
| Acțiuni GitHub fixate la SHA complet | `actions/checkout` `11d5960a…` (v4.4.0), `actions/setup-node` `49933ea5…` (v4.4.0), `actions/upload-pages-artifact` `56afc609…` (v3.0.1), `actions/deploy-pages` `d6db9016…` (v4.0.5); versiunea e în comentariu |
| Dependențe de dezvoltare | `package.json` privat, versiuni exacte (esbuild, playwright, axe-core, acorn, acorn-walk), `package-lock.json` cu sume de control, instalare cu `npm ci`; nicio dependență de execuție (site-ul nu încarcă nimic din `node_modules`) |
| Dependabot | `.github/dependabot.yml`: acțiuni + npm, săptămânal (luni); actualizează și SHA-ul, și comentariul |
| Permisiuni minime | implicit `contents: read`; doar jobul `deploy` primește `pages: write` și `id-token: write`; `persist-credentials: false` la checkout |
| Poartă de publicare | `pages.yml`: jobul `checks` (teste de traducere + build de producție + verificarea artefactului) → `deploy` (`needs: checks`); se publică exact artefactul testat |
| Node | `node-version: '>=24'` + `check-latest: true` (cel mai nou Node **stabil**, niciodată sub 24); alias-ul `latest` a rezolvat în rularea din 2026-12-20 la `v27.0.0-alpha.0.4.0` |
| `ci.yml` (push + pull request) | `checks` (rapid, fără browser: build, `tools/check.sh`) și `e2e` (Playwright: `i18n-ui-test`, `security-e2e`, axe) cu `continue-on-error: true` — informativ, nu blochează |

Construirea nu s-a schimbat: pe același commit de bază, ieșirea noului flux (`npm ci` + `tools/build-site.sh _site --prod`) e identică cu a vechiului (`npm install --no-save esbuild` + aceiași pași) —
`diff -r` gol, 6874 de fișiere, 284 949 316 octeți, aceeași `GITHUB_SHA`.

### 2.5 `/.well-known/security.txt` (RFC 9116)

Prezent, servit ca `text/plain`: `Contact: mailto:alexio@trom.tf`, `Expires: 2027-12-18T00:00:00.000Z`, `Canonical`, `Preferred-Languages`. `tools/check.sh` cere `Contact`, un singur `Expires` valid, neexpirat,
și avertizează sub 30 de zile (CI eșuează dacă a expirat). **Reînnoiește `Expires` înainte de 2027-12-18** (RFC recomandă mai puțin de un an în viitor).
`Policy:` nu a fost adăugat: `SECURITY.md` este încă șablonul GitHub necompletat (cu un tabel de versiuni fictiv); după ce îl completezi, adaugă `Policy: https://github.com/chiuta/EDart/blob/main/SECURITY.md`.

## 3. Ce nu poate GitHub Pages — antetele reale (măsurate cu `curl -I https://edart.fediverse.ro/`, 2026-12-20)

Primite: `server: GitHub.com`, `content-type: text/html; charset=utf-8`, `access-control-allow-origin: *`, `cache-control: max-age=600` (pe toate fișierele), doar gzip (fără brotli).
**Lipsesc:** `Strict-Transport-Security`, `X-Content-Type-Options`, `X-Frame-Options`/`frame-ancestors`, `Permissions-Policy`, `Cross-Origin-Opener-Policy`, CSP ca antet.
Consecințe: prima vizită pe `http://` poate fi interceptată (fără HSTS), browserele pot ghici tipul MIME al fișierelor (fără `nosniff`), pagina poate fi încadrată de oricine (garda din secțiunea 2.3 reduce riscul),
orice schimbare apare cu până la 10 minute întârziere, iar JS/CSS versionate cu `?v=` nu pot fi puse în cache pe termen lung. Instrumentele online (securityheaders.com) nu au putut fi accesate din mediul de lucru; verifică cu `curl`.

## 4. Migrare spre antete reale

Fișiere pregătite (nu intră în `_site`; `tools/build-site.sh` copiază o listă fixă de fișiere): `_headers` (Netlify / Cloudflare Pages), `deploy/nginx-edart.conf` + `deploy/nginx-edart-headers.conf` (nginx, inclusiv YunoHost),
`deploy/README.md` (pași completi, inclusiv instalare atomică și teste). Pe scurt:

1. Alege **A** (Netlify / Cloudflare Pages: `tools/build-site.sh _site --prod && cp _headers _site/_headers`, apoi publici `_site`) sau **B** (nginx pe serverul tău).
2. Publică pe un domeniu de test și rulează comenzile din secțiunea 5 **înainte** de a muta DNS.
3. Mută DNS-ul (CNAME/A) către noua gazdă. După mutare, scoate domeniul personalizat din setările Pages ale repo-ului și păstrează domeniul verificat în contul GitHub cât timp înregistrarea DNS mai poate indica GitHub
   (altfel un alt cont ar putea revendica subdomeniul).
4. Abia după câteva săptămâni de HTTPS stabil, gândește-te la HSTS preload. Linia e comentată intenționat: `edart.fediverse.ro` e subdomeniu al lui `fediverse.ro`, iar înscrierea în lista preload cere
   `includeSubDomains; preload` pe domeniul înregistrabil, adică pe **toate** serviciile `*.fediverse.ro` — practic ireversibil. Nu o face fără acordul celui care administrează domeniul de bază.
5. `nginx-edart.conf` a fost verificat static cu gixy-ng (0 probleme), **dar nu a fost rulat pe un nginx real** în mediul în care a fost scris: rulează `nginx -t` și testele din `deploy/README.md` înainte de producție.
6. Cache: HTML se revalidează; fișierele cu `?v=<hash>`, fonturile și media cu nume unice sunt `immutable` 1 an. `js/social.js`, `js/articles.js`, `js/soctr.js` și `i18n/social/*.json` se încarcă **fără** `?v=` — nu le face `immutable`.
   Pe Netlify/Cloudflare, `_headers` nu poate distinge `?v=`, deci JS/CSS rămân pe valoarea implicită (revalidare); pe nginx distincția se face cu `map`.

## 5. Verificare

```bash
# antete (după migrare trebuie să apară toate; pe GitHub Pages lipsesc cele de securitate)
curl -sI https://edart.fediverse.ro/ | grep -iE '^(strict-transport|x-content-type|content-security|x-frame|referrer-policy|permissions-policy|cross-origin|cache-control|content-encoding)'
curl -sI http://edart.fediverse.ro/ | head -5                                   # 301 spre https
curl -sI -H 'Accept-Encoding: br' https://edart.fediverse.ro/ | grep -i content-encoding
curl -sI 'https://edart.fediverse.ro/js/app.js?v=abcdef12' | grep -i cache-control   # imuabil (nginx)
curl -s https://edart.fediverse.ro/.well-known/security.txt

# local
npm ci
npm run check                      # build de producție + tools/check.sh (i18n-test, security.txt, coerența antetelor, + i18n-check/seo-check/link-check dacă există)

# în browser (Chromium prin Playwright)
npx playwright install chromium
echo "export { chromium } from 'playwright';" > tools/pw.mjs        # fișier ignorat de git, specific mediului
tools/build-site.sh _site --prod
python3 -m http.server 8080 --bind 127.0.0.1 -d _site & SERVER_PID=$!
node .github/scripts/security-e2e.mjs http://127.0.0.1:8080/        # SECTIONS=csp,embed,guard  ONLY='<regex pe etichetă>'
node .github/scripts/axe-ci.mjs http://127.0.0.1:8080/              # cod de ieșire 1 = există constatări serious/critical
kill "$SERVER_PID"
```

Încadrarea (clickjacking): dintr-o pagină de pe alt domeniu, `<iframe src="https://edart.fediverse.ro/">`; cu antetele reale, consola afișează refuzul (`X-Frame-Options` / `frame-ancestors`).

## 6. Întreținere și limite cunoscute

**De făcut periodic**
- `Expires` din `security.txt` (2027-12-18).
- Pull request-urile Dependabot: citește-le și rulează `npm run check` (CI o face oricum).
- CSP: o singură schimbare în trei locuri (secțiunea 2.1). Folder nou în `media/`: adaugă regula în `_headers` (și în `nginx-edart.conf`, dacă nu e acoperit).
- **Actualizarea acțiunilor** fără Dependabot: `git ls-remote https://github.com/actions/checkout.git 'refs/tags/v4.4.0' 'refs/tags/v4.4.0^{}'` — dacă există linia cu `^{}` (tag adnotat), SHA-ul de acolo
  e commit-ul; altfel cel din prima linie. Pune SHA-ul în `uses:` și tag-ul în comentariu.
  `actions/upload-pages-artifact` rămâne pe v3: de la v4 acțiunea exclude fișierele ascunse și `.well-known/security.txt` n-ar mai fi publicat (soluția documentată: arhivă `tar` proprie + `actions/upload-artifact`
  cu numele `github-pages`). Dependabot are majorul ignorat pentru această acțiune; schimbă-l conștient și verifică după publicare că `/.well-known/security.txt` răspunde 200.

**Limite și lucruri nefăcute**
- Antetele reale (HSTS, `frame-ancestors`, `nosniff`, Permissions-Policy, COOP/CORP) nu sunt active pe GitHub Pages; configurările sunt pregătite, nu aplicate. `nginx-edart.conf` nu a fost executat pe un nginx real.
- `dist/edart-single.html` nu are CSP (are scripturi inline; `build-single.mjs` elimină `<meta>`-ul). O CSP cu hash-uri ar putea fi generată în `build-single.mjs`.
- Atributele `style="…"` rămân permise (`style-src-attr 'unsafe-inline'`); eliminarea lor cere refacerea interfeței cu clase CSS.
- Embed-urile reale YouTube/Instagram/Facebook nu au fost încărcate în teste (gazdele sunt simulate): după publicare, deschide o pagină cu fiecare embed și verifică consola.
- Scenariul G al gărzii (gest în cadrul ascuns → navigare) depinde de comportamentul Chromium; garda nu înlocuiește antetele.
- `SECURITY.md` este șablon necompletat (nu a fost modificat). Fișierele cu lazy-load fără `?v=` (secțiunea 4, punctul 6) pot fi amestecate cu versiuni mai vechi până la 10 minute după o publicare.
- `.github/scripts/axe-ci.mjs`: pe 13 pagini, 13 constatări „serious” identice — `label-content-name-mismatch` pe `#btnLang` (butonul de limbă: `aria-label="Limba"` nu conține textul vizibil „RO”). Nu e în zona de securitate și n-a fost modificat;
  până la remediere pasul axe din CI apare ca eșuat (informativ).
