# Pagina „Confidențialitate, cookie-uri, termeni” și pagina „Calitate”: ce s-a schimbat și ce mai e de făcut

> **Atenție.** Textele de pe pagina Legal sunt o **propunere**, nu consultanță juridică. Autorul lor nu este jurist.
> Faptele despre site (ce stochează, ce cereri face, cum trimite mesajele) sunt **verificate în cod și în browser**
> (secțiunea 3). Interpretările de drept (temei legal, ePrivacy, drepturile consumatorilor) sunt **neverificate de un
> specialist** și sunt listate în secțiunea 4. Până la verificarea de un jurist, pagina nu trebuie prezentată ca „conformă”.

## 1. Ce s-a schimbat

| Fișier | Modificare |
|---|---|
| `js/data.js` | `site.seller` (nou, **gol**): datele de identificare ale operatorului/vânzătorului. `D.legNote()`: nota de traducere (un singur text, pentru toate limbile ≠ ro). `D.legalHtml(rec)`: tot conținutul paginii Legal, comun aplicației și prerandării. |
| `js/app.js` | `pageLegal()` folosește `D.legalHtml()`. `legNote()` afișează nota pe Legal și pe Calitate când limba ≠ ro. `pageQuality()`: patru rânduri corectate/adăugate (secțiunea 6). În `runQuality()`, **o singură linie** în afara zonei mele: „Date salvate local” (înainte: „N setări de aspect”, inexact, fiindcă se salvează și cererea de ofertă). |
| `tools/prerender.mjs` | Pagina statică `legal/` folosește același conținut și aceeași notă; `calitate/` primește nota (limbi ≠ ro). Titlul, descrierea, H1 și firimiturile paginii statice nu s-au schimbat. |
| `docs/legal.md` | Acest document. |

Vechiul `D.legal` (13 șiruri despre cookie-uri și termeni, la sfârșitul liniei mari din `js/data.js` cu media) a rămas neatins și **nu mai este folosit**; se poate șterge ulterior (nu l-am șters ca să evit conflicte la integrare).

Ce conține pagina acum (toate în română; traducerea în celelalte limbi se face central):

1. **Cine administrează site-ul** + blocul **Date de identificare** (apare doar cu câmpurile completate).
2. **Datele tale personale** (informare în stilul GDPR art. 13): pe scurt; mesaje și cereri de ofertă; stocare locală în browser (cheile `edart.*` reale); conținut de la alte site-uri (Facebook, Instagram, YouTube; doar la click); găzduire (GitHub Pages); drepturile tale și plângerea la ANSPDCP.
3. **Termeni de utilizare**: folosire gratuită, drept de autor (Legea nr. 8/1996), codul sub Apache-2.0, fără comenzi/plăți/contracte online, legea română.
4. **Litigii cu consumatorii**: ANPC SAL și lista entităților SAL din UE (fără platforma SOL, încheiată; secțiunea 5).

## 2. Ce TREBUIE să completeze proprietarul: `site.seller`

Unde: `js/data.js`, în obiectul `var site = {…}`, cheia `seller` (în jurul liniilor 148–152). Toate câmpurile sunt acum goale.

| Câmp | Ce se scrie | Apare pe pagină ca |
|---|---|---|
| `name` | denumirea/numele sub care funcționează site-ul sau activitatea, exact ca în actele de înregistrare | Denumire |
| `legalForm` | forma juridică (de exemplu PFA, SRL), doar dacă există | Forma juridică |
| `cui` | codul de identificare fiscală, exact ca în acte | CUI |
| `regCom` | numărul de înregistrare la Registrul Comerțului, doar dacă există | Nr. de înregistrare la Registrul Comerțului |
| `address` | sediul sau domiciliul/adresa de corespondență | Sediu |
| `phone` | telefon de contact | Telefon |
| `email` | e-mail, **doar dacă diferă** de `site.email` (altfel rămâne gol) | E-mail |

