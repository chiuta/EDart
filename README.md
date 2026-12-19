# EDart — reimplementare a edart.ro

Site static modern pentru portofoliul și magazinul artistului **Eugen Demetercă (EDart)**, construit după modelul site-urilor `fan.fediverse.ro`, `cititin.fediverse.ro` și `vertij.chiuta.ro`.

## Ce conține
- Acasă animată (câmp de particule), bio, categorii, reduceri, articole, contact.
- Portofoliu pe 8 categorii (tablouri serie limitată/deschisă, fotografie, căni ceramice și metalice, tricouri, ceasuri, calendare) + pagina de cursuri IA.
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

## Limbi (27)
Site-ul se poate citi în 27 de limbi: română (originalul), engleză, franceză, italiană, spaniolă, portugheză, germană, maghiară, ucraineană, romani (rmy), turcă, tătară crimeeană (crh), rusă, sârbă (chirilică), slovacă, bulgară, croată, greacă, idiș (de la dreapta la stânga), cehă, poloneză, armeană, rusină, albaneză, macedoneană, esperanto și latină. Alegerea se face din meniu (pe mobil, rândul „Limba” din meniul ☰; pe desktop, butonul cu glob din antet) și se reține în browser; paginile statice au adrese proprii `/<cod>/…`, cu `hreflang`, `canonical` și `og:locale`.

Traducerile sunt făcute cu ajutorul IA, **fără verificare de către vorbitori nativi**; în selector, limbile cu încredere mai mică (romani, tătară crimeeană, idiș, rusină) au semnul ◐. Textul legal tradus are caracter informativ, iar versiunea în limba română prevalează. Articolele lungi (3 texte, ≈62 000 de caractere) sunt traduse doar în limbile din `ARTL` (`js/i18n.js`; la ultima actualizare: română, engleză, franceză, italiană, spaniolă, portugheză, germană, maghiară, ucraineană și rusă, fișiere `i18n/work/<cod>.a1…a6.tsv`); în celelalte 17 limbi textul articolelor rămâne în română, cu o notă. Textele postărilor din Facebook, Instagram și YouTube rămân în limba originală (română), fiind conținutul propriu al artistului.

Mecanism: `js/i18n.js` traduce „unități” de text (cheie = hash al textului românesc normalizat) din dicționarele `i18n/<cod>.js`, generate din `i18n/work/<cod>*.tsv` cu `node tools/i18n-build.mjs [coduri] [--ready]` (validează caracterele, substituenții `{n}` și etichetele). Inventarul `i18n/work/src.json` are numerotare înghețată; unitățile noi se adaugă doar la sfârșit, cu `node tools/i18n-append.mjs`. Teste de aspect: `node tools/i18n-layout.mjs fr,de 320,390,1280`.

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
