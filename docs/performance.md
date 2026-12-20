# Performanță

Ce s-a făcut pentru viteza de încărcare, cum se măsoară și ce a rămas de făcut.
Cifrele sunt „de laborator” (Chromium + Playwright, server local, mașină partajată): bune pentru comparații înainte/după, nu valori garantate pe telefoane reale.
La FCP/LCP, diferențele sub ≈ 10 % sunt zgomot de măsurare.

## Rezumat

„Înainte” = comitul `9134620` (baza ramurii), „după” = ramura `rev/perf`. Transfer = KB primiți pe rețea (cu gzip, ca pe GitHub Pages),
măsurați până la 2,5 s (desktop) sau 4,5 s (mobil) după evenimentul `load`, deci include și preluarea inactivă a lui `js/articles.js`.

**Desktop** (1366×800, fără limitări, o rulare):

| Pagină | Cereri | Transfer (KB) | din care imagini (KB) | CLS |
|---|---|---|---|---|
| `/` (aplicația, ro) | 31 → 31 | 1151 → 1005 | 920 → 812 | 0 → 0 |
| `/#/social` | 29 → 29 | 954 → 915 | 399 → 399 | 0 → 0 |
| `/#/portofoliu/limitata` | 20 → 20 | 588 → 549 | 356 → 356 | 0 → 0 |
| `/ja/` | 21 → 21 | 1550 → 552 | 1181 → 196 | 0,039 → 0,039 (font, vezi mai jos) |
| `/ja/portofoliu/` | 30 → 29 | 2883 → 690 | 2513 → 333 | 0,001 → 0,001 (font) |
| `/de/lucrare/melting-ballerina-i1/` | 13 → 12 | 463 → 403 | 185 → 139 | 0 → 0 |

**Mobil** (390×844, DPR 2, procesor 4× mai lent, 1,6 Mbps / 150 ms; mediana din 3 rulări):

| Pagină | Transfer (KB) | FCP (ms) | LCP (ms) | CLS |
|---|---|---|---|---|
| `/` | 490 → 344 | 1004 → 916 | 1452 → 1356 | 0,002 → 0,002 |
| `/ja/portofoliu/` | 890 → 487 | 1004 → 1048 | 4128 → **1144** | 0 → 0 |
| `/de/lucrare/melting-ballerina-i1/` | 463 → 403 | 980 → 1004 | 2512 → 2284 | 0 → 0 |

Ce se vede:

- Paginile statice din limbile ≠ ro câștigă cel mai mult (`/ja/portofoliu/`: −76 % transfer, LCP mobil 4,1 s → 1,1 s): înainte afișau originalele (până la ≈ 1,2 MB bucata), acum miniaturile WebP.
- Aplicația (`/`): −146 KB = sigla 132 → 25 KB și fontul 129 → 90 KB. Celelalte rute ale aplicației câștigă doar fontul (−39 KB).
- Pe paginile statice ≠ start dispare preîncărcarea inutilă a portretului (−47 KB).
- FCP rămâne în zgomot; câștigul e în octeți și în LCP. Pagina `/de/lucrare/…` rămâne limitată de lățimea de bandă (≈ 400 KB la 1,6 Mbps ≈ 2 s).
- `js/social.js`, `js/soctr.js` și `i18n/social/*.json` nu se descarcă pe nicio altă pagină decât `#/social` (verificat pe lista cererilor, vezi mai jos).

### Layout shift (CLS)

