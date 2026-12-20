# Linkuri, resurse și verificări de fum

Verificări pentru tot ce se leagă de altceva: linkuri interne și externe, imagini, ancore, rute `#/…`, manifest, sitemap,
JSON-LD, fișierele din `media/` și paginile 404. Auditul de mai jos a fost făcut la 20.12.2026 pe site-ul construit cu
`tools/build-site.sh` (varianta de dezvoltare și varianta `--prod`, minificată și cu `?v=…`).

| Instrument | Ce face | Rețea / browser |
|---|---|---|
| `tools/link-check.mjs` | verifică **tot** site-ul construit; cod de ieșire ≠ 0 la erori; pentru CI | nu / nu |
| `tools/link-check-selftest.mjs` | testează `link-check` pe un site-fixture cu defecte cunoscute (32 de verificări) | nu / nu |
| `tools/link-check-ext.mjs` | auditul linkurilor **externe** (curl, HEAD apoi GET) | da / nu |
| `tools/smoke-test.mjs` | `edart-single.html`, paginile 404 la mai multe adâncimi, aplicația SPA | local / Playwright |

## 1. `tools/link-check.mjs`

```
tools/build-site.sh /tmp/site                  # sau: tools/build-site.sh /tmp/site --prod
node tools/link-check.mjs /tmp/site            # raport pe tipuri, primele 5 exemple + totalul
node tools/link-check.mjs /tmp/site --json     # același raport, în JSON
```

Fără dependențe (Node 20+), ~1,5 s pe ~3.200 de pagini. Opțiuni: `--examples N` (0 = doar numărătoarea), `--all` (toate aparițiile),
`--origin URL` (implicit din `CNAME`, apoi din `<link rel=canonical>`), `--strict` (și avertismentele dau cod 1), `--skip t1,t2`,
`--only t1,t2`, `--externals FIȘIER` (inventarul URL-urilor externe pentru `link-check-ext`), `--orphans [--min-kb N]` (fișiere
nereferite din `media/` și `fonts/`), `--no-data`, `--list-types`. Cod de ieșire: 0 = fără erori; 1 = erori; 2 = folosire greșită.

**Ce parcurge.** Toate fișierele HTML (inclusiv `edart-single.html`), `css/*.css`, `sitemap.xml`, `manifest.webmanifest`, `robots.txt`,
dicționarele `i18n/<limbă>.js` și `i18n/social/<limbă>.json`, plus datele aplicației (`js/data.js`, `js/articles.js`, `js/social.js`),
evaluate într-un `vm`, fără browser.

**Cum rezolvă țintele.** Față de `<base href>` și de calea paginii, cu `URL` WHATWG; ignoră `?v=…`; un director înseamnă `index.html`;
un fișier lipsă înseamnă 404 (ca pe GitHub Pages, cu majuscule/minuscule respectate). Ancora `#id` trebuie să existe în pagina țintă;
`#/…` nu este ancoră, ci rută SPA și se validează față de tabelul de rute din `js/app.js`, categoriile și articolele din date.

| Tip | Sev. | Ce prinde |
|---|---|---|
| `broken-link`, `broken-resource`, `broken-meta` | eroare | `href`, `src`, `srcset`, `poster`, `<link>`, `og:image`/`twitter:image`, canonical/alternate către ceva intern care nu există |
| `broken-jsonld`, `jsonld-invalid` | eroare | URL intern inexistent în JSON-LD; JSON invalid |
| `broken-sitemap`, `broken-manifest` | eroare | `<loc>` / `xhtml:link` lipsă sau în afara originii; pictograme, `start_url`, `scope`, dimensiunea PNG din manifest |
| `broken-css`, `broken-js`, `broken-data` | eroare | `url()`/`@import`; căi literale din `js/*.js`; resurse din date și limbi declarate dar lipsă |
| `broken-anchor`, `spa-route`, `base-fragment` | eroare | `#id` inexistent; rută `#/…` necunoscută; `href="#id"` sub `<base href>` care ajunge în altă pagină |
| `duplicate-id`, `link-no-name`, `img-no-alt` | eroare | id repetat; link fără text/nume accesibil; `<img>` fără `alt` (`alt=""` decorativ e permis) |
| `insecure-link`, `mixed-content` | eroare | `http://` în linkuri sau în subresurse |
| `external-resource` | eroare | script/stil/imagine/font/iframe/preconnect de la terți (promisiunea „fără terți”) |
| `invalid-url`, `javascript-url`, `page-404` | eroare | URL ilizibil, `localhost`, `file:`, `javascript:`; reguli pentru `404.html` (noindex, `<base>` absolut, linkuri de ieșire la orice adâncime) |
| `broken-idref`, `meta-relative`, `empty-href`, `dir-no-slash`, `thumb-missing` | avertisment | `for`/`aria-*` către id inexistent; `og:image` relativ; `href` vid; director fără `/`; miniatură derivată lipsă |
| `orphan-page`, `orphan-file` | informativ | pagină fără nicio legătură spre ea; fișier mare din `media/`/`fonts/` nereferit (cu `--orphans`) |