Reguli de comportament (testate):

- Se afișează **doar câmpurile completate** (spațiile goale nu contează). Dacă toate sunt goale, blocul „Date de identificare” lipsește.
- Valorile se afișează ca text (caracterele speciale HTML sunt neutralizate) și **nu se traduc**.
- Adresa de contact din pagină este `seller.email`, iar dacă lipsește, `site.email` (singura dată publică actuală, împreună cu numele artistului).
- După completare, paginile statice se refac la build (`tools/prerender.mjs`, rulat de workflow); în aplicație schimbarea se vede imediat.
- **Nu completa cu date aproximative sau inventate.** Ce nu se știe rămâne gol. Pagina nu ar trebui lăsată la nesfârșit fără identificare: dacă operatorul este un furnizor în sensul Legii nr. 365/2002, art. 5 cere afișarea acestor date (de confirmat de un jurist, secțiunea 4A).
- Cele 8 texte noi ale blocului (titlul și cele 7 etichete) intră la retraducerea centrală; valorile nu se traduc.

Exemplu de format (valori de completat cu cele reale):

```js
seller: { name: '…', legalForm: '…', cui: '…', regCom: '…', address: '…', phone: '…', email: '' }
```

## 3. Ce afirmă pagina și cum se verifică în cod

| Afirmație din pagină | Verificare |
|---|---|
| Nu folosește cookie-uri | `document.cookie` nu este scris nicăieri (doar citit în `runQuality`); răspunsurile GitHub Pages nu trimit `set-cookie`. |
| Fără statistici/urmărire; fără scripturi, fonturi, imagini de la alte site-uri | CSP din `index.html` și din paginile statice: `script-src 'self'`, `img-src 'self' data:`, `connect-src 'self'`. Test Playwright: 18 rute vizitate, **0 cereri externe**. Excepție semnalată în secțiunea 4G. |
| Formularele nu trimit date către site; mesajul pleacă din aplicația de e-mail a utilizatorului | `app.js`: formularul `#cform` și butonul `#mailCart` folosesc `location.href = 'mailto:…'`; CSP `form-action 'self'`. |
| Stocare locală: `lang, lgsug, theme, font, fs, motion, remote, auto, ssnd, cart, hide` | `load()`/`save()` din `app.js` (prefix `edart.`); `hide` doar în modul de editare. **`edart.cart` se scrie (`[]`) la fiecare încărcare**, de aceea pagina spune „câteva setări și alegeri”, nu „nimic nu se salvează până alegi”. |
| Inserările Facebook/Instagram/YouTube se încarcă la click | iframe-ul se creează doar din `data-fb`, `data-embed`, `data-yt` la click; CSP `frame-src` permite doar instagram.com, facebook.com, youtube-nocookie.com. Datele din „Din social”: 2106 postări, toate cu linkuri către rețele, fără încărcare automată. |
| Fără comenzi, plăți sau contracte online | `pageCart`/`cartText`: doar „Estimare orientativă; livrarea și eventualele personalizări se stabilesc cu artistul”, apoi `mailto:`. |
| Cod Apache-2.0; lucrările artistului nu fac parte din licență | `LICENSE` (Apache 2.0); README: „Conținutul artistic: © Eugen Demetercă.” |
| Găzduire pe GitHub Pages | `.github/workflows/pages.yml`, `CNAME`. |

## 4. Ce rămâne pentru un jurist (NEVERIFICAT; deliberat NESCRIS pe site ca fapt)

**A. Identificarea operatorului.** Legea nr. 365/2002 cere furnizorului de servicii ale societății informaționale să afișeze permanent: numele/denumirea, sediul, datele de contact (inclusiv e-mail), numărul de la Registrul Comerțului și codul fiscal. Aceste puncte sunt la **art. 5 alin. (1) lit. a–e** (verificat pe copii ale legii; sarcina inițială indica art. 7, care privește validitatea contractelor electronice). De stabilit: dacă operatorul este furnizor în sensul legii (persoană cu activitate economică sau persoană fizică) și ce se cere în fiecare caz. Literele f–j (autoritate de autorizare, profesii reglementate, **prețuri cu TVA, costuri de livrare**, alte informații) trebuie evaluate, fiindcă site-ul arată prețuri orientative.