Imaginile din paginile statice nu mai pot produce salt (toate au `width`/`height`; cardurile aveau deja `aspect-ratio: 4/3` în CSS).
CLS 0,039 pe `/ja/` și 0,001 pe `/ja/portofoliu/` **nu vin de la imagini**: au aceeași valoare și înainte de modificări. Sursa (măsurată cu `layout-shift.sources`, 3 din 3 rulări) este
schimbarea fontului (`font-display: swap`): când Hiatus se încarcă, imediat după prima randare, blocul `.ath-tx` din hero își schimbă înălțimea (507 → 424 px, deci se mută cu 41 px)
și textul mărcii din antet se mută cu 5 px; pe `/ja/portofoliu/` doar titlul h1 se mută cu 13 px. Apariția depinde de cât de repede vine fontul față de prima randare (pe o mașină încărcată, aceeași pagină a dat și 0).
0,039 e sub pragul „bun” (0,1). Preîncărcarea fontului ar atenua saltul, dar a încetinit mobilul (vezi „Fontul Hiatus”), deci nu s-a păstrat.
O variantă viitoare: un font de rezervă cu metrici potrivite (`size-adjust`, `ascent-override`) — depinde de fonturile sistemului, deci nu e robustă.

## Cum se măsoară

```bash
# 1. construiește site-ul ca în CI (fără --prod: JS/CSS necomprimate, media/ legat simbolic; cu --prod: minificat + ?v=, cere npm/esbuild)
tools/build-site.sh /tmp/site
# 2. server local cu gzip (python3 -m http.server NU comprimă și ar umfla cifrele; BR=1 pentru brotli)
node tools/serve-gzip.mjs /tmp/site 8812 &
# 3. măsurători: cereri, transfer, FCP, LCP, CLS — mediana din N rulări (N=5 pentru mai multă stabilitate; DETAIL=1 arată cele mai mari cereri)
node tools/perf-measure.mjs http://127.0.0.1:8812 mobil / /ja/portofoliu/=ja /de/lucrare/melting-ballerina-i1/=de
N=1 node tools/perf-measure.mjs http://127.0.0.1:8812 desktop / '/#/social' '/#/portofoliu/limitata' /ja/=ja /ja/portofoliu/=ja
```

- `cale=limba` pune limba în `localStorage` înainte de încărcare (altfel aplicația pornește în română; paginile statice au limba în adresă).
- `tools/pw.mjs` (ignorat de git) trebuie să exporte `chromium` din Playwright, ca pentru celelalte teste din `tools/`.
- „Înainte/după”: `git archive <comit> | tar -x -C /tmp/baza && /tmp/baza/tools/build-site.sh /tmp/baza-site`, apoi același server și aceleași comenzi pe ambele directoare (pe rând, cu aceeași încărcare a mașinii).
- Site-ul publicat se poate măsura la fel: `node tools/perf-measure.mjs https://edart.fediverse.ro mobil /`. DevTools → Lighthouse (Mobile) sau PageSpeed Insights dau o a doua opinie.
- Cererile unei pagini: `DETAIL=1`, sau DevTools → Network (filtru „Img”, „Font”, „JS”).

## Ce s-a schimbat

### 1. Imagini în paginile statice (`tools/prerender.mjs`)

- Cardurile (liste de lucrări și articole, categoriile și articolele de pe pagina de start a limbilor ≠ ro) folosesc miniaturile WebP existente, ca aplicația (`img()` din `js/app.js`):
  `src` = `media/t/…webp` (640 px), `srcset` cu `media/t2/…webp` (420 px) și `sizes` potrivit coloanelor reale ale `.grid` (`minmax(250px,1fr)`), `width`/`height` reale, `decoding="async"`.
- Prima imagine vizibilă a paginii: `loading="eager" fetchpriority="high"` (LCP); restul `loading="lazy"`.
- Imaginea principală din paginile de lucrare, articol și postare socială rămâne originalul (se vede mare), dar cu `width`/`height` și cu un `style` care păstrează afișarea de dinainte
  (lățime = min(dimensiunea reală, lățimea paginii, 75vh × raport)); spațiul e rezervat din start.
- Dimensiunile se citesc din antetul fișierelor (WebP, PNG, JPEG; funcția `imgSize()`), fără dependențe. Dacă o miniatură lipsește, se folosește originalul, cu dimensiunile lui.
  Pentru miniaturile `media/t/` și `media/t2/` nu există un generator în depozit: o imagine nouă fără miniatură rămâne original în carduri (corect, dar greu) — adăugați miniaturile.
