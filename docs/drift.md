# Verificarea față de edart.ro („drift”)

Site-ul `edart.fediverse.ro` este o **copie statică** a lui `https://edart.ro` (portofoliul și magazinul lui Eugen Demetercă), cu prețurile și textele din `js/data.js` la 17 dec. 2026. Dacă artistul schimbă un preț, retrage o lucrare sau adaugă una nouă, copia ar afișa tăcut date vechi — conținut potențial înșelător. Verificarea de față **nu corectează nimic**: doar spune când originalul și copia nu mai coincid, ca proprietarul și artistul să decidă.

## Ce face

`tools/drift-check.mjs` citește **6 pagini publice** de pe edart.ro și le compară cu `js/data.js`:

| Pagină citită | Ce se verifică |
|---|---|
| `robots.txt` | permisiunile pentru paginile de mai jos (respectate) |
| pagina principală (`/`) | categoriile noi sau dispărute din grila „Portofoliu”; **reducerile** („5 produse = 5%”, „10 produse = 10%”) |
| `/portfolio/tablouri-serie-limitata/` | per lucrare: titlu, dimensiune, preț, **serie** (n/N) |
| `/portfolio/serie-deschisa/` | per lucrare: titlu, fiecare variantă (dimensiune → preț) |
| `/portfolio/fotografie/` | idem; plus **suplimentul pentru bumbac** (+30%, din text) |
| `/portfolio/calendare/` | titluri, variante (A3, A3 oversize, calendar mic) și prețuri |

Alegerea e minimul care dă titluri + prețuri + dimensiuni: pe edart.ro lucrările nu au pagini proprii, ci sunt imagini cu legendă („Titlu”- canvas 50 × 70 cm – serie 2/10 – 700 lei) pe pagina categoriei, deci nu e nevoie de nicio altă cerere.

Din copie se iau doar categoriile **active**: `cani-ceramica`, `cani-metal`, `tricouri` și `ceasuri` (lista `EDART_OFF` din `js/data.js`, dezactivate la cererea artistului) sunt ignorate, iar categoria „Cursuri” nu conține prețuri, deci nu se citește.

### Politețe față de edart.ro
- `User-Agent: EDart-drift-check/1.0 (+https://edart.fediverse.ro)`;
- cereri **una câte una**, cu pauză de **cel puțin 1 secundă** între ele (și cât cere `Crawl-delay`, dacă există);
- **cel mult 15 cereri** pe rulare (în mod normal sunt 6; plafonul include reîncercările și redirecționările);
- respectă `robots.txt`: o pagină interzisă nu se citește; dacă `robots.txt` dă eroare de server, nu se citește nimic;
- redirecționările se urmează doar în același domeniu (cel mult 2); o singură reîncercare după 429/502/503/504 sau eroare de rețea;
- nu trimite nimic către edart.ro (doar `GET`) și nu folosește cookie-uri.

## Cum se rulează

```
node tools/drift-check.mjs                  # raport în română; progresul merge pe stderr
node tools/drift-check.mjs --json           # JSON pe stdout (are și „raport_md”, gata de pus într-un issue)
node tools/drift-check.mjs --md raport.md   # scrie și raportul Markdown într-un fișier
```

Fără dependențe npm; merge cu orice Node recent (în CI: cel mai recent). Din spatele unui proxy: `NODE_USE_ENV_PROXY=1 node tools/drift-check.mjs`.

Alte opțiuni: `--data <fișier>` (alt `data.js`), `--known <fișier|none>` (lista diferențelor cunoscute), `--fixture <director>` (pagini salvate, fără rețea) și `--base <url>` (doar pentru teste, pe un server local; pauza de 1 s rămâne pentru orice alt server decât cel local).

### Teste

```
node --test tools/drift-test.mjs
```