**În CI** (după pasul „Versionează resursele” din `.github/workflows/pages.yml`; fișierul nu a fost modificat de acest agent):

```yaml
      - name: Verifică linkurile și resursele
        run: node tools/link-check.mjs _site
```

**Test al instrumentului:** `node tools/link-check-selftest.mjs` construiește un site mic cu defecte cunoscute (3 linkuri rupte,
5 ancore lipsă, 7 încălcări ale regulilor 404 etc.) și verifică numărătorile exacte, codurile de ieșire, `--only/--skip/--strict`
și că un site curat dă cod 0. Scanerul HTML a fost comparat și cu `html.parser` din Python pe site-ul real: numărul de
`a[href]`, `img[src]`, `script[src]`, id-uri și `og:image` este identic.

## 2. Rezultat: înainte și după

Aceeași construcție (3.205 fișiere HTML, 1 CSS, 1 sitemap cu 1.500 de URL-uri, 1 manifest, 3 fișiere de date, 6.874 de fișiere):
319.408 de referințe verificate (291.914 interne, 24.698 externe, 3.239 `mailto:`/`tel:`/`data:`), 3.205 ancore, 15.842 de rute SPA `#/…`,
96.298 de id-uri, 3.106 resurse din date + 308 miniaturi derivate. Varianta `--prod`: 319.353 de referințe.

| Tip | Înainte (`9134620`) | După |
|---|---|---|
| `base-fragment` (linkul „Sari la conținut”) | **3.203** (în 3.203 de pagini) | 0 |
| `insecure-link` (`http://facebook.com/…`) | **3.236** (în 3.206 fișiere) | 0 |
| toate celelalte tipuri de eroare și avertisment | 0 | 0 |
| cod de ieșire | 1 | **0** (și pe `--prod`) |

Informativ, nemodificat: 1.703 pagini `social/p/<id>/` fără link spre ele (`orphan-page`); sunt `noindex` prin construcție și nu sunt în sitemap.

### Defecte reale reparate (modificări minime)

| Fișier | Defect | Reparație |
|---|---|---|
| `tools/prerender.mjs` | Pe toate cele 3.203 de pagini cu `<base href="/">` (inclusiv `404.html`), `href="#app"` din linkul „Sari la conținut” ducea la `/#app`, adică în aplicația SPA de la rădăcină, nu în pagina curentă (verificat în Chromium). | `href="/<calea paginii>#app"` (o linie nouă în `page()`, după `<body data-static="1">`). |
| `index.html`, `js/data.js` | Linkul Facebook din subsol și `EDART.site.facebook` erau `http://facebook.com/eugen.de.16` (3.236 de apariții în paginile generate și în `edart-single.html`). | `https://www.facebook.com/eugen.de.16`. |
| `js/app.js` | Gestionarul `error` al imaginilor marca imaginea de rezervă cu `data-fb="1"`, același atribut ca substituentul de încorporare Facebook; un clic pe o copertă generată înlocuia imaginea cu un iframe către `facebook.com/plugins/post.php?href=1` (cerere neașteptată către terți). | marcajul se numește `data-fbk` (două locuri pe aceeași linie). |
| `js/app.js` | La `#/blog/…` se încărca `js/articles.js` chiar dacă articolele erau deja în pagină; în `edart-single.html` deschis din disc dădea `ERR_FILE_NOT_FOUND` în consolă. | `loadArticles()` nu mai cere fișierul când `EDART.posts` are deja textele întregi. |