- `<head>`, meta, JSON-LD și `og:image` sunt neschimbate (originalele rămân pentru partajare).
- Verificat pe cele ≈ 3.200 de pagini generate: nicio etichetă `<img>` fără `width`/`height`; dimensiunile declarate și lățimile din `srcset` coincid cu cele reale (1.758 de imagini distincte, 0 diferențe, comparate cu Pillow);
  pe paginile comparate (`/ja/`, `/ja/portofoliu/`, o categorie, `/ja/articole/`, o lucrare) HTML-ul diferă de cel de dinainte doar în etichetele `<img>`.
  Cost: câțiva KB de HTML pe pagină, de ex. `/ja/` 20,9 → 22,5 KB brut (gzip 6,2 → 6,4 KB), `/ja/portofoliu/` 26,6 → 33,4 KB brut (gzip 6,7 → 7,2 KB).
- Observație: `firstEager()` din `bindPage()` (`js/app.js`) marchează „eager” prima imagine rămasă `lazy` din `main .grid`; pe paginile statice, unde prima e deja eager, o ridică deci și pe a doua
  (o miniatură de câteva zeci de KB; inofensiv). Dacă vreți exact una, funcția ar trebui să sară peste paginile cu `data-static` sau peste cele cu o imagine `fetchpriority=high`.

### 2. Sigla din pagina de start

`icon-512.png` (132 KB) se afișa la 150 px în hero. Acum: `media/logo-320.webp` (320×320 cu transparență, 25,3 KB; acoperă densitate 2×).
Schimbat doar sursa imaginii: o linie în `js/app.js` (`.hero-logo`) și `tools/prerender.mjs` (pagina de start a limbilor ≠ ro). `icon-*.png`, `apple-touch-icon.png`, favicon, manifest și `logo` din JSON-LD rămân neschimbate.
Refacere (rezultatul e identic bit cu bit):

```bash
python3 -c "from PIL import Image; Image.open('icon-512.png').convert('RGBA').resize((320, 320), Image.LANCZOS).save('media/logo-320.webp', 'WEBP', quality=90, alpha_quality=100, method=6)"
```

### 3. Fontul Hiatus (`fonts/`, `tools/hiatus_subset.py`)

| Fișier | Înainte | Acum | Cine îl cere |
|---|---|---|---|
| `fonts/Hiatus.woff2` | 132.216 B | **117.528 B** (−11 %) | toate limbile (titluri); în ro/en doar ca rezervă |
| `fonts/Hiatus-core.woff2` | — | **91.940 B** (−30 % față de înainte) | ro și en: familia `"Hiatus Core"` cu `unicode-range` în `css/style.css`; un caracter din afara miezului cade automat pe `Hiatus.woff2`, deci nu apare niciodată o literă de rezervă în loc de una din Hiatus |

**Ținta ≤ 60 KB nu a fost atinsă și nu poate fi atinsă fără pierderi.** Fontul e pensulat, ≈ 1.000 de puncte pe literă (≈ 1,5 KB comprimat per literă):
cele 52 de litere ASCII (A–Z, a–z), singure, fac 81,8 KB în woff2; cu cifre și spațiu, 92 KB. Variante măsurate (același fișier de plecare):

- subset complet (litere cu diacriticele tuturor limbilor latine, cifre, punctuație), fără hinting și fără tabela VDMX, cu kern/GPOS păstrate: 117,5 KB — **ales** (contururile sunt neschimbate: coordonate, flaguri și avansuri identice);
- miez ro/en (doar caracterele din titlurile h1/h2 din aplicație și din paginile statice): 91,9 KB — **ales**; chiar și doar caracterele exacte din titlurile în română: 73 KB;
- fontul împărțit în două fișiere complementare (de bază + accente): ≈ 175 KB când se cer amândouă — mai rău, fiindcă literele accentuate repetă conturul literei de bază și brotli deduplică doar în același fișier;
- precizie redusă (unități pe em 1000 → 500): 103 KB (−12 %), plus eliminarea punctelor implicite: 99 KB (−15 %) — schimbă ușor desenul pensulei, **respins** fără acordul artistului; contururi CFF în loc de TrueType: fără câștig.

