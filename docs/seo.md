# SEO — cum e făcut și cum se verifică

Zona „seo”: `<head>`, meta, JSON-LD, sitemap, robots, hreflang, pagina de start prerandată. Sursele sunt în `tools/prerender.mjs`
(generează cele 1500 de pagini statice), `index.html` (doar zona meta), `robots.txt`, `js/pre.js`, `tools/seo-lastmod.json`.
Verificările sunt în `tools/seo-check.mjs` (fără browser) și `tools/seo-nojs.mjs` (cu browser).

## 1. Verificarea automată

```sh
tools/build-site.sh /tmp/site                 # construiește exact ca în CI (pagini statice incluse)
node tools/seo-check.mjs /tmp/site            # ~1–2 s pentru ~3200 de fișiere HTML; cod de ieșire 1 dacă există erori
node tools/seo-check.mjs /tmp/site --json     # același raport, ca JSON (cu --examples=N exemple pe verificare)

# în browser (Playwright; server static peste directorul construit — în mediul de lucru comun comanda se rulează prin încuietoarea browserului):
python3 -m http.server 8813 -d /tmp/site >/dev/null 2>&1 &
node tools/seo-nojs.mjs http://127.0.0.1:8813/ [--shots=/tmp/poze]
```

`seo-check` verifică, pe toate paginile (erori, dacă nu scrie „avertisment”):

| zonă | coduri |
|---|---|
| structură | `h1` (exact unul), `title`, `desc-lipsă`, `desc-dublă`, `img-alt`, `noindex-404`, `single-noindex`, `single-în-sitemap` |
| lungimi | `desc-lungime` (50–165 la sursa românească, 40–165 la traduceri, 18–100 la ja/ko/zh scrise în caractere CJK), avertismente: `desc-scurtă-traducere` (40–49), `desc-elipsă`, `title-lungime`, `og-desc-lungime`, `text-puțin` |
| limbă | `lang-lipsă`, `lang-bcp47`, `lang-director` (lang ≠ directorul paginii), `lang-script` (zh→`zh-Hans`, sr→`sr-Cyrl`), `lang-dir` (idiș = rtl) |
| canonical / social | `canonical-număr`, `canonical-self`, `og-lipsă`, `og-url`, `imagine-lipsă`; avertismente `og-titlu-diferit`, `twitter-alt-diferit` |
| hreflang | `hreflang-lipsă`, `-self`, `-cod` (codul = `<html lang>` al țintei), `-limbă-lipsă` (toate cele 30 + `x-default`), `-x-default`, `-țintă` (există și e indexabilă), `-reciproc` (aceleași seturi pe toate paginile unui grup), `-dublu` |
| JSON-LD | `jsonld-parse`, `-tip`, `-offer` (Offer complet), `-aggregate` (fără AggregateOffer cu un singur preț), `-descriere-tăiată` (fără „…” în descriere), `-imagine`, `-breadcrumb` (prezent și identic cu firimiturile vizibile) |
| conținut vechi | `cuvinte-interzise-meta` / `-jsonld` / `-manifest` („căni, tricouri, ceasuri”), `descriere-veche` (nicio traducere a celor 4 descrieri vechi din dicționarele `i18n/*.js`) |
| pagina de start | `text-pagina-start` (≥1500 de caractere în `<main>`, ≥700 la ja/ko/zh) |
| sitemap | `sitemap-lipsă`, `-dublură`, `-url` (adresa duce la un fișier), `-noindex`, `-canonical`, `-lastmod`, `-lipsește` (fiecare pagină indexabilă e în sitemap), `-limită`, `-hreflang-diferit` |
| robots | `robots-lipsă`, `robots-blochează-tot`, `robots-blochează-căutarea`, `robots-sitemap`; avertisment `robots-antrenare-ai` |

### Înainte / după (director construit din ramura neschimbată vs. ramura `rev/seo`)

| | înainte | după |
|---|---:|---:|
| erori | **2886** | **0** |
| avertismente | 3272 | 147 |
| sitemap.xml | 4,99 MB (218 KB gzip), 1500 URL × 31 alternate | **0,19 MB (7 KB gzip)**, 1500 URL |
| `/` fără JavaScript: `<h1>` / text în `<main>` | 0 / 109 caractere | 1 / ~1570 caractere (+218 în `<noscript>`) |

Erorile de la început: `jsonld-breadcrumb` 1470 (nicio pagină interioară nu avea BreadcrumbList), `jsonld-descriere-tăiată` 498,
`jsonld-aggregate` 390, `desc-lungime` 213 (descrieri de 207+ caractere), `descriere-veche` 180, `lang-script` 100, `text-pagina-start` 27,
`cuvinte-interzise-meta` 6, `h1` 1, `single-noindex` 1.

