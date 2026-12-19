# EDart — reimplementare a edart.ro

Site static modern pentru portofoliul și magazinul artistului **Eugen Demetercă (EDart)**, construit după modelul site-urilor `fan.fediverse.ro`, `cititin.fediverse.ro` și `vertij.chiuta.ro`.

## Ce conține
- Acasă animată (câmp de particule), bio, categorii, reduceri, articole, contact.
- Portofoliu pe 8 categorii (tablouri serie limitată/deschisă, fotografie, căni ceramice și metalice, tricouri, ceasuri, calendare) + pagina de cursuri IA. La cererea artistului, categoriile **căni, tricouri și ceasuri sunt dezactivate temporar** (lista `OFF` din `js/data.js`, ascunse și din bandă, căutare, coș și paginile statice); se reactivează scoțând id-urile `cani-ceramica`, `cani-metal`, `tricouri`, `ceasuri` din listă. Descrierile pentru motoarele de căutare le mai amintesc.
- Lightbox cu variante, pânză de bumbac (+30%), cantitate și reduceri (5 buc. = 5%, 10 buc. = 10%), text personalizat.
- **Cerere de ofertă** (în locul unui coș de plată, ca pe site-ul original): total estimat, trimitere prin e-mail sau copiere text.
- Căutare (tasta `/`), 3 articole, despre mine, contact, cititor audio (Web Speech API, `ro-RO`).
- „Aspect”: teme Metamorfoză (implicită, animată), Galerie, Hârtie, Contrast ridicat; fonturi Verdana/Serif/Sistem; dimensiune text; animații; imagini de pe edart.ro sau coperți generate.
- Accesibil: link „Sari la conținut”, focus vizibil, respectă `prefers-reduced-motion`. Fără cookie-uri și fără urmăritori.

## Rulare
Deschide `index.html` direct în browser sau servește folderul (`npx serve .`).
`node build-single.mjs` generează `dist/edart-single.html` (tot site-ul într-un singur fișier).

## Date și conținut
Tot conținutul este în `js/data.js` (prețuri, lucrări, articole). Prețurile și textele sunt cele de pe edart.ro la 17 dec. 2026; verifică-le cu artistul. Articolele sunt rezumate scurte cu trimitere către textul integral de pe edart.ro.

**Atenție:** lucrările, fotografiile și textele aparțin lui Eugen Demetercă. Imaginile sunt încărcate direct de pe edart.ro (opțiune în „Aspect”); pentru publicare, obține acordul artistului și, de preferat, copiază imaginile local și schimbă adresele din `data.js`.

## Publicare
`.github/workflows/pages.yml` publică pe GitHub Pages (Ubuntu 26.04, Node.js cel mai recent). Identitate git: `alexio@trom.tf`.

## Limbi (30)
Site-ul se poate citi în 30 de limbi, în aceeași ordine ca pe string.fediverse.ro: română (originalul), engleză, franceză, italiană, spaniolă, portugheză, germană, maghiară, ucraineană, rusă, bulgară, sârbă (chirilică), macedoneană, poloneză, cehă, slovacă, croată, albaneză, greacă, armeană, turcă, tătară crimeeană (crh), romani (rmy), rusină (rue), idiș (de la dreapta la stânga), esperanto, latină, japoneză, coreeană și chineză (simplificată).

**Cum se alege limba**
- *Meniul de limbi* (pe desktop, butonul cu glob din antet; pe mobil, rândul „Limba” din meniul ☰): fereastră cu căutare (după numele nativ, numele din limba interfeței sau cod), numărul limbilor și, la fiecare, numele nativ plus numele în limba interfeței. Alegerea se reține în browser.
- *Lista din subsol*: toate cele 30 de limbi ca linkuri reale (`<a href="/<cod>/…" hreflang>`), vizibile și fără JavaScript; pe paginile statice duc la aceeași pagină în altă limbă.
- *Banda „Vezi site-ul în limba ta”*: discretă, fixă (fără salt de aspect), fără redirecționare. Apare doar dacă nu s-a ales o limbă și prima limbă recunoscută a browserului e una dintre cele 30, diferită de a paginii; textul e în limba propusă, iar închiderea se reține. Textele benzii (`SUG` din `js/i18n.js`) se generează cu `node tools/i18n-build.mjs --ready`.
- Paginile statice au adrese proprii `/<cod>/…`, cu `hreflang` (30 + `x-default`), `canonical`, `og:locale` și intrare în `sitemap.xml`.

**Ce este tradus și cum**
Interfața, meniurile, catalogul, paginile și textele legale sunt traduse în toate cele 30 de limbi. Traducerile sunt făcute cu ajutorul IA, **fără verificare de către vorbitori nativi**; în meniu, limbile cu încredere mai mică (romani, tătară crimeeană, idiș, rusină) au semnul ◐, iar armeana, albaneza, macedoneana, esperanto și latina sunt de încredere medie. Textul legal tradus are caracter informativ; versiunea în limba română prevalează.