Singurele căi spre ≤ 60 KB schimbă ceea ce se vede: un font de titlu mai ușor (design aprobat de artist), cuantizare agresivă, sau un subset generat pe fiecare pagină din literele titlului ei (fișiere mici, dar fără cache comun și cu multă complexitate).

Verificare: 70 de titluri reale (14 în fiecare din ro, fr, pl, tr, hu) randate în Chromium cu fontul vechi și cu cel nou, la DPR 1 și 2: **0 pixeli diferiți**. Din fontul întreg lipsesc doar simbolurile
`` # $ * < = > @ [ \ ] ^ _ ` { | } ~ ¢ £ ¥ × ÷ ``, care nu apar în titluri. `tools/hiatus-chars.mjs` colectează caracterele din titlurile aplicației (ro, en): toate sunt în miez.

`font-display: swap` era deja pe `@font-face "Hiatus"` și e și pe „Hiatus Core”. **Preîncărcarea fontului** (`<link rel=preload as=font>`) a fost încercată și **respinsă**: pe profilul mobil fontul concurează cu CSS/JS pentru bandă
(mediana din 3, fără preîncărcare → cu preîncărcare: aplicația ro FCP 800 → 1072 ms, LCP 1244 → 1644 ms; pagină statică ro LCP 924 → 1172 ms; pagină statică de LCP 2136 → 2380 ms; CLS neschimbat pe aceste pagini).

Refacere (de la rădăcina depozitului; `pip install fonttools brotli`):

```bash
python3 tools/hiatus_extend.py fonts/Hiatus-ro.ttf /tmp/Hiatus-latin.ttf
python3 tools/hiatus_subset.py /tmp/Hiatus-latin.ttf fonts        # scrie Hiatus.woff2 și Hiatus-core.woff2 și tipărește @font-face-ul miezului
BASE=http://127.0.0.1:8812 node tools/hiatus-chars.mjs ro,en       # trebuie să nu arate caractere în afara miezului
```

Dacă titlurile ro/en capătă litere noi, adăugați-le în `CORE` din `tools/hiatus_subset.py`, rulați din nou comenzile și copiați în `css/style.css` `unicode-range`-ul tipărit.
`Hiatus.woff2` și-a păstrat numele (conținut nou): dacă hostingul ajunge să-l țină în cache mult timp, redenumiți-l sau adăugați `?v=` în CSS.

### 4. Originale JPEG umflate de metadate (`media/2025/01`)

Câteva fotografii exportate din Lightroom aveau 0,2–1,1 MB de „Extended XMP” (setări de dezvoltare) lipite de imaginea propriu-zisă (80–150 KB); paginile de lucrare și galeriile le serveau ca original.
`tools/strip_jpeg_meta.py` elimină doar pachetele XMP, fără recodificare (pixelii rămân identici, verificat pentru fiecare fișier; EXIF, profilul ICC și JFIF se păstrează):

```bash
python3 tools/strip_jpeg_meta.py --dry-run media/2025      # ce ar elimina
python3 tools/strip_jpeg_meta.py --min-kb 8 media/2025     # aplică (idempotent; rulați-l și după orice export nou din Lightroom)
```

17 fișiere, −2.378 KB în total, aceleași nume: `20250214_192157-8.jpg` 1.246.436 → 150.681 B (ținta era ≤ 250 KB), `20250214_171934.jpg` 636.497 → 109.473, `20250214_172435.jpg` 530.438 → 100.742,
`20250214_173001.jpg` 276.968 → 80.565; `20250214_173727.jpg`, `20250214_174229.jpg`, `20250224_152153-2.jpg`, `CANA-eu-4-crop-{caini,caini-3,flori,flori-2,flori-4,pisici-2,pisici-3}.jpg`, `cani1/2/3.jpg`: între −10 și −25 KB fiecare.

