# EDart — reimplementare a edart.ro

Site static modern pentru portofoliul și magazinul artistului **Eugen Demetercă (EDart)**, construit după modelul site-urilor `fan.fediverse.ro`, `cititin.fediverse.ro` și `vertij.chiuta.ro`.

## Ce conține
- Acasă animată (câmp de particule), bio, categorii, reduceri, articole, contact.
- Portofoliu pe 8 categorii (tablouri serie limitată/deschisă, fotografie, căni ceramice și metalice, tricouri, ceasuri, calendare) + pagina de cursuri IA. La cererea artistului, categoriile **căni, tricouri și ceasuri sunt dezactivate temporar** (lista `OFF` din `js/data.js`, ascunse și din bandă, căutare, coș și paginile statice); se reactivează scoțând id-urile `cani-ceramica`, `cani-metal`, `tricouri`, `ceasuri` din listă. Descrierile pentru motoarele de căutare, pentru rețelele sociale și datele structurate (JSON-LD) nu le mai menționează.
- Lightbox cu variante, pânză de bumbac (+30%), cantitate și reduceri (5 buc. = 5%, 10 buc. = 10%), text personalizat.
- **Cerere de ofertă** (în locul unui coș de plată, ca pe site-ul original): total estimat, trimitere prin e-mail sau copiere text.
- Căutare (tasta `/`), 3 articole, despre mine, contact, cititor audio (Web Speech API, `ro-RO`).
- „Aspect”: teme Metamorfoză (implicită, animată), Galerie, Hârtie, Contrast ridicat; fonturi Verdana/Serif/Sistem; dimensiune text; animații; verificarea versiunii noi (manual sau automat, la 5 minute).
- Accesibil (detalii și verificări în `docs/a11y.md`): link „Sari la conținut” care duce la conținutul paginii curente (și pe paginile statice), focus vizibil mutat pe conținut la navigarea între pagini, ferestre cu focus prins și închidere cu Escape, nume accesibile care conțin textul vizibil, animația din hero oprită sub `prefers-reduced-motion` (și cu buton Pauză/Redare), contrast verificat cu axe-core în toate temele (0 încălcări; banda portocalie are text mare, 3,27:1 față de pragul de 3:1). Fără cookie-uri și fără urmăritori.

## Rulare
Deschide `index.html` direct în browser sau servește folderul (`npx serve .`).
`tools/build-site.sh _site` construiește site-ul complet (aplicația, paginile statice în 30 de limbi, `sitemap.xml`, `robots.txt`; ≈ 3 s, cu legături simbolice spre `media/`); `tools/build-site.sh _site --prod` copiază imaginile, minimizează JS/CSS și adaugă `?v=` (varianta publicată). Verificările rapide, fără browser: `tools/check.sh _site`.
`node build-single.mjs` generează `dist/edart-single.html` (tot site-ul într-un singur fișier; poartă încorporate portretul, sigla și fonturile Hiatus, dar nu imaginile din catalog: fără `media/` alături, lucrările apar ca coperți generate).

## Date și conținut
Tot conținutul este în `js/data.js` (prețuri, lucrări, articole). Prețurile și textele sunt cele de pe edart.ro la 17 dec. 2026; verifică-le cu artistul. Articolele sunt rezumate scurte cu trimitere către textul integral de pe edart.ro.

**Atenție:** lucrările, fotografiile și textele aparțin lui Eugen Demetercă. Imaginile sunt copiate local în `media/` (cu miniaturi WebP în `media/t/`), deci site-ul nu face cereri către edart.ro (politica CSP permite doar `'self'` și `data:`); publicarea se face cu acordul artistului. `node tools/drift-check.mjs` compară catalogul cu edart.ro și arată diferențele de titluri, prețuri și opțiuni (`docs/drift.md`).

## Publicare
`.github/workflows/pages.yml` are două lucrări: `checks` (Ubuntu 26.04, Node.js ≥ 24, `npm ci`, testul dicționarelor, `tools/build-site.sh _site --prod`, verificări ale artefactului) și, doar dacă trece, `deploy` pe GitHub Pages. Acțiunile sunt fixate la SHA complet, iar `.github/dependabot.yml` propune actualizările. `.github/workflows/ci.yml` rulează verificările rapide la fiecare push și, informativ, testele în browser (Playwright, axe-core, securitate); `drift.yml` compară săptămânal catalogul cu edart.ro. GitHub Pages nu permite antete HTTP: `_headers` și `deploy/nginx-edart*.conf` sunt pregătite pentru un server propriu (`docs/security.md`). Identitate git: `alexio@trom.tf`.