Texte vizibile noi sau modificate pe site: **0**.

## 3. Resurse locale (`media/`, `fonts/`)

* **Lipsuri: 0.** Toate resursele referite de `js/data.js`, `js/articles.js` și `js/social.js` (`media/…`, `media/ig`, `media/fb`, `media/yt`)
  și toate miniaturile derivate (`media/t/<an>/<fișier>.webp`, `media/t2/…`) există. Detecția a fost verificată și negativ (fișiere șterse
  dintr-o copie a site-ului: toate au fost găsite).
* **Fișiere nereferite (informativ, nu s-a șters nimic).** `node tools/link-check.mjs <site> --orphans --min-kb 0`: 128 de fișiere,
  10,0 MB din cele 199 MB ale lui `media/`.

| Grup | Fișiere | Dimensiune | Exemple |
|---|---|---|---|
| originale referite doar de categoriile dezactivate (`EDART_OFF`: căni, tricouri, ceasuri) | 34 | 6,9 MB | `20250214_192157-8.jpg` 1.217 KB, `20250214_171934.jpg` 622 KB, `20250214_172435.jpg` 518 KB |
| miniaturi ale acelorași | 34 | 0,5 MB | `media/t2/2025/01/CANA-eu-4-crop-caini-3.jpg.webp` |
| originale nereferite de nimic | 21 | 1,8 MB | `cani3.jpg` 233 KB, `cani2.jpg` 228 KB, `cani1.jpg` 180 KB, `2-Printuri-serie-limitata-1.jpg` 179 KB, `18-funadal.webp` 141 KB, `1120631.webp` 116 KB, `Cursuri-bun.jpg` 101 KB |
| miniaturi nereferite | 36 | 0,55 MB | `media/t/2025/02/1120631.webp.webp` |
| `fonts/` | 3 | 0,31 MB | `Hiatus-ro.ttf` 307 KB (sursa fontului; CSS-ul nu o încarcă), cele două `LICENSE-*.txt` (se păstrează) |

Fișierele din primul grup se refolosesc dacă se reactivează categoriile (vezi README); restul pot fi șterse de proprietar dacă dorește
(`media/` este copiat integral în `_site`). **Nu au fost atinse.**

## 4. Linkuri externe

```
node tools/link-check.mjs /tmp/site --externals /tmp/ext.json
node tools/link-check-ext.mjs /tmp/ext.json --out /tmp/ext-result.json     # [--concurrency 3] [--timeout 20] [--sample 3]
```

Pentru fiecare URL: `curl -sIL` (HEAD), apoi GET dacă HEAD e respins; user-agent onest (`edart-link-audit/1.0`). Stări: **ok**,
**redirecționat** (se urmărește și se notează destinația), **moartă** (404/410/domeniu inexistent: singura stare care dă cod de ieșire 1),
**eroare** (5xx), **neverificabil** (blocat de proxy-ul mediului, 401/403/429, pagină de autentificare, timeout: *nu* înseamnă moartă),
**trunchiată** (URL tăiat de Facebook cu „...”), **șablon** (prefix de distribuire/încorporare, nu o pagină). Facebook și Instagram cer
autentificare pentru postări: se verifică doar un eșantion de 3 pe rețea și se oprește la primul 429 (nu se ocolesc limitele); videoclipurile
YouTube se verifică prin oEmbed (200 = există; 401 = există, dar încorporarea e dezactivată; 404 = șters sau privat).

**Rezultat: 2.156 de URL-uri distincte pe 24 de gazde, niciun link mort.** Nu s-a propus și nu s-a aplicat nicio ștergere sau înlocuire.