**B. GDPR (informarea din art. 13).**
- Identitatea operatorului (art. 13 alin. (1) lit. a): lipsește până se completează `seller`.
- Temeiul legal: propus art. 6 alin. (1) lit. b sau lit. f; de confirmat.
- Perioada de păstrare: formulare generică („cât este necesar”); o durată concretă e o decizie a operatorului.
- Destinatari și persoane împuternicite: pagina numește doar GitHub (găzduire); furnizorul de e-mail al artistului nu e numit.
- Transferuri în afara UE (GitHub, Meta, Google, SUA): pagina nu indică mecanismul; declarația GitHub invocă Cadrul UE–SUA privind confidențialitatea datelor, dar participarea Meta/Google și starea actuală a cadrului nu au fost verificate.
- Inserările la click: dacă clickul ajunge ca informare/consimțământ și dacă operatorul poate fi operator asociat pentru datele colectate de furnizor (hotărârea CJUE C-40/17, Fashion ID, de verificat).
- Termenul de răspuns: „în general, o lună” (art. 12 alin. (3)); prelungirile nu sunt menționate.

**C. Stocare locală și ePrivacy.** Art. 4 alin. (5) din Legea nr. 506/2004 (stocarea de informații în echipamentul utilizatorului) a fost completat de Legea nr. 219/2026 (M.Of. 964/19.11.2026; după sursele secundare, în vigoare din 22.11.2026, cu termen de conformare de 120 de zile, adică 22.03.2027). Nu am putut confirma textul pe portalul oficial. De analizat: dacă cheile `edart.*` sunt „strict necesare”/cerute explicit de utilizator (setări alese vs. `edart.cart` scris la fiecare încărcare și `edart.lgsug`) și dacă e nevoie de informare sau de acord. Pagina descrie ce se stochează, **nu afirmă** că acordul nu e necesar.

**D. Termeni.**
- „fără înștiințare prealabilă” și „se aplică versiunea publicată aici”: de verificat pentru consumatori.
- „guvernate de legea română”: de verificat față de normele imperative de protecție a consumatorilor din alte state (Reg. (CE) 593/2008, art. 6).
- Drepturile de autor: formula „aparțin artistului, dacă nu este indicat altfel” acoperă și materialele terților (interviuri din presă, postări de pe rețele, eventual texte sau fotografii ale altora); de verificat titularii și mențiunile necesare. De confirmat și cine deține drepturile asupra codului (licența Apache-2.0).

**E. Dacă se vinde sau se vor adăuga comenzi online (NU este afirmat pe site).** Informații precontractuale (OUG nr. 34/2014, art. 6 alin. (1)); dreptul de retragere de 14 zile (art. 9 alin. (1)) și excepția pentru bunuri confecționate după specificațiile consumatorului sau personalizate (art. 16 alin. (1) lit. c): de stabilit dacă acoperă tricourile, cănile și printurile personalizate; livrare, plată, garanții (transpunerea Directivei (UE) 2019/771), reclamații, formular de retragere. OUG nr. 18/2026 (transpune Directivele (UE) 2023/2673 și 2024/825; după o sursă secundară, funcție digitală de retragere, interzicerea unor practici înșelătoare): relevantă doar dacă se adaugă comenzi online. Pagina spune doar ce se vede în cod: nu există comenzi, plăți sau contracte online, iar livrarea și personalizările se stabilesc cu artistul. Nu există nicio politică de livrare, retur, garanție sau plată.