Avertismentele rămase nu sunt defecte de structură, ci conținut sau traduceri: `text-puțin` 99 (paginile `social/…` au doar un titlu
și un buton; `contact/cerere/calitate` în ja/ko/zh sunt scurte din cauza scrierii), `desc-scurtă-traducere` 19 (traduceri de 45–49 de caractere,
mai ales la `legal/` — se rezolvă la retraducere), `title-lungime` 17 (titlul articolului „Making of Fire Punk” depășește 70 de caractere în unele limbi),
`desc-elipsă` 12 (limbi în care nu există un sfârșit de propoziție în limita de 155 de caractere; se taie la cuvânt și se pune „…”).

## 2. Pagina de start în română, prerandată

`/` (în `_site/index.html`, **nu** în `index.html` din git — acela rămâne cochilia aplicației, folosită și de `build-single.mjs`) conține acum același
conținut static ca paginile de start din celelalte limbi, în română: hero cu `<h1>`, banda categoriilor, rândul social, Portofoliu (categoriile active),
„Lucrări în evidență” (primele 3 lucrări din fiecare categorie), Articole utile, Contact, legături către paginile statice și un `<noscript>` (doar în română,
`data-notr`). Se generează din aceleași date (`js/data.js`), deci categoriile dezactivate lipsesc de la sine.

Cum preia aplicația pagina fără licărire (`hydrate()` în `js/app.js`, apelat din `route()` doar la prima afișare):
- `<main id="app" data-pre="home">`. Dacă aplicația poate prelua pagina (hash gol, limba `ro`, tema `atelier`), **hero-ul, banda și rândul social rămân aceleași
  elemente DOM** (canvas-ul cu mozaic merge mai departe, literele animate nu repornesc); legăturile din hero (`despre/`, `portofoliu/`, `cerere/`) primesc rutele
  aplicației (`#/despre` etc.); tot ce urmează după rândul social se înlocuiește cu secțiunile interactive (galeria cu filtre, calculatorul etc.). La preluare nu se
  mai face `scrollTo(0,0)` și nici `app.focus()` (nu ai ce muta; focusul rămâne la începutul paginii, nu sare în `<main>`).
- Dacă NU poate prelua (limbă salvată ≠ ro, temă salvată ≠ atelier, adresă `/#/portofoliu`…), `js/pre.js` pune `data-nopre` pe `<html>` înainte de prima afișare,
  iar `html[data-nopre] main[data-pre]>*{display:none}` (css/style.css) ascunde conținutul static până îl înlocuiește aplicația (`main#app` își păstrează `min-height`, deci subsolul nu sare).
  Dacă o poate prelua, `pre.js` pune `data-hyd`, iar `html[data-hyd] main[data-pre] .ath-soc~section img{display:none}` împiedică descărcarea imaginilor `loading="lazy"` din secțiunile statice
  de sub hero (aplicația le înlocuiește în câteva milisecunde; fără regulă se descărcau ~1 MB degeaba). Fără JavaScript nu există niciun atribut: pagina statică se vede întreagă, cu imagini.
- `pre.js` pune devreme și `data-motion` (aceeași regulă ca în `applyPrefs`), ca animațiile titlului să pornească din prima afișare.
- Fără `.reveal` în marcajul static (ar rămâne invizibil fără JS); fontul titlului (`fonts/Hiatus.woff2`) are `preload` doar pe rădăcină, ca titlul să nu sară la sosirea fontului.

`tools/seo-nojs.mjs` verifică: fără JS un singur `<h1>` și ≥1500 de caractere în `<main>`; cu JS pozițiile hero-ului sunt aceleași înainte/după (±1 px), același element DOM,
CLS ≤ 0,02 pe desktop și pe mobil încetinit (CPU×4, 1,6 Mbps), imaginile secțiunilor statice nu se descarcă degeaba, cele 3 cazuri în care conținutul static nu are voie să se vadă și `lang` la `/zh/`, `/sr/`.

### Măsurători pe `/` (ramura neschimbată vs. `rev/seo`, același server local, `/home/claude/qa/perf.mjs`, 3 rulări pe desktop și 2 pe mobil)