Lăsate neschimbate, cu motiv: `media/2025/02/*.webp` (fără metadate; recodificarea cu pierderi le-ar strica), `formula-as-interviu.jpg` (653 KB, scan de revistă 1066×1600 cu text — recodificarea ar strica lizibilitatea, nu are metadate de scos),
`media/fb|ig|yt` (toate ≤ 301 KB, 0,2–0,4 B/px, proporționale cu dimensiunea). Au rămas 92 de fișiere > 200 KB (21,3 MB), niciunul disproporționat.

### 5. Portretul preîncărcat doar pe pagina de start (`js/pre.js`)

`pre.js` preîncărca `media/portret.webp` (47 KB, `fetchpriority=high`) pe **toate** paginile statice, deși portretul apare doar pe pagina de start. Acum se preîncarcă doar acolo
(aplicația fără rută și `/<limbă>/`). Efect: −47 KB pe fiecare pagină statică ≠ start (de ex. `/de/lucrare/…`: 463 → 403 KB, împreună cu fontul).

## Pagina `#/social`

- Verificat pe lista cererilor: `js/social.js`, `js/soctr.js` și `i18n/social/<limbă>.json` **nu** se cer pe `/`, `/#/portofoliu/limitata`, `/ja/`, `/ja/portofoliu/`, `/de/lucrare/…`.
  Se cer doar la `#/social` (`loadSocial()`) sau când secțiunea `#socialHome` a paginii de start ajunge la ≤ 900 px de ecran (`watchSocial()`, `IntersectionObserver`).
  Pe `#/social`: scripturi 320 KB (din care `social.js` ≈ 240 KB) și date 88 KB (`ro.json`) din 915 KB în total.
- Dicționarele `i18n/social/<limbă>.json` (27 de fișiere, 74 KB pentru en … 502 KB pentru yi, brut) **sunt deja minificate** (fără spații, fără `\u`): nu e nimic de câștigat prin `tools/social-build.mjs`.
  Câștigul e la compresie: ro 211 KB brut → 91 KB gzip → 77,5 KB brotli.
- `js/social.js`: 2.106 postări (Facebook 1.213, Instagram 802, YouTube 91), 3,7 MB brut (în producție 4,1 MB: esbuild scrie caracterele non-ASCII ca `\uXXXX`), 241 KB gzip, 148 KB brotli.
- **Împărțirea în bucăți nu s-a implementat** (nu e simplu și sigur): `js/app.js` (în afara zonei acestei sarcini) presupune lista întreagă în `window.EDART_SOCIAL.items`,
  iar `tools/prerender.mjs` (printr-un `vm`), `build-single.mjs` (`edart-single.html`), `tools/import-social.mjs`, `social-units.mjs`, `social-coverage.mjs`, `associate_hires.py` și testele `i18n-ui-test.mjs` / `i18n-layout.mjs` citesc `js/social.js` ca fișier întreg.
  Plan, în ordinea câștigului pe cost:
  1. un fișier mic `js/social-home.js` cu ultimele ≈ 12 postări (≈ 10 KB) pentru secțiunea `#socialHome` de pe pagina de start, ca să nu se mai descarce 241 KB doar pentru că vizitatorul derulează pagina;
  2. pe `#/social`: un index mic (id, sursă, dată, început de text) pentru listă și căutare + bucăți de ≈ 300 de postări încărcate la „mai multe”; dicționarul de traducere împărțit la fel;
  3. uneltele și testele din lista de mai sus adaptate la noul format.
  Estimare: prima afișare a lui `#/social` ar scădea de la ≈ 330 KB la ≈ 80–100 KB (≈ 1,2 s mai puțin la 1,6 Mbps) — estimare, nu măsurătoare.

## Costul JavaScript