## Limbi (30)
Site-ul se poate citi în 30 de limbi, în aceeași ordine ca pe string.fediverse.ro: română (originalul), engleză, franceză, italiană, spaniolă, portugheză, germană, maghiară, ucraineană, rusă, bulgară, sârbă (chirilică), macedoneană, poloneză, cehă, slovacă, croată, albaneză, greacă, armeană, turcă, tătară crimeeană (crh), romani (rmy), rusină (rue), idiș (de la dreapta la stânga), esperanto, latină, japoneză, coreeană și chineză (simplificată).

**Cum se alege limba**
- *Meniul de limbi* (pe desktop, butonul cu glob din antet; pe mobil, rândul „Limba” din meniul ☰): fereastră cu căutare (după numele nativ, numele din limba interfeței sau cod), numărul limbilor și, la fiecare, numele nativ plus numele în limba interfeței. Alegerea se reține în browser.
- *Lista din subsol*: toate cele 30 de limbi ca linkuri reale (`<a href="/<cod>/…" hreflang>`), vizibile și fără JavaScript; pe paginile statice duc la aceeași pagină în altă limbă.
- *Banda „Vezi site-ul în limba ta”*: discretă, fixă (fără salt de aspect), fără redirecționare. Apare doar dacă nu s-a ales o limbă și prima limbă recunoscută a browserului e una dintre cele 30, diferită de a paginii; textul e în limba propusă, iar închiderea se reține. Textele benzii (`SUG` din `js/i18n.js`) se generează cu `node tools/i18n-build.mjs --ready`.
- Paginile statice au adrese proprii `/<cod>/…`, cu `hreflang` (30 + `x-default`), `canonical`, `og:locale` și intrare în `sitemap.xml`.
- Pagina 404 este tradusă: pe `/<cod>/…` apare în limba din adresă, altfel în limba salvată în browser, altfel în română.

**Ce este tradus și cum**
Interfața, meniurile, catalogul, paginile și textele legale sunt traduse în toate cele 30 de limbi. Traducerile sunt făcute cu ajutorul IA, **fără verificare de către vorbitori nativi**; în meniu, limbile cu încredere mai mică (romani, tătară crimeeană, idiș, rusină) au semnul ◐, iar armeana, albaneza, macedoneana, esperanto și latina sunt de încredere medie. Textul legal tradus are caracter informativ; versiunea în limba română prevalează.