| Stare | URL-uri |
|---|---|
| ok | 118 (91 de videoclipuri YouTube + 27 de pagini) |
| redirecționat | 7 |
| neverificabil | 2.018 (805 postări Instagram + 1.210 Facebook + 3 de mai jos) |
| trunchiată | 2 |
| șablon | 11 |

### Grupuri mari (din `js/social.js`, conducta socială; nu se modifică aici)

| Grup | URL-uri | Stare | Acțiune |
|---|---|---|---|
| Postări Instagram `instagram.com/p/<id>/` | 805 | neverificabil: cer autentificare (eșantion `p/CydoE0OIYHo/`: 429 / pagina de autentificare); nu se insistă | Păstrate. Verificarea fiecărei postări cere cont (nu se face); eventualele postări șterse la sursă țin de conducta socială, nu de acest audit. |
| Facebook: postări, fotografii, videoclipuri, reel | 1.212 | 1.209 neverificabile (autentificare) + eșantion: reel 200, postare `jcibucuresti` 200, `photo.php` → autentificare | Păstrate. |
| YouTube `youtube.com/watch?v=<id>` | 91 | ok: toate 91 răspund 200 la oEmbed | — (iframe-ul `youtube-nocookie.com` apare doar la clic) |

### Restul URL-urilor (câte unul pe rând)