| | înainte | după |
|---|---:|---:|
| fără JS: `<h1>` / text în `<main>` | 0 / 109 | 1 / 1567 (+218 în `<noscript>`) |
| desktop 1366×800: LCP | 128–196 ms | 140–208 ms (aceeași zonă) |
| desktop: CLS | 0,000 · **0,038** · 0,000 | **0,000 · 0,000 · 0,000** |
| desktop: transfer · cereri | 1364 KB · 31 | 1379 KB · 31 |
| mobil 390×844, CPU×4, 1,6 Mbps: LCP · CLS · transfer | 2200–2220 ms · 0,002 · 702 KB | **2012–2036 ms** · 0,002 · 718 KB |
| hero înainte/după JS (poziții, animații oprite) | — | identic (Δ 0,0 px), același element DOM |
| `/#/portofoliu` (legătură directă), desktop: transfer · cereri | 1226 KB · 30 | 1419 KB · 32 |

CLS-ul vechi depindea de momentul în care sosea fontul titlului (titlul sărea la schimbarea fontului de rezervă cu Hiatus); `preload` pe font l-a fixat.
La legăturile directe `#/…` hero-ul static (portretul și sigla, ~180 KB) se descarcă înainte ca `pre.js` să apuce să-l ascundă — cost acceptat (rar; se cache-uiește).

Teste existente după modificări: `node tools/i18n-ui-test.mjs` 166/166, 0 erori de consolă; `node tools/i18n-layout.mjs fr,ja,yi 320,390,1280`: fără depășiri; `node tools/i18n-test.mjs`: OK.
Două verificări din `i18n-ui-test.mjs` (și una din `i18n-audit.mjs`) așteptau `lang="zh"`/`lang="sr"` exact; au primit o regulă care acceptă subeticheta de scriere.

## 3. Descrieri și taglines (fără „căni, tricouri, ceasuri”)

Texte noi (nu s-au modificat cele vechi, care rămân nefolosite în dicționare):
- descrierea paginii de start (în `index.html`: `description`, `og:description`, `twitter:description`; același text), 154 de caractere;
- `tagline` din `js/data.js` (folosit în tema fără „atelier”);
- descrierea paginii Portofoliu (constanta `PORT_DESC` din `tools/prerender.mjs`, afișată și ca introducere în secțiunea Portofoliu a paginii de start);
- descrierile paginilor `social/facebook/`, `social/instagram/`, `social/youtube/` (erau prea scurte, 40–43 de caractere);
- texte vizibile noi pe pagina de start statică: „Lucrări în evidență” și „Câteva lucrări din fiecare categorie, cu mărimea și prețul lor.”

Până la retraducerea centrală, în celelalte 29 de limbi aceste texte apar în română (cum a cerut coordonatorul). Descrierile se taie la sfârșit de propoziție
(`cutS` în `prerender.mjs`; ≤155 de caractere, ≈85 la ja/ko/zh); dacă nu există un sfârșit potrivit, se taie la cuvânt cu „…”. În JSON-LD nu se pune niciodată „…”.

## 4. `lang`, hreflang, `og:locale`

- `<html lang>` și `hreflang`: `zh` → `zh-Hans`, `sr` → `sr-Cyrl` (adresele rămân `/zh/`, `/sr/`). Sursa unică: `TAGS` în `js/i18n.js` (`I18N.BY[c].tag`), folosită și de `prerender.mjs`
  și de `pre.js`; la pornire `i18n.js` pune pe `<html>` eticheta completă, iar CSS-ul pentru chineză folosește `html[lang|=zh]`. Lista de limbi din subsol păstrează codurile scurte
  (`hreflang="zh"`), fiindcă `app.js` le folosește drept cod intern.
- `x-default` = varianta românească. Fiecare pagină are cele 30 de legături + `x-default`, identice în tot grupul (reciprocitatea e verificată de `seo-check`).
- `og:locale` e cel al limbii paginii, iar `og:locale:alternate` listează celelalte localizări distincte (limbile fără localizare proprie împrumută una apropiată: `crh`→`tr_TR`, `rmy`→`ro_RO`, `rue`→`uk_UA`).
- **De știut:** Google acceptă în hreflang doar coduri ISO 639-1 (+ script ISO 15924). `crh`, `rmy`, `rue` sunt BCP-47 valide, dar probabil ignorate de Google;
  nu strică (celelalte legături rămân reciproce). Dacă Search Console se plânge de ele, se scot din `AVAIL`/lista de hreflang, nu din pagini.

## 5. JSON-LD

- Lucrare: `Product` (+ `VisualArtwork` la tablouri și fotografii) cu `url`, `image` (original + miniatură), `description` tăiată la sfârșit de propoziție, `sku` (id-ul lucrării), `brand`, `creator`,
  `category`, `artform` (`Photograph` sau `Print`), la seria limitată `artEdition` (N din „n/N”) și `artworkSurface: Canvas`, `copyrightHolder`.
  Un singur preț → `Offer` cu `priceCurrency` RON, `price`, `itemCondition` (NewCondition), `seller` (Person „Eugen Demetercă”), `url`.
  Mai multe prețuri (variante) → `AggregateOffer` (`lowPrice`, `highPrice`, `offerCount`) cu câte un `Offer` pe variantă.