Articolele lungi (3 texte, ≈62 000 de caractere) sunt traduse în scris în **toate cele 30 de limbi** (lista `ARTL` din `js/i18n.js`). Majoritatea au fost scrise direct de Claude, pasaj cu pasaj, pe baza originalului românesc: engleză, franceză, italiană, spaniolă, portugheză, germană, maghiară, ucraineană, rusă, bulgară, sârbă, croată, slovacă, poloneză, cehă, greacă, turcă, japoneză, coreeană, chineză, esperanto, latină, rusină și romani (verificate cu un validator automat și, la cele scrise fără originalul în față, recitite pasaj cu pasaj față de el). Cinci limbi — albaneză, macedoneană, armeană, tătară crimeeană și idiș — sunt traduse automat cu modelul NLLB-200 (rulat local, `tools/art-mt.py`), cu completări de la Claude, și au o notă vizibilă „tradus automat” cu link spre originalul românesc (lista `ARTM`). Fișiere: `i18n/work/<cod>.a1…a6.tsv` (ieșirile traducerii automate și corecturile manuale sunt în `i18n/work/art/`). Nicio traducere nu a fost revizuită de vorbitori nativi; încrederea e mai mică la romani, tătară crimeeană, idiș și rusină. Postările din Facebook, Instagram și YouTube (≈1 440 de texte, în română și engleză) sunt traduse automat cu NLLB-200 (rulat local, `tools/social-mt.py`) în limbile din lista `SOCL` din `js/i18n.js`: dicționare pe fraze în `i18n/social/<cod>.json` (generate cu `node tools/social-build.mjs` din `i18n/work/social/<cod>.json`), încărcate leneș doar pentru limba curentă, împreună cu `js/soctr.js`. Postarea apare tradusă, cu eticheta „Traducere automată (NLLB-200), nerevizuită de un vorbitor nativ.” și butonul **„Arată originalul”**; hashtag-urile, @-mențiunile, adresele și emoji rămân neschimbate, iar frazele pentru care nu există o traducere sigură rămân în original. Frazele cu substituenți (`{n}` pentru hashtag-uri, @-mențiuni, adrese și emoji) care eșuează la prima trecere sunt retraduse într-o a treia încercare, cu nume inventate puse în locul substituenților și înlocuite la loc după traducere (în limbile cu alt alfabet, numele inventate sunt scrise în alfabetul limbii țintă, altfel modelul le transcrie; se acceptă și terminații schimbate, de ex. în rusă); frazele lungi eșuate (de obicei din cauza caracterelor necunoscute de model, mai ales în chineză, sau a unor fraze trunchiate) au o a patra încercare, împărțite pe propoziții scurte, cu caracterele necunoscute interzise (`--rescue`). Numele proprii și titlurile scurte care trebuie lăsate neschimbate rămân în original. Acoperirea pe limbi (postări traduse integral, parțial sau deloc) se vede cu `node tools/social-coverage.mjs`. Pentru rusină, romani și latină nu există un model automat, așa că postările rămân acolo în limba originală, iar pagina „Din social” oferă butonul **„Tradu în browserul tău”** (descris mai jos) când există postări într-o altă limbă decât cea a interfeței. Conținutul artistului nu se modifică: originalul rămâne oricând la un click distanță.

Butonul folosește API-ul `Translator` al browserului (de exemplu Chrome sau Edge recente): traducerea se face local și nu se trimite nimic pe internet; la prima folosire browserul poate descărca modelul de limbă (cu indicator de progres). Dacă browserul sau perechea de limbi nu e acceptată, apare un mesaj, iar textul rămâne în original; se poate reveni oricând la original. Calitatea acestei traduceri depinde de browser.

**Mecanism**: `js/i18n.js` traduce „unități” de text (cheie = hash al textului românesc normalizat) din dicționarele `i18n/<cod>.js`, generate din `i18n/work/<cod>*.tsv` cu `node tools/i18n-build.mjs [coduri] [--ready]` (validează caracterele, substituenții `{n}` și etichetele; `--ready` actualizează `READY`, `ARTL`, `ARTM`, `SOCL` și `SUG`). Inventarul `i18n/work/src.json` are numerotare înghețată; unitățile noi se adaugă doar la sfârșit, cu `node tools/i18n-append.mjs`. Pentru japoneză, coreeană și chineză există reguli tipografice proprii (CJK) în `css/style.css`.

**Fontul titlurilor** (`h1`/`h2` din `main`, clasa `.hb`): în toate limbile se folosește fontul pensulat Hiatus. Originalul are doar litere ASCII; literele accentuate ale celor 18 limbi cu alfabet latin sunt compuse din glifele lui de `tools/hiatus_extend.py` (intrare `fonts/Hiatus-ro.ttf`, ieșire `fonts/Hiatus.woff2`, ≈ 118 KB). Pentru română și engleză se încarcă „Hiatus Core” (`fonts/Hiatus-core.woff2`, ≈ 92 KB, doar literele folosite în titluri, prin `unicode-range`); fontul complet se cere numai dacă apare un caracter din afara miezului. În pagina de start, pe ecrane late, miezul este preîncărcat, ca titlul să nu sară la sosirea fontului (pe mobil nu, fiindcă acolo întârzia afișarea). Pentru scripturile pe care Hiatus nu le are, `tools/hb-fonts.py` pregătește fonturi libere (SIL OFL, din `@fontsource/*`) cât mai apropiate de stilul lui: chirilică — Caveat 700; greacă — Playpen Sans 500, înclinat; armeană — Noto Sans Armenian 600, înclinat (nu există font pensulat liber); idiș — Amatic SC 700; japoneză — Yuji Boku; coreeană — Nanum Brush Script; chineză — Zhi Mang Xing. Fonturile japoneze, coreene și chineze sunt tăiate pe caracterele din dicționare (A = titluri + kana, încărcat de obicei; B = restul, doar dacă un titlu are alte caractere); toate se descarcă numai dacă pagina conține caractere din scriptul lor (`unicode-range`). Un singur caracter de titlu care lipsește din A face ca B (≈400 KB în japoneză) să se descarce și pe pagina de start; de aceea `node tools/font-check.mjs <site>` (rulat de `tools/check.sh`, deci și în CI) verifică titlurile prerandate, iar după un text nou într-un titlu A se reface cu `python3 tools/hb-fonts.py <director @fontsource> <site> --only-cjk --patch-css`. Licențe: `fonts/LICENSE-Hiatus.txt`, `fonts/LICENSE-hb-fonts.txt`.