| URL | Stare | Unde apare | Acțiune |
|---|---|---|---|
| `https://eugen_demeterca.artstation.com/` | neverificabil (HTTP 403) | doar text de postare | Păstrat. Apare doar ca text într-o postare (nu e link activ); verifică manual într-un browser. |
| `https://github.com/chiuta/EDart/security` | neverificabil din mediu (proxy 403) | js/app.js | Păstrat. 403 cu JSON generat de proxy-ul mediului (nu de GitHub): nu arată că linkul e mort; se verifică manual într-un browser. Același depozit, `…/blob/main/SECURITY.md`, răspunde 200. |
| `https://www.facebook.com/eugen.de.16` | neverificabil (redirecționat la autentificare) | linkuri din pagini, JSON-LD, date (data.js / social.js) ×6441 | Păstrat (profilul artistului; link în subsol, JSON-LD `sameAs`, date). Pagina cere autentificare clienților automați. Era `http://facebook.com/…`: trecut la `https://www.` (secțiunea 2). |
| `https://atlantykron.org/.../cursuri/prompt-imagine-animatie/` | trunchiată (URL tăiat) | doar text de postare ×4 | Nimic: URL tăiat de Facebook („...”) în textul unei postări; nu e link activ, iar `socialClean()` din `js/app.js` golește textul unor astfel de postări. |
| `https://docs.google.com/.../1fWqhkth8tS3x.../viewform` | trunchiată (URL tăiat) | doar text de postare ×82 | Nimic: URL tăiat de Facebook („...”) în textul unei postări; nu e link activ, iar `socialClean()` din `js/app.js` golește textul unor astfel de postări. |
| `https://bensound.com/` | redirecționat (200) → `www.bensound.com/` | doar text de postare | Nimic: apare doar în text de postare; opțional `https://www.bensound.com/`. |
| `https://cgboost.com/life-on-a-train-challenge-winners/` | redirecționat (200) → `www.cgboost.com/challenges/life-on-a-train-challenge` | doar text de postare | Nimic: apare doar în text de postare; destinația actuală: `https://www.cgboost.com/challenges/life-on-a-train-challenge`. |
| `https://fb.me/e/9UW3qS7Z2` | redirecționat (200) → `www.facebook.com/events/1081583970936258/` | doar text de postare | Nimic: link scurt de eveniment Facebook, funcționează (apare doar în text de postare). |
| `https://forms.gle/r1htu6PoxpmwNtbT8` | redirecționat (200) → `docs.google.com/forms/d/e/1FAIpQLSeUx6e2xF0j8YQAk6XoaiX6L_C…` | doar text de postare | Nimic: link scurt Google Forms, funcționează (doar în text de postare). |
| `https://www.facebook.com/watch/?v=1260556665002042` | redirecționat (200) → `www.facebook.com/eugen.de.16/videos/1260556665002042/` | date (data.js / social.js) ×2 | Nimic: redirecționează la `/eugen.de.16/videos/<id>/` (funcționează). URL din `js/social.js` (conductă socială, nu se modifică aici). |
| `https://www.facebook.com/watch/?v=469431325830642` | redirecționat (200) → `www.facebook.com/eugen.de.16/videos/469431325830642/` | date (data.js / social.js) ×2 | Nimic: redirecționează la `/eugen.de.16/videos/<id>/` (funcționează). URL din `js/social.js` (conductă socială, nu se modifică aici). |
| `https://www.facebook.com/watch/?v=6740248552723835` | redirecționat (200) → `www.facebook.com/eugen.de.16/videos/6740248552723835/` | date (data.js / social.js) ×2 | Nimic: redirecționează la `/eugen.de.16/videos/<id>/` (funcționează). URL din `js/social.js` (conductă socială, nu se modifică aici). |
| `https://edart.ro/wp-content/uploads/` | șablon | js/app.js | Nimic: prefix/șablon de URL din `js/app.js` (distribuire sau încorporare), nu o pagină. |
| `https://pinterest.com/pin/create/button/?url=` | șablon | js/app.js | Nimic: prefix/șablon de URL din `js/app.js` (distribuire sau încorporare), nu o pagină. |
| `https://t.me/share/url?url=` | șablon | js/app.js | Nimic: prefix/șablon de URL din `js/app.js` (distribuire sau încorporare), nu o pagină. |
| `https://twitter.com/intent/tweet?url=` | șablon | js/app.js | Nimic: prefix/șablon de URL din `js/app.js` (distribuire sau încorporare), nu o pagină. |
| `https://wa.me/?text=` | șablon | js/app.js | Nimic: prefix/șablon de URL din `js/app.js` (distribuire sau încorporare), nu o pagină. |
| `https://www.facebook.com/plugins/post.php?href=` | șablon | js/app.js | Nimic: prefix/șablon de URL din `js/app.js` (distribuire sau încorporare), nu o pagină. |
| `https://www.facebook.com/sharer/sharer.php?u=` | șablon | js/app.js | Nimic: prefix/șablon de URL din `js/app.js` (distribuire sau încorporare), nu o pagină. |
| `https://www.instagram.com/p/` | șablon | js/app.js | Nimic: prefix/șablon de URL din `js/app.js` (distribuire sau încorporare), nu o pagină. |
| `https://www.linkedin.com/sharing/share-offsite/?url=` | șablon | js/app.js | Nimic: prefix/șablon de URL din `js/app.js` (distribuire sau încorporare), nu o pagină. |
| `https://www.reddit.com/submit?url=` | șablon | js/app.js | Nimic: prefix/șablon de URL din `js/app.js` (distribuire sau încorporare), nu o pagină. |
| `https://www.youtube-nocookie.com/embed/` | șablon | js/app.js | Nimic: prefix/șablon de URL din `js/app.js` (distribuire sau încorporare), nu o pagină. |
| `https://atlantykron.org/2015/editia-2026/instructori-2/` | ok (200) | doar text de postare ×4 | — |
| `https://atlantykron.org/2015/inscrieri/` | ok (200) | doar text de postare ×4 | — |
| `https://atlantykron.org/2015/instructori/eugen-demeterca/` | ok (200) | doar text de postare ×4 | — |
| `http://creativecommons.org/licenses/by/3.0/` | ok (200) | doar text de postare | Doar text în postare (nu e link activ, nu intră în `insecure-link`). Redirecționează la https; textul postării nu se modifică. |
| `https://edart.ro/` | ok (200) | linkuri din pagini, JSON-LD, date (data.js / social.js) ×3208 | — |
| `https://edart.ro/despre-mine/` | ok (200) | js/app.js | — |
| `https://edart.ro/fotografia-prelucrata-sau-neprelucrata/` | ok (200) | linkuri din pagini, date (data.js / social.js) ×31 | — |
| `https://edart.ro/making-of-fire-punk-sau-cum-ajungi-de-la-ou-la-ilustratie/` | ok (200) | linkuri din pagini, date (data.js / social.js) ×31 | — |
| `https://edart.ro/politica-de-confidentialitate/` | ok (200) | js/app.js | — |
| `https://edart.ro/portfolio/calendare/` | ok (200) | date (data.js / social.js) | — |
| `https://edart.ro/portfolio/cursuri/` | ok (200) | date (data.js / social.js) | — |
| `https://edart.ro/portfolio/fotografie/` | ok (200) | date (data.js / social.js) | — |
| `https://edart.ro/portfolio/serie-deschisa/` | ok (200) | date (data.js / social.js) | — |
| `https://edart.ro/portfolio/tablouri-serie-limitata/` | ok (200) | date (data.js / social.js) | — |
| `https://edart.ro/vrei-sa-faci-cele-mai-bune-fotografii-e-simplu/` | ok (200) | linkuri din pagini, date (data.js / social.js) ×31 | — |
| `https://eugendemeterca.com/making-of-fire-punk-sau-cum-ajungi-de-la-ou-la-ilustratie/` | ok (200) | doar text de postare | — |
| `https://eugendemeterca.com/snagov-caiac-fest-reloaded/` | ok (200) | doar text de postare ×33 | — |
| `https://eugendemeterca.com/snagov-caiac-fest/` | ok (200) | doar text de postare ×33 | — |
| `https://ftmb.ro/participare/` | ok (200) | doar text de postare ×2 | — |
| `https://revistacultura.ro/nou/cultura-643/` | ok (200) | date (data.js / social.js) | — |
| `https://www.formula-as.ro/2024/12/24/arta-si-inteligenta-artificiala/` | ok (200) | date (data.js / social.js) | — |
| `https://www.instagram.com/artedcolours/` | ok (200) | doar text de postare | — |
| `https://www.instagram.com/artedvibe` | ok (200) | linkuri din pagini, date (data.js / social.js) ×3236 | Păstrat. 200 la prima rulare; la rulări repetate Instagram răspunde 429/autentificare (limită de cereri), nu un defect. |
| `https://www.instagram.com/artedvibe/` | ok (200) | JSON-LD ×3205 | Păstrat (aceeași observație: 429 la rulări repetate). |
| `https://www.youtube.com/@eugend5463` | ok (200) | JSON-LD, js/app.js ×3206 | — |