Mărimi în producție (esbuild `--minify`, vezi `tools/build-site.sh --prod`), în KB:

| Fișier | Brut | gzip | brotli | Când se încarcă |
|---|---|---|---|---|
| `js/pre.js` | 0,9 | 0,5 | 0,4 | sincron, în `<head>` (mic: citește limba, preîncarcă dicționarul și portretul) |
| `css/style.css` | 48,2 | 11,7 | 10,1 | blochează randarea (normal) |
| `js/i18n.js` | 14,9 | 6,4 | 5,8 | `defer` |
| `js/data.js` | 54,5 | 15,1 | 13,1 | `defer` |
| `js/app.js` | 88,9 | 31,3 | 27,6 | `defer` |
| `js/articles.js` | 76,5 | 24,5 | 22,1 | inactiv, după `load` + 600 ms, **și pe paginile statice** |
| `i18n/<limbă>.js` | 105–128 (de, fr, ja, en) | 42–55 | 35–41 | limbile ≠ ro, pe orice pagină (meniul, subsolul și butoanele se desenează din el); preîncărcat de `pre.js` |
| `js/social.js` | 4.148 | 241 | 148 | doar `#/social` (vezi mai sus) |

- Ordinea e corectă: un singur script sincron de 0,9 KB, restul `defer` (`i18n.js` → `data.js` → `hidden.js` → `app.js`, în ordine, fără să blocheze parserul); nimic de mutat.
  `app.js` depinde de `data.js`, deci nu poate fi `async`. Pe profilul mobil (procesor 4×) rămân 2–3 sarcini lungi: ≈ 0,25–0,34 s în total pe aplicație, ≈ 0,05–0,2 s pe paginile statice (o singură rulare, orientativ).
- Recomandare pentru `js/app.js` (nu a fost atins): linia cu `loadArticles` la `load` + 600 ms rulează și pe paginile statice și aduce 24 KB gzip pe care un vizitator venit din Google rareori îi folosește;
  condiția `!document.body.dataset.static` ar scuti pagina (articolele se încarcă oricum la `#/blog/…`).
- Recomandare pentru build (`.github/workflows/pages.yml` și `tools/build-site.sh`, nu au fost atinse): `esbuild --charset=utf8` — fără el diacriticele devin `\uXXXX`;
  măsurat: `social.js` −540 KB brut (−13 %, −4,7 KB gzip), `articles.js` −11,6 KB brut, în total ≈ −6 KB gzip pe tot site-ul, fără alt efect.
- `?v=<sha>` se pune pe `pre.js`, CSS, `i18n.js`, `data.js`, `hidden.js`, `app.js` și (prin `pre.js`/`i18n.js`) pe `i18n/<limbă>.js`.
  **Fișierele încărcate leneș** (`js/articles.js`, `js/social.js`, `js/soctr.js`, `i18n/social/*.json`) se cer **fără** `?v=`: cu cache lung ar rămâne vechi după o publicare (vezi mai jos).
  Sha-ul e al comitului, deci se schimbă la fiecare publicare chiar dacă fișierul nu s-a schimbat; un hash al conținutului ar păstra cache-ul între publicări.
- `fonts/Hiatus-ro.ttf` (314 KB, sursa fontului) ajunge în site, dar nu e cerut de nicio pagină: poate fi lăsat în afara publicării.

## Recomandări pentru găzduire

Starea de azi (antete citite de pe `edart.fediverse.ro`): GitHub Pages, HTTP/2, `Cache-Control: max-age=600` pe **tot**, doar gzip (nu brotli, chiar dacă browserul îl cere), antetele nu se pot schimba.
Consecințe: după 10 minute browserul revalidează fiecare resursă (≈ 15–30 de cereri condiționale per pagină), inclusiv fonturi și miniaturi care nu se schimbă niciodată.

Ce ar aduce un hosting sau un CDN în fața lui (o decizie de infrastructură și de confidențialitate a proprietarului: schimbă DNS-ul și introduce un intermediar):