**Teste**: aspect (depășiri orizontale, antet) — `node tools/i18n-layout.mjs fr,de,ja 320,390,1280 [url]`; interfață (meniu, căutare, subsol, bandă, postările sociale traduse din dicționar, traducere locală simulată cu un traducător fals) — `node tools/i18n-ui-test.mjs [url]` pe un site construit cu `node tools/prerender.mjs <dir>` și servit static (verifică și prima pagină în temele alternative și mesajul din „Verifică actualizări”); text rămas în română — `node tools/i18n-audit.mjs <coduri|all> [url] [--theme=galerie]`; texte noi fără traducere (parcurge aplicația într-un browser, inclusiv temele, mesajele de stare și modul de editare) — `node tools/i18n-new-units.mjs --check`; stările aplicației (editare, mesaje, cerere cu produse…) comparate cu româna — `node tools/i18n-states.mjs <cod> <url>`; terminologia deja folosită într-o limbă — `node tools/i18n-term.mjs <cod> '<regex>'`. Detalii: `docs/i18n.md`.

## Documentație
| Subiect | Fișier |
|---|---|
| Recenzia adversarială din 20 dec. 2026 (constatări, ce s-a reparat, ce nu și de ce) | `docs/REVIEW-2026-12-20.md` |
| Accesibilitate | `docs/a11y.md` |
| Traduceri (inventar, unități noi, corecturi fără pierderi, poartă CI) | `docs/i18n.md` |
| Securitate, antete HTTP, lanțul de publicare | `docs/security.md` |
| SEO (meta, JSON-LD, sitemap, hreflang, hidratare) | `docs/seo.md` |
| Performanță (măsurători, imagini, fonturi) | `docs/performance.md` |
| Linkuri și resurse | `docs/links.md` |
| Derivă față de edart.ro | `docs/drift.md` |
| Pagina „Legal” și datele vânzătorului | `docs/legal.md` |

## Licență
Codul: Apache-2.0. Conținutul artistic: © Eugen Demetercă.

## Postări din Facebook, Instagram, YouTube
Instagram (artedvibe, 98 postări) a fost preluat prin Chrome și se afișează prin încorporarea oficială, la click. Pagina `#/social` (și secțiunea „Din social” de pe prima pagină) se alimentează din `js/social.js`. Facebook și Instagram nu permit citirea automată a paginilor, deci se folosește exportul oficial (JSON) al contului:
```
node tools/import-social.mjs --facebook export-fb/.../your_posts__check_ins__photos_and_videos_1.json --fb-root export-fb
node tools/import-social.mjs --instagram export-ig/.../posts_1.json --ig-root export-ig
node tools/import-social.mjs --youtube @canal      # sau ID-ul UC…; folosește fluxul RSS public
node build-single.mjs
```
Imaginile din export se copiază în `media/social/`. Rulările succesive se combină, fără dubluri. Videoclipurile YouTube se încarcă (youtube-nocookie) doar la click.

## Import complet local (imagini + texte)
`node tools/import-edart.mjs` (Node ≥ 24, pe calculatorul tău) descarcă imaginile în `media/` și textele integrale ale celor 3 articole în `js/articles.js`; cu `--rewrite` adresele imaginilor din `js/data.js` trec pe `./media`, iar site-ul nu mai depinde de edart.ro. Folosește-l doar cu acordul autorului (Eugen Demetercă), căruia îi aparțin textele și imaginile.