**F. Litigii cu consumatorii** (decizia în secțiunea 5): de confirmat dacă rubrica e utilă fără vânzări online și dacă linkurile ANPC rămân valabile (ANPC a schimbat reperele în 2026).

**G. Alte observații tehnice cu implicații legale.**
- `edart-single.html` (publicat de workflow) nu are CSP, iar 3 postări din „Din social” (`igDHG6vxvMs-3`, `igDGvlVVvMwmo`, `igDEmejW7sIH7`) au în `js/social.js` câmpul `img` = adresă `instagram.com/p/…/media/`. În site cu CSP cererea e blocată; în varianta într-un singur fișier imaginea ar putea fi cerută de la Instagram. Soluții (în afara zonei mele): se elimină `img` din cele 3 înregistrări sau se adaugă CSP la `build-single.mjs`.
- Traducerea locală din „Din social” folosește API-ul Translator al browserului (textul nu pleacă de pe dispozitiv; browserul poate descărca un model de traducere). Pagina nu o menționează.

## 5. Litigii cu consumatorii: ce este în vigoare (verificat)

- **Platforma europeană SOL/ODR nu mai există.** Regulamentul (UE) 2024/3228, art. 1: Regulamentul (UE) nr. 524/2013 se abrogă de la 20 iulie 2025. Reclamațiile pe platformă s-au oprit la 20 martie 2025, iar platforma a fost închisă la 20 iulie 2025. Obligația comercianților de a pune link către SOL a dispărut odată cu abrogarea, deci **pagina nu o mai menționează**.
- **România:** ANPC are platforma SAL, `https://reclamatiisal.anpc.ro/` (meniul „Depune cerere SAL”). Potrivit presei (informat.ro), Ordinul ANPC nr. 270/2026 (19 mai 2026) a eliminat trimiterile la SOL și a integrat platforma. Pagina trimite la ea.
- **Alte state UE:** lista entităților SAL, `https://consumer-redress.ec.europa.eu/dispute-resolution-bodies`. Pagina nu trimite la adresa veche `anpc.gov.ro/categorie/1271/sal`, care mai apare în acea listă.

## 6. Pagina „Calitate”

- Înlocuit: „Fără dependențe la rulare, fără pas de construire…” era **fals** (workflow-ul rulează prerandarea și esbuild). Acum: „Fără biblioteci sau cadre la rulare; la fiecare publicare, site-ul se construiește automat (se generează paginile statice, iar JavaScript-ul și CSS-ul se micșorează)”.
- Accesibilitate: „linkul «Sari la conținut», navigare de la tastatură, temă cu contrast ridicat, dimensiune text reglabilă, citire cu voce; animațiile pot fi oprite, iar site-ul respectă setarea sistemului de reducere a mișcării”. **Dependență de agentul a11y:** în baza actuală afirmațiile sunt adevărate (linkul `.skip` din `index.html`, `prefers-reduced-motion` în CSS, iar valoarea implicită a opțiunii `motion` urmează setarea sistemului). Dacă lucrările a11y le schimbă, rândul trebuie recitit.
- Adăugat: rândul „Stocare locală” (doar alegerile utilizatorului, în browser, netrimise nicăieri, cu trimitere la Legal).
- Nota de traducere apare și aici (limbi ≠ ro).

## 7. Nota de traducere (limbi ≠ ro)

Un singur text în cod, `D.legNote()` din `js/data.js`, folosit de aplicație (`legNote()`), de prerandare și de ambele pagini (Legal, Calitate): „Traducere automată, fără revizuire de specialist; în caz de neconcordanță prevalează versiunea în limba română.” Textul este în română și nu trece prin dicționare, deci apare identic în toate limbile ≠ ro.

## 8. Texte noi pentru retraducere