Alte observații: cele 4 URL-uri `orig` ale categoriilor dezactivate (`edart.ro/portfolio/cani-ceramica/`, `cani-metalice/`, `tricouri-bumbac/`,
`ceasuri-perete/`) răspund 200, deci rămân valide la reactivare. `http://creativecommons.org/licenses/by/3.0/` este singurul `http://` din date
și apare doar ca text într-o postare; aplicația nu transformă textul postărilor în linkuri.

## 5. `edart-single.html` (`tools/smoke-test.mjs`)

```
node tools/smoke-test.mjs /tmp/site single [--file dist/edart-single.html]     # necesită Playwright (Chromium)
```

Pornește un server static local care imită GitHub Pages (director → `index.html`, lipsă → `404.html` cu status 404) și deschide fișierul
în două feluri: de pe site (`/edart-single.html`) și de pe disc (`file://`, „ca descărcat”). Cererile către alte domenii sunt interceptate
(nu ies pe rețea), numărate și raportate. Verifică: titlul și pagina de start, meniul, `#/portofoliu`, o categorie, deschiderea unei lucrări,
`#/blog` și un articol, `#/cerere` (coș gol → trimitere la portofoliu), `#/legal`, o rută necunoscută (pagină „negăsită”, nu eroare),
întoarcerea la start; fără erori sau avertismente de consolă; fără cereri neașteptate către terți.

**Rezultat: 30/30.**

| Variantă | Cereri către alte domenii | Observații |
|---|---|---|
| de pe site (HTTP) | **0** | fără erori de consolă |
| de pe disc (`file://`) | 83, **toate către `edart.ro`, doar imagini** (`/wp-content/uploads/…`) | lanțul de rezervă al imaginilor (miniatură → original → `edart.ro` → copertă generată); nu apare niciun alt domeniu |

