/* Instantaneu al js/data.js (20 dec. 2026), doar câmpurile citite de tools/drift-check.mjs. Folosit de testele din tools/drift-test.mjs,
   ca testele să nu se strice când prețurile reale din js/data.js se schimbă legitim. Corespunde paginilor salvate din ok/.
   „categories_off” = categoriile dezactivate (EDART_OFF), păstrate aici doar pentru adresele lor de pe edart.ro. */
window.EDART = {
  site: {"discounts":[{"qty":5,"off":5},{"qty":10,"off":10}],"cottonExtra":0.3},
  categories: [
    {"id":"limitata","title":"Tablouri — serie limitată","short":"Serie limitată","kind":"print","orig":"https://edart.ro/portfolio/tablouri-serie-limitata/"},
    {"id":"deschisa","title":"Tablouri — serie deschisă","short":"Serie deschisă","kind":"print","orig":"https://edart.ro/portfolio/serie-deschisa/"},
    {"id":"foto","title":"Fotografie","short":"Fotografie","kind":"print","orig":"https://edart.ro/portfolio/fotografie/"},
    {"id":"calendare","title":"Calendare","short":"Calendare","kind":"simple","orig":"https://edart.ro/portfolio/calendare/"},
    {"id":"cursuri","title":"Cursuri / ateliere","short":"Cursuri","kind":"page","orig":"https://edart.ro/portfolio/cursuri/"}
  ],
  categories_off: [
    {"id":"cani-ceramica","orig":"https://edart.ro/portfolio/cani-ceramica/"},
    {"id":"cani-metal","orig":"https://edart.ro/portfolio/cani-metalice/"},
    {"id":"tricouri","orig":"https://edart.ro/portfolio/tricouri-bumbac/"},
    {"id":"ceasuri","orig":"https://edart.ro/portfolio/ceasuri-perete/"}
  ],
  items: [
    {"id":"i1","cat":"limitata","title":"Melting ballerina","img":"media/2025/01/Melting-ballerina.jpg","series":"2/10","options":[{"l":"70 × 70 cm · pânză sintetică · ex. 2/10","p":700}]},
    {"id":"i2","cat":"limitata","title":"Blue ballerina","img":"media/2025/01/Blue-ballerina.jpg","series":"3/50","options":[{"l":"50 × 70 cm · pânză sintetică · ex. 3/50","p":550}]},
    {"id":"i3","cat":"limitata","title":"Lines ballerina","img":"media/2025/01/Lines-ballerina.jpg","series":"1/10","options":[{"l":"70 × 100 cm · pânză sintetică · ex. 1/10","p":700}]},
    {"id":"i4","cat":"limitata","title":"Fractalia","img":"media/2025/01/Fractalia-cnv.jpg","series":"5/10","options":[{"l":"50 × 70 cm · pânză sintetică · ex. 5/10","p":700}]},
    {"id":"i5","cat":"limitata","title":"Fractal queen","img":"media/2025/01/Fractal-queen-cnv.jpg","series":"2/10","options":[{"l":"50 × 70 cm · pânză sintetică · ex. 2/10","p":600}]},
    {"id":"i6","cat":"limitata","title":"Fractalia 2","img":"media/2025/01/Fractalia2-cnv.jpg","series":"2/10","options":[{"l":"50 × 70 cm · pânză sintetică · ex. 2/10","p":600}]},
    {"id":"i7","cat":"limitata","title":"Diamonds woman","img":"media/2025/01/Diamonds-woman-canvas.jpg","series":"1/10","options":[{"l":"50 × 70 cm · pânză sintetică · ex. 1/10","p":550}]},
    {"id":"i8","cat":"limitata","title":"Golden stairs woman","img":"media/2025/01/Golden-stairs-woman-cnv.jpg","series":"2/10","options":[{"l":"50 × 70 cm · pânză sintetică · ex. 2/10","p":600}]},
    {"id":"i9","cat":"limitata","title":"Diamond woman","img":"media/2025/01/Diamond-woman-cnv.jpg","series":"2/10","options":[{"l":"50 × 70 cm · pânză sintetică · ex. 2/10","p":600}]},
    {"id":"i10","cat":"deschisa","title":"Geometric woman","img":"media/2025/01/Geometric-woman.jpg","options":[{"l":"20 × 30 cm (hârtie foto, ramă)","p":140},{"l":"30 × 40 cm (hârtie foto, ramă)","p":220},{"l":"Pânză 50 × 70 cm (sintetică)","p":360}]},
    {"id":"i11","cat":"deschisa","title":"Tree of life","img":"media/2025/01/Tree-of-life.jpg","options":[{"l":"20 × 30 cm (hârtie foto, ramă)","p":140},{"l":"30 × 40 cm (hârtie foto, ramă)","p":220},{"l":"Pânză 50 × 70 cm (sintetică)","p":360}]},
    {"id":"i12","cat":"deschisa","title":"Happyness cat","img":"media/2025/01/Happines-cat.jpg","options":[{"l":"20 × 30 cm (hârtie foto, ramă)","p":140},{"l":"30 × 40 cm (hârtie foto, ramă)","p":220},{"l":"Pânză 50 × 70 cm (sintetică)","p":360}]},
    {"id":"i13","cat":"deschisa","title":"Deco dancer","img":"media/2025/01/Deco-dancer.jpg","options":[{"l":"30 × 20 cm (hârtie foto, ramă)","p":140},{"l":"40 × 30 cm (hârtie foto, ramă)","p":220},{"l":"Pânză 70 × 50 cm (sintetică)","p":360}]},
    {"id":"i14","cat":"deschisa","title":"World tree","img":"media/2025/01/World-tree2.jpg","options":[{"l":"Pânză 85 × 50 cm (sintetică)","p":400}]},
    {"id":"i15","cat":"deschisa","title":"Windmills woman","img":"media/2025/01/Windmills-woman.jpg","options":[{"l":"20 × 30 cm (hârtie foto, ramă)","p":140},{"l":"30 × 40 cm (hârtie foto, ramă)","p":220},{"l":"Pânză 50 × 70 cm (sintetică)","p":360}]},
    {"id":"i16","cat":"deschisa","title":"Roses woman","img":"media/2025/01/Roses-woman.jpg","options":[{"l":"20 × 30 cm (hârtie foto, ramă)","p":140},{"l":"30 × 40 cm (hârtie foto, ramă)","p":220},{"l":"Pânză 50 × 70 cm (sintetică)","p":360}]},
    {"id":"i17","cat":"deschisa","title":"Flowers woman","img":"media/2025/01/Flowers-girl.jpg","options":[{"l":"20 × 30 cm (hârtie foto, ramă)","p":140},{"l":"30 × 40 cm (hârtie foto, ramă)","p":220},{"l":"Pânză 50 × 70 cm (sintetică)","p":360}]},
    {"id":"i18","cat":"deschisa","title":"Thoughts","img":"media/2025/01/Thoughts.jpg","options":[{"l":"20 × 30 cm (hârtie foto, ramă)","p":140},{"l":"30 × 40 cm (hârtie foto, ramă)","p":220},{"l":"Pânză 50 × 70 cm (sintetică)","p":360}]},
    {"id":"i19","cat":"foto","title":"Divinitate","img":"media/2025/02/Divinitate.jpg","options":[{"l":"20 × 30 cm (hârtie foto, ramă)","p":150},{"l":"30 × 40 cm (hârtie foto, ramă)","p":230},{"l":"Pânză 50 × 70 cm (sintetică)","p":370}]},
    {"id":"i20","cat":"foto","title":"Marea de nori","img":"media/2025/02/Marea-de-nori.jpg","options":[{"l":"20 × 30 cm (hârtie foto, ramă)","p":140},{"l":"30 × 40 cm (hârtie foto, ramă)","p":220},{"l":"Pânză 50 × 70 cm (sintetică)","p":360}]},
    {"id":"i21","cat":"foto","title":"Caiace pe Neajlov","img":"media/2025/02/Caiace-pe-Najlov.jpg","options":[{"l":"20 × 30 cm (hârtie foto, ramă)","p":140},{"l":"30 × 40 cm (hârtie foto, ramă)","p":220},{"l":"Pânză 50 × 70 cm (sintetică)","p":360}]},
    {"id":"i22","cat":"foto","title":"Răsărit în Capadocia","img":"media/2025/02/Rasarit-Capadoccia.jpg","options":[{"l":"20 × 30 cm (hârtie foto, ramă)","p":140},{"l":"30 × 40 cm (hârtie foto, ramă)","p":220},{"l":"Pânză 50 × 70 cm (sintetică)","p":360}]},
    {"id":"i23","cat":"foto","title":"Golful Kotor","img":"media/2025/02/Golful-Kotor.jpg","options":[{"l":"20 × 30 cm (hârtie foto, ramă)","p":140},{"l":"30 × 40 cm (hârtie foto, ramă)","p":220},{"l":"Pânză 50 × 70 cm (sintetică)","p":360}]},
    {"id":"i24","cat":"foto","title":"Moara de sare","img":"media/2025/02/Moara-de-sare.jpg","options":[{"l":"20 × 30 cm (hârtie foto, ramă)","p":140},{"l":"30 × 40 cm (hârtie foto, ramă)","p":220},{"l":"Pânză 50 × 70 cm (sintetică)","p":360}]},
    {"id":"i25","cat":"foto","title":"Roua de dimineață","img":"media/2025/02/Roua-de-dimineata.jpg","options":[{"l":"20 × 30 cm (hârtie foto, ramă)","p":140},{"l":"30 × 40 cm (hârtie foto, ramă)","p":220},{"l":"Pânză 50 × 70 cm (sintetică)","p":360}]},
    {"id":"i26","cat":"foto","title":"Vacanța","img":"media/2025/02/Vacanta.jpg","options":[{"l":"20 × 30 cm (hârtie foto, ramă)","p":140},{"l":"30 × 40 cm (hârtie foto, ramă)","p":220},{"l":"Pânză 50 × 70 cm (sintetică)","p":360}]},
    {"id":"i27","cat":"foto","title":"Vacanța te așteaptă","img":"media/2025/02/Vacanta-te-asteapta.jpg","options":[{"l":"20 × 30 cm (hârtie foto, ramă)","p":140},{"l":"30 × 40 cm (hârtie foto, ramă)","p":220},{"l":"Pânză 50 × 70 cm (sintetică)","p":360}]},
    {"id":"i56","cat":"calendare","title":"Calendar fenWOMENall — A3","img":"media/2025/02/Coperta-calendare.jpg","options":[{"l":"A3","p":50}]},
    {"id":"i57","cat":"calendare","title":"Calendar fenWOMENall — A3 oversize","img":"media/2025/02/Coperta-pagina-calendar.jpg","options":[{"l":"A3 oversize","p":55}]},
    {"id":"i58","cat":"calendare","title":"Calendar mic de birou","img":"media/2025/02/Calendar-mic-coperta-3-file.jpg","options":[{"l":"210 × 100 mm","p":25}]}
  ]
};
window.EDART_OFF = ["cani-ceramica","cani-metal","tricouri","ceasuri"];