Cele 21 de teste folosesc fragmente reduse din răspunsurile reale ale edart.ro (`tools/fixtures/drift/ok/`: doar titlul paginii, legendele cu titluri/dimensiuni/prețuri, grila de categorii, caseta de reduceri și fraza despre bumbac; conținutul aparține lui Eugen Demetercă și e folosit doar ca date de test), un instantaneu al datelor (`tools/fixtures/drift/data.js`, ca testele să nu depindă de prețurile curente) și un server local pentru partea de rețea (politețe, robots.txt, erori, redirecționări). Nu se face nicio cerere către edart.ro.

## Cum se interpretează

**Cod de ieșire**

| Cod | Sens |
|---|---|
| `0` | totul coincide (eventualele diferențe *cunoscute* sunt doar listate) |
| `1` | există diferențe noi, de revizuit de proprietar/artist |
| `2` | originalul nu a putut fi citit sau înțeles (rețea, `robots.txt`, HTTP ≠ 200, structură schimbată, legendă neînțeleasă). **Nu înseamnă „totul e bine”**; verificarea e incompletă |

Dacă s-au găsit și diferențe, și erori, codul este `1`, iar raportul are în plus secțiunea „Erori de citire” (`incomplet: true` în JSON). La o pagină care nu e cea așteptată, eroarea arată și **ce s-a primit de fapt** (cod HTTP, mărime, titlul paginii și începutul textului), de exemplu `[HTTP 200; 4231 octeți, text/html, titlu „Site în mentenanță”, text: „Revenim în curând”]` — așa se vede imediat dacă e o pagină de întreținere sau de blocare, nu o schimbare de structură.

**Tipuri de diferențe** (cele numărate la codul de ieșire)

| Tip | Înseamnă |
|---|---|
| `pret` | prețul unei variante diferă (sau legenda nu mai are preț) |
| `varianta` | o dimensiune/variantă a fost înlocuită (ex. 85 × 50 → 80 × 50 cm) |
| `optiune_noua` / `optiune_disparuta` | variantă adăugată / retrasă pe original |
| `serie` | seria n/N diferă (ex. 2/10 → 3/10; atenție: prețul crește odată cu seria) |
| `titlu` | titlul diferă (lucrarea e recunoscută după imagine sau prefix) |
| `nou` / `disparut` | lucrare nouă pe original / dispărută de pe original |
| `categorie_noua` / `categorie_disparuta` | categorie nouă în grila de pe pagina principală / pagină dispărută (404/410 confirmat de pagina principală) |
| `reducere` | reducerile din pagina principală diferă de `site.discounts` |
| `bumbac` | procentul pentru pânza de bumbac diferă de `site.cottonExtra` (sau nu mai apare în text) |

**Observații** (nu schimbă codul de ieșire): titluri care diferă doar prin diacritice sau majuscule (ex. „Vacanta” / „Vacanța”), legende fără preț ignorate, „5o lei” (litera o în loc de 0) citit ca 50 lei, prețuri scrise în text în afara legendelor (neverificate), intrări din `drift-known.json` care nu mai corespund nimic.

### Diferențe cunoscute — `tools/drift-known.json`
Unele diferențe sunt voite (de exemplu copia scrie corect „Capadocia”, iar originalul „Capadoccia”). Ca raportul și issue-ul să nu le repete la nesfârșit, se trec în `tools/drift-known.json`, în lista `cunoscute`: `tip`, `categorie`, `original`, `copie` (exact cum apar în raport; opțional `lucrare`, `camp`) și un `motiv`. Raportul le arată separat, dar nu le numără. Intrarea se potrivește pe **valorile** de pe ambele părți: dacă originalul se schimbă din nou, diferența reapare ca nouă. Ștergerea unei intrări o readuce printre diferențele noi. Raportul „Intrări gata de lipit” din issue generează intrările.

Lista conține acum două intrări de ortografie/denumire (titlul „Capadocia” și „Calendar mic de birou”), de confirmat cu artistul.