Articolele lungi (3 texte, ≈62 000 de caractere) sunt traduse în scris în **toate cele 30 de limbi** (lista `ARTL` din `js/i18n.js`). Majoritatea au fost scrise direct de Claude, pasaj cu pasaj, pe baza originalului românesc: engleză, franceză, italiană, spaniolă, portugheză, germană, maghiară, ucraineană, rusă, bulgară, sârbă, croată, slovacă, poloneză, cehă, greacă, turcă, japoneză, coreeană, chineză, esperanto, latină, rusină și romani (verificate cu un validator automat și, la cele scrise fără originalul în față, recitite pasaj cu pasaj față de el). Cinci limbi — albaneză, macedoneană, armeană, tătară crimeeană și idiș — sunt traduse automat cu modelul NLLB-200 (rulat local, `tools/art-mt.py`), cu completări de la Claude, și au o notă vizibilă „tradus automat” cu link spre originalul românesc (lista `ARTM`). Fișiere: `i18n/work/<cod>.a1…a6.tsv` (ieșirile traducerii automate și corecturile manuale sunt în `i18n/work/art/`). Nicio traducere nu a fost revizuită de vorbitori nativi; încrederea e mai mică la romani, tătară crimeeană, idiș și rusină. Postările din Facebook, Instagram și YouTube (≈1 440 de texte, în română și engleză) sunt traduse automat cu NLLB-200 (rulat local, `tools/social-mt.py`) în limbile din lista `SOCL` din `js/i18n.js`: dicționare pe fraze în `i18n/social/<cod>.json` (generate cu `node tools/social-build.mjs` din `i18n/work/social/<cod>.json`), încărcate leneș doar pentru limba curentă, împreună cu `js/soctr.js`. Postarea apare tradusă, cu eticheta „Traducere automată (NLLB-200), nerevizuită de un vorbitor nativ.” și butonul **„Arată originalul”**; hashtag-urile, @-mențiunile, adresele și emoji rămân neschimbate, iar frazele pentru care nu există o traducere sigură rămân în original. Frazele cu substituenți (`{n}` pentru hashtag-uri, @-mențiuni, adrese și emoji) care eșuează la prima trecere sunt retraduse într-o a treia încercare, cu nume inventate puse în locul substituenților și înlocuite la loc după traducere (în limbile cu alt alfabet, numele inventate sunt scrise în alfabetul limbii țintă, altfel modelul le transcrie; se acceptă și terminații schimbate, de ex. în rusă); frazele lungi eșuate (de obicei din cauza caracterelor necunoscute de model, mai ales în chineză, sau a unor fraze trunchiate) au o a patra încercare, împărțite pe propoziții scurte, cu caracterele necunoscute interzise (`--rescue`). Numele proprii și titlurile scurte care trebuie lăsate neschimbate rămân în original. Acoperirea pe limbi (postări traduse integral, parțial sau deloc) se vede cu `node tools/social-coverage.mjs`. Pentru rusină, romani și latină nu există un model automat, așa că postările rămân acolo în limba originală, iar pagina „Din social” oferă butonul **„Tradu în browserul tău”** (descris mai jos) când există postări într-o altă limbă decât cea a interfeței. Conținutul artistului nu se modifică: originalul rămâne oricând la un click distanță.

Butonul folosește API-ul `Translator` al browserului (de exemplu Chrome sau Edge recente): traducerea se face local și nu se trimite nimic pe internet; la prima folosire browserul poate descărca modelul de limbă (cu indicator de progres). Dacă browserul sau perechea de limbi nu e acceptată, apare un mesaj, iar textul rămâne în original; se poate reveni oricând la original. Calitatea acestei traduceri depinde de browser.

**Mecanism**: `js/i18n.js` traduce „unități” de text (cheie = hash al textului românesc normalizat) din dicționarele `i18n/<cod>.js`, generate din `i18n/work/<cod>*.tsv` cu `node tools/i18n-build.mjs [coduri] [--ready]` (validează caracterele, substituenții `{n}` și etichetele; `--ready` actualizează `READY`, `ARTL`, `ARTM`, `SOCL` și `SUG`). Inventarul `i18n/work/src.json` are numerotare înghețată; unitățile noi se adaugă doar la sfârșit, cu `node tools/i18n-append.mjs`. Pentru japoneză, coreeană și chineză există reguli tipografice proprii (CJK) în `css/style.css`.

**Fontul titlurilor** (`h1`/`h2` din `main`, clasa `.hb`): în toate limbile se folosește fontul pensulat Hiatus. Originalul are doar litere ASCII; literele accentuate ale celor 18 limbi cu alfabet latin sunt compuse din glifele lui de `tools/hiatus_extend.py` (intrare `fonts/Hiatus-ro.ttf`, ieșire `fonts/Hiatus.woff2`). Pentru scripturile pe care Hiatus nu le are, `tools/hb-fonts.py` pregătește fonturi libere (SIL OFL, din `@fontsource/*`) cât mai apropiate de stilul lui: chirilică — Caveat 700; greacă — Playpen Sans 500, înclinat; armeană — Noto Sans Armenian 600, înclinat (nu există font pensulat liber); idiș — Amatic SC 700; japoneză — Yuji Boku; coreeană — Nanum Brush Script; chineză — Zhi Mang Xing. Fonturile japoneze, coreene și chineze sunt tăiate pe caracterele din dicționare (A = titluri + kana, încărcat de obicei; B = restul, doar dacă un titlu are alte caractere); toate se descarcă numai dacă pagina conține caractere din scriptul lor (`unicode-range`). Licențe: `fonts/LICENSE-Hiatus.txt`, `fonts/LICENSE-hb-fonts.txt`.

**Teste**: aspect (depășiri orizontale, antet) — `node tools/i18n-layout.mjs fr,de,ja 320,390,1280 [url]`; interfață (meniu, căutare, subsol, bandă, postările sociale traduse din dicționar, traducere locală simulată cu un traducător fals) — `node tools/i18n-ui-test.mjs [url]` pe un site construit cu `node tools/prerender.mjs <dir>` și servit static.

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