Din disc lipsesc fișierele care nu sunt încorporate în `edart-single.html` (60: `media/portret.webp`, `icon-512.png`, miniaturile): portretul și sigla din
pagina de start nu se văd, restul funcționează. Rămâne de decis (nu s-a făcut; ține de `build-single.mjs`): încorporarea lui `media/portret.webp`
(47 KB) și `icon-512.png` (135 KB) ca `data:` (aproximativ +245 KB în fișier). Pe site-ul publicat nu există această problemă, fiindcă `media/` este alături.

## 6. Pagini 404 (`smoke-test.mjs … 404`)

Testat pe 6 adâncimi: `/nu-exista`, `/nu-exista/`, `/ja/nu-exista/`, `/articol/x/y/z/`, `/lucrare/inexistent-i999/`, `/en/portofoliu/nu-exista/`.
Pe fiecare (14 verificări): status HTTP **404**; `<base href="/">` (documentul rezolvă la rădăcină); `robots` = `noindex, follow`; titlu și H1;
CSS și JS aplicate, meniul populat, sigla încărcată; niciun răspuns local ≥ 400; fără erori de consolă (în afară de 404-ul paginii cerute);
linkurile din conținut duc la rădăcină; „Înapoi acasă” → `/`, „Portofoliu” → `/portofoliu/`; „Sari la conținut” rămâne pe pagină și mută
focusul în `<main>`; lista de limbi din subsol (≥ 20 de linkuri). **Rezultat: 84/84.** `link-check` verifică în plus, static, aceleași
reguli (`page-404`): `noindex`, `<base>` absolut, 35 de linkuri de ieșire valide.

Limită cunoscută: pagina 404 este numai în română, chiar și sub `/ja/…` (ține de traduceri, nu de linkuri; nemodificat).

## 7. Aplicația SPA de la rădăcină (`smoke-test.mjs … spa`)

21 de rute (`#/`, portofoliu și categoriile, cursuri, blog și articolele, social cu cele trei rețele, despre, contact, cerere, legal, calitate),
345 de imagini forțate să se încarce (nicio imagine ruptă), 60 de linkuri interne distincte verificate cu `fetch` HEAD, rutele `#/` din pagini
nu duc la „Pagină negăsită”, niciun răspuns local ≥ 400, **0 erori de consolă, 0 cereri către alte domenii**. **Rezultat: 46/46.**

Rulare completă (`all`): **160/160** (30 + 84 + 46). Testele existente rămân verzi: `node tools/i18n-test.mjs` (OK),
`node tools/i18n-ui-test.mjs http://127.0.0.1:<port>/` (166/166, 0 erori de consolă), `node tools/i18n-layout.mjs fr,ja,yi 320,390,1280 …` (fără depășiri).
`smoke-test.mjs` folosește `tools/pw.mjs` (local, ignorat de git) sau, dacă lipsește, pachetul `playwright`.

## 8. Nemodificat și recomandări

* **CI:** adăugați pasul din secțiunea 1 în `pages.yml` (nu a fost editat). Este rapid (~2 s) și oprește publicarea la o pagină, imagine sau ancoră stricată.
* **CSP și imagini de pe `edart.ro`:** CSP-ul paginilor publicate (`img-src 'self' data:`) blochează imaginile de pe alte domenii; revenirea la `edart.ro`
  din lanțul de rezervă funcționează doar în `edart-single.html` (fără CSP). Nu are efect cât timp `media/` este complet (vezi secțiunea 3).
* **Încorporările terță parte** (Facebook, Instagram, YouTube `-nocookie`) se încarcă numai după clic pe substituent; `frame-src` din CSP le permite exact pe acestea.
* **Social:** URL-urile din `js/social.js` și textele postărilor aparțin conductei sociale și nu au fost modificate (redirecționările `facebook.com/watch/?v=…`
  și URL-urile trunchiate de Facebook din text sunt inofensive).
* **Reactivarea categoriilor** (căni, tricouri, ceasuri): `link-check` le verifică automat, pe lângă fișierele din primul grup al secțiunii 3.