### Ce faci când apare un issue „Diferențe față de edart.ro”
1. Verifică cu artistul ce este corect.
2. Dacă originalul s-a schimbat: actualizează `js/data.js` (prețuri, titluri, lucrări) și, la nevoie, textele traduse. Nimic nu se modifică automat.
3. Dacă diferența e intenționată: adaug-o în `tools/drift-known.json`.
4. Issue-ul se închide singur la prima verificare fără diferențe noi (cu un comentariu).

## Verificarea programată (GitHub Actions)

`.github/workflows/drift.yml` rulează **luni la 05:41 UTC** și manual (Actions → „Drift edart.ro” → *Run workflow*), cu `permissions: contents: read, issues: write`, pe `ubuntu-26.04`, cu Node cel mai recent și acțiuni fixate la SHA de commit (`actions/checkout` v7.0.1, `actions/setup-node` v7.2.0; la actualizare: `git ls-remote --tags https://github.com/actions/checkout 'v7*'`). Rezultatul intră și în rezumatul rulării.

| Cod | Ce face workflow-ul |
|---|---|
| `1` | creează sau actualizează **un singur** issue deschis, cu eticheta `drift` și titlul „Diferențe față de edart.ro”; corpul = raportul |
| `0` | dacă există un issue de diferențe deschis, îl închide cu un comentariu |
| `2` | reîncearcă **o singură dată după 5 minute** (cel mult 12 cereri în total, tot una câte una); dacă tot nu reușește, creează sau comentează issue-ul separat „Verificarea față de edart.ro a eșuat” (eticheta `drift-eroare`); **nu închide nimic**. Când verificarea reușește din nou, îl închide el |

Etichetele `drift` și `drift-eroare` se creează singure. Dacă issue-ul de diferențe e închis de mână cât timp diferențele există, la rularea următoare se deschide unul nou — de aceea diferențele intenționate se trec în `drift-known.json`.

## Limite — ce NU detectează

- Doar paginile din tabelul de mai sus: **nu** se verifică pagina „Cursuri”, articolele, „Despre mine”, contactul (adresa de e-mail), textele lungi ale categoriilor, imaginile (poze schimbate sau retrase), stocul sau mențiuni de tip „epuizat”.
- Se citește doar ce e în **legendele** lucrărilor (titlu, dimensiune, preț, serie) și două reguli de preț (reduceri, bumbac). Un preț care apare în altă parte a paginii se semnalează doar ca observație; modificări ale materialului (canvas/hârtie) sau ale altor condiții nu se văd.
- Dacă artistul **schimbă forma legendelor sau tema** site-ului, verificarea dă cod 2 (nu „totul e bine”), dar parserul poate cere o adaptare (`citesteLegenda` / `citestePaginaCategorie`).
- O lucrare redenumită și cu altă imagine apare ca „nouă” + „dispărută”; una redenumită cu aceeași imagine apare ca „titlu diferit”.
- **Căni, tricouri, ceasuri** nu sunt verificate cât sunt dezactivate; la reactivare, parserul trebuie extins (legendele lor au alt format, iar la tricouri prețurile sunt într-o imagine).
- Verificarea rulează o dată pe săptămână: schimbările dintre două rulări nu se văd până la următoarea. GitHub oprește workflow-urile programate după 60 de zile fără activitate în depozit și le rulează doar de pe ramura implicită.
- Dacă edart.ro blochează adresele GitHub (WAF), rezultatul este cod 2, nu o falsă potrivire.

## Cum se dezactivează

- Temporar: *Actions → Drift edart.ro → ⋯ → Disable workflow*.
- Doar programarea (rămâne cea manuală): șterge blocul `schedule:` din `.github/workflows/drift.yml`.
- Definitiv: șterge `.github/workflows/drift.yml` (și, dacă vrei, `tools/drift-check.mjs`, `tools/drift-test.mjs`, `tools/drift-known.json`, `tools/fixtures/drift/`). Issue-urile deschise se închid de mână.
- O singură diferență care te deranjează: trece-o în `tools/drift-known.json`.