1. **Brotli** în loc de gzip: JS/CSS ≈ −10…−14 % (`app.js` 31,3 → 27,6 KB), `social.js` −39 % (241 → 148 KB), dicționare ≈ −12 %, `i18n/social/ro.json` 91 → 77,5 KB, `sitemap.xml` 219 KB → 9,7 KB.
   Fonturile, WebP și JPEG sunt deja comprimate: nu li se aplică.
2. **Cache lung** pentru ce nu se schimbă, **numai** pe adrese care își schimbă numele când se schimbă conținutul:
   - `Cache-Control: public, max-age=31536000, immutable` pentru `js/pre.js`, `js/i18n.js`, `js/data.js`, `js/hidden.js`, `js/app.js`, `css/style.css` și `i18n/*.js` — toate se cer cu `?v=` (enumerate pe rând; o regulă `/js/*` ar prinde și fișierele leneșe fără `?v=`);
   - `js/articles.js`, `js/social.js`, `js/soctr.js`, `i18n/social/*.json`: abia după ce `js/app.js` le cere cu `?v=` (vezi mai sus); până atunci `max-age=600` + validare (ETag);
   - `fonts/*`, `media/*`, `icon-*.png`: nume stabile → `max-age=2592000` (30 de zile) cu `stale-while-revalidate`, și redenumire când se schimbă conținutul;
   - HTML: `max-age=0, must-revalidate` (sau 600 s ca acum).
3. **HTTP/2 sau HTTP/3** (GitHub Pages are HTTP/2) și, dacă hostingul permite, `Link: </fonts/…>; rel=preload` / Early Hints (103) doar pentru resursele critice — atenție, preîncărcarea fontului a încetinit mobilul în testul de mai sus.
4. Exemplu `_headers` (Cloudflare Pages / Netlify), cu fișierele enumerate:

```
/js/app.js
  Cache-Control: public, max-age=31536000, immutable
/css/style.css
  Cache-Control: public, max-age=31536000, immutable
/fonts/*
  Cache-Control: public, max-age=2592000, stale-while-revalidate=86400
/media/*
  Cache-Control: public, max-age=2592000, stale-while-revalidate=86400
```

(și la fel pentru `pre.js`, `i18n.js`, `data.js`, `hidden.js`, `i18n/*.js`). Echivalent nginx: `location ~ ^/(js/(pre|i18n|data|hidden|app)\.js|css/style\.css)$ { add_header Cache-Control "public, max-age=31536000, immutable"; }` plus `brotli on; gzip on;`.

## Rămas de făcut (cu motivul)

| Ce | De ce nu s-a făcut | Câștig estimat |
|---|---|---|
| Font Hiatus ≤ 60 KB | imposibil fără schimbarea desenului (vezi mai sus) | cuantizarea dă încă −18 KB (99 KB), tot peste 60 KB; doar cu acordul artistului |
| `loadArticles` doar în aplicație, nu pe paginile statice | `js/app.js` în afara zonei acestei sarcini | −24 KB gzip pe pagină statică |
| `?v=` pe fișierele încărcate leneș | idem (`js/app.js`) | permite cache lung și pentru `social.js` (241 KB) |
| Împărțirea `social.js` / `social-home.js` | vezi „Pagina `#/social`” | ≈ −230 KB gzip pe prima afișare a lui `#/social` și pe pagina de start la derulare |
| `esbuild --charset=utf8`, hash de conținut în `?v=`, fără `Hiatus-ro.ttf` în site | `.github/workflows` și `tools/build-site.sh` nu sunt ale acestei sarcini | ≈ −6 KB gzip; cache păstrat între publicări |
| Imagine principală mai mică în paginile de lucrare (variantă WebP ≈ 1000 px între miniatură și original) | cere o a treia serie de fișiere în `media/`; originalul cu dimensiuni declarate era permis | LCP mobil la `/lucrare/…` (azi ≈ 2,3 s, limitat de bandă) |