Inventarul de unități (`__I18N_REC`): aplicație (`#/legal` + `#/calitate`) 181 → 224; pagini statice 610 → 656. **64 de texte noi în română**: 60 pe Legal (cu nota comună, plus 8 care apar doar când `seller` are date: „Date de identificare” și cele 7 etichete) și 4 pe Calitate. Cele 3 rânduri modificate din Calitate nu mai au traducerile vechi, iar cele 13 texte vechi din Legal nu mai sunt folosite. Numele cheilor `edart.*` sunt marcate netraductibile (`data-notr` și `translate="no"`).

## 9. Cum se verifică

```bash
bash tools/build-site.sh /tmp/legal-site          # construiește site-ul (dezvoltare; cu --prod, ca în producție)
(cd /tmp/legal-site && python3 -m http.server 8814)
node tools/i18n-ui-test.mjs http://127.0.0.1:8814/                # 166/166, 0 erori de consolă
node tools/i18n-test.mjs
node tools/i18n-layout.mjs fr,ja,yi 320,390,1280 http://127.0.0.1:8814/
```

Pe paginile `#/legal`, `#/calitate`, `/legal/`, `/calitate/` (ro, en, ja, yi; 320 și 1280 px): fără depășire orizontală, nota de traducere vizibilă în limbile ≠ ro, fără erori în consolă. Blocul „Date de identificare” a fost testat gol, parțial, complet și cu valori cu caractere speciale.

## 10. Surse consultate (decembrie 2026)

- Regulamentul (UE) 2024/3228 (abrogă 524/2013): <https://eur-lex.europa.eu/eli/reg/2024/3228/oj/eng/pdf>
- Comisia Europeană, mutarea site-ului SOL: <https://consumer-redress.ec.europa.eu/site-relocation_en>; rezumat Parlamentul European: <https://oeil.europarl.europa.eu/oeil/en/document-summary?id=1800145>
- Lista organismelor de soluționare alternativă: <https://consumer-redress.ec.europa.eu/dispute-resolution-bodies>
- ANPC, platforma SAL: <https://reclamatiisal.anpc.ro/>; Ordinul 270/2026 (presă): <https://informat.ro/actualitate/anpc-actualizeaza-regulile-pentru-solutionarea-alternativa-a-litigiilor-122026>
- Legea nr. 365/2002 privind comerțul electronic, art. 5: <https://legeaz.net/legea-365-2002-comertului-electronic/articolul-5-furnizarea-serviciilor-societatii-informationale> (și textul actualizat de pe engie.ro)
- OUG nr. 34/2014 (art. 6, 9, 16), text publicat de ANPC (`anpc.ro`)
- Legea nr. 219/2026 (cookie-uri), surse secundare: <https://startupcafe.ro/noile-reguli-pe-internetul-romanesc-un-avocat-explica-modificarile-aduse-de-legea-nr-219-2026-111683>; <https://www.mondaq.com/privacy-protection/1782518/upcoming-changes-to-romanian-cookie-consent-framework>
- OUG nr. 18/2026, sursă secundară: <https://e-juridic.manager.ro/articole/oug-182026-si-comertul-electronic-de-ce-documentele-legale-nu-mai-sunt-suficiente-pentru-a-evita-amenzile-anpc-30494.html>
- GDPR (Regulamentul (UE) 2016/679), art. 6, 12, 13, 15–22, 77
- ANSPDCP: <https://www.dataprotection.ro/>
- GitHub Docs, „What is GitHub Pages?” (adresa IP a vizitatorului este înregistrată din motive de securitate) și declarația de confidențialitate: <https://docs.github.com/en/site-policy/privacy-policies/github-general-privacy-statement>
- Politicile furnizorilor de inserări: <https://www.facebook.com/privacy/policy/> (Meta), <https://policies.google.com/privacy> (Google)

Nu s-au putut deschide direct: `anpc.ro` (pagina SAL), `legislatie.just.ro` și politica Meta (blocate pentru roboți); pentru ele s-au folosit rezultatele căutării și surse alternative. Ce nu a putut fi confirmat pe surse oficiale este marcat în secțiunea 4.