- **`availability` lipsește intenționat**: pagina nu arată stoc (doar variante, prețuri și „cerere de ofertă”), iar valoarea `MadeToOrder` nu e acceptată de Google pentru
  listări de comerț. Dacă artistul confirmă că lucrările sunt la comandă/în stoc, se adaugă într-un singur loc (`productLd` din `prerender.mjs`).
  La fel `priceValidUntil` (n-avem o dată de expirare reală) — nu s-a inventat.
- `BreadcrumbList` pe toate paginile interioare indexabile, generat din firimiturile vizibile (aceleași trepte, aceleași adrese; numele se traduc la fel ca textul).
- `Article` (articole) cu `author` (Person + url), `inLanguage` (eticheta BCP-47 a limbii), `datePublished`; `WebSite` pe paginile de start; `Person` (global, din `index.html`).

## 6. robots.txt

Motoarele de căutare au acces liber; sunt blocate (`Disallow: /`) crawlerele de **antrenare IA**: GPTBot, ClaudeBot, anthropic-ai, CCBot, Google-Extended, Applebot-Extended, Bytespider,
cohere-ai, Diffbot, ImagesiftBot, Omgilibot, meta-externalagent, FacebookBot. Rămân permise Googlebot, Bingbot, agenții de căutare/preluare la cererea utilizatorului (OAI-SearchBot, ChatGPT-User,
Claude-SearchBot, Claude-User, PerplexityBot) și roboții de previzualizare a linkurilor (facebookexternalhit, Twitterbot). **Cum se anulează:** se șterge grupul „User-agent … Disallow: /” din fișier
(comentariul din cap explică). Rețineți că robots.txt e doar o rugăminte: nu oprește crawlerele care nu o respectă.

## 7. Varianta într-un singur fișier

`dist/edart-single.html` (copiat ca `/edart-single.html`) dubla întregul site și era indexabilă. Acum `build-single.mjs` îi pune `<meta name="robots" content="noindex, follow">` și îi scoate
`<link rel="canonical">` (ca să nu se amestece „noindex” cu un canonical către rădăcină, ceea ce ar putea afecta rădăcina). Nu e în sitemap (verificat de `seo-check`).

## 8. Sitemap și `lastmod`

- **Fără alternate hreflang în sitemap** (înainte: 31 de linkuri pe URL → 5 MB). Google tratează la fel hreflang din HTML, din antet și din sitemap și spune că a le folosi pe toate nu aduce nimic;
  fiecare pagină le are deja în `<head>`. Rezultat: 0,19 MB. Dacă se vrea înapoi: o linie în `smItem` din `prerender.mjs`.
- **`lastmod` = data ultimei schimbări reale a paginii.** Depozitul și clonele din CI sunt „shallow” (`fetch-depth: 1`), deci data nu se poate lua din `git log`. În schimb, `tools/seo-lastmod.json` păstrează,
  pentru fiecare pagină indexabilă (`"<limbă>|<cale>": "<amprentă>:<data>"`), amprenta conținutului (titlu, descriere, textul din `<main>` și valorile `src/href/alt` din `<main>`; nu și JSON-LD, antet, subsol sau atribute de performanță)
  și data primei construiri cu acea amprentă. La construire: amprentă neschimbată → data din registru; pagină nouă sau schimbată → data de azi (UTC).
- **Flux de lucru:** după ce conținutul s-a schimbat și înainte de publicare, `SEO_LASTMOD=update node tools/prerender.mjs <director>` (sau `SEO_LASTMOD=update tools/build-site.sh <director>`) rescrie registrul; se comite
  `tools/seo-lastmod.json`. Fără asta site-ul tot merge: paginile schimbate primesc data construirii, iar construirea afișează un mesaj cu numărul lor. `SEO_TODAY=AAAA-LL-ZZ` forțează data (teste).
  Registrul de acum are data 2026-12-20 pentru toate cele 1500 de pagini (prima populare); după unirea ramurilor paginile ale căror amprente s-au schimbat se vor re-data la următoarea rulare cu `update`.

## 9. De decis / completat de proprietar

- **Disponibilitate** (`availability`: la comandă / în stoc) și, dacă există, perioada de valabilitate a prețurilor — vezi §5.
- **Paginile `social/…`** au foarte puțin text (titlu + buton): dacă nu primesc o listă de postări, merită `noindex` (acum sunt în sitemap).
- **hreflang `crh`/`rmy`/`rue`** — vezi §4.
- Retraducerea textelor noi (§3) prin fluxul central de traduceri.
