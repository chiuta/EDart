// Verifică, fără browser, că fiecare caracter din titlurile h1/h2 ale paginilor japoneze, coreene și chineze se află în subsetul MIC al fontului
// (fonts/hb-<ja|ko|zh>-a.woff2). Un singur caracter lipsă face ca browserul să descarce și subsetul mare „-b” (japoneză: ≈400 KB, chineză: ≈370 KB),
// adică prima pagină devine de două ori mai grea în aceste limbi.
//
// Rulare:  node tools/font-check.mjs [director_site=_site]      (site construit cu tools/build-site.sh)
// Remediere (după un text nou într-un titlu):  rebuild al site-ului, apoi
//   python3 tools/hb-fonts.py <director cu @fontsource/*> <site> --only-cjk --patch-css
// Verificarea se face pe paginile prerandate; titlurile care apar doar în stări dinamice (mod de editare, pagini negăsite) nu sunt acoperite.
import fs from 'node:fs';
import path from 'node:path';

const dir = process.argv[2] || '_site';
const cssFile = path.join(dir, 'css', 'style.css');
if (!fs.existsSync(cssFile)) { console.error('nu există ' + cssFile + ' — construiește întâi site-ul'); process.exit(2); }
const css = fs.readFileSync(cssFile, 'utf8');

function parseRanges(s) {
  return s.split(',').map(r => r.trim().replace(/^U\+/i, '')).filter(Boolean).map(r => { const [a, b] = r.split('-'); return [parseInt(a, 16), parseInt(b || a, 16)]; });
}
const inR = (cp, rs) => rs.some(([a, b]) => cp >= a && cp <= b);
const faces = {};   // { ja: {a: [...], b: [...]}, ... }
for (const m of css.matchAll(/@font-face\{[^}]*?src:url\([^)]*?fonts\/hb-(ja|ko|zh)-([ab])\.woff2\)[^}]*?unicode-range:([^;}]*)/g)) {
  (faces[m[1]] ||= {})[m[2]] = parseRanges(m[3]);
}
const LANGS = ['ja', 'ko', 'zh'];
for (const l of LANGS) if (!faces[l] || !faces[l].a || !faces[l].b) { console.error('lipsește regula @font-face hb-' + l + '-a/-b în css/style.css'); process.exit(2); }

const decode = s => s.replace(/&#x([0-9a-f]+);/gi, (_, h) => String.fromCodePoint(parseInt(h, 16))).replace(/&#(\d+);/g, (_, d) => String.fromCodePoint(+d))
  .replace(/&lt;/g, '<').replace(/&gt;/g, '>').replace(/&quot;/g, '"').replace(/&#39;|&apos;/g, "'").replace(/&nbsp;/g, '\u00a0').replace(/&amp;/g, '&');
function* htmlFiles(d) {
  for (const e of fs.readdirSync(d, { withFileTypes: true })) {
    const p = path.join(d, e.name);
    if (e.isDirectory()) yield* htmlFiles(p); else if (e.name.endsWith('.html')) yield p;
  }
}

let bad = 0, pages = 0, headings = 0;
for (const l of LANGS) {
  const root = path.join(dir, l);
  if (!fs.existsSync(root)) { console.error('nu există ' + root); bad++; continue; }
  const miss = new Map();   // caracter → primul titlu în care apare
  for (const f of htmlFiles(root)) {
    pages++;
    const s = fs.readFileSync(f, 'utf8');
    for (const m of s.matchAll(/<h([12])\b[^>]*>([\s\S]*?)<\/h\1>|<small>([\s\S]*?)<\/small>|<p class="kick">([\s\S]*?)<\/p>/g)) {
      const text = decode((m[2] ?? m[3] ?? m[4] ?? '').replace(/<[^>]+>/g, ''));
      headings++;
      for (const ch of text) {
        const cp = ch.codePointAt(0);
        if (inR(cp, faces[l].b) && !inR(cp, faces[l].a) && !miss.has(ch)) miss.set(ch, path.relative(dir, f) + ' «' + text.trim().slice(0, 50) + '»');
      }
    }
  }
  if (miss.size) {
    bad += miss.size;
    console.error('FAIL ' + l + ': ' + miss.size + ' caractere din titluri sunt doar în subsetul mare (-b): ' + [...miss.keys()].join(''));
    for (const [ch, where] of [...miss].slice(0, 8)) console.error('     ' + ch + ' U+' + ch.codePointAt(0).toString(16).toUpperCase() + '  ' + where);
  } else console.log('ok   ' + l + ': toate caracterele din titluri sunt în hb-' + l + '-a.woff2');
}
console.log(pages + ' pagini, ' + headings + ' titluri verificate');
if (bad) { console.error('Remediere: python3 tools/hb-fonts.py <director @fontsource> ' + dir + ' --only-cjk --patch-css'); process.exit(1); }
