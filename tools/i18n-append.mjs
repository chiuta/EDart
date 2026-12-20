// Adaugă la SFÂRȘITUL inventarului (fără a schimba numerotarea existentă) texte noi din i18n/work/append.json: [{ "t": "text românesc", "g": "#/ruta", "G": "interfata|catalog|pagini|legal" }]
// „t” = textul așa cum se afișează, cu numerele ca cifre (se normalizează: „50” → {0}). Dacă textul are etichete <n> sau marcaje {n}, intrarea poartă și „k” = cheia exactă
// (cum o scrie tools/i18n-new-units.mjs --write, care generează fișierul). „t” cu {n}/<n> fără „k” se refuză (normalizarea le-ar strica).
// Rulare: node tools/i18n-append.mjs [--dry-run]   — afișează numerele liniilor noi (de tradus în <cod>.<chunk>.tsv); cu --dry-run nu scrie nimic
import fs from 'node:fs'; import { createRequire } from 'node:module'; globalThis.self = globalThis;
import { keyOfEntry } from './i18n-lib.mjs';
const I = createRequire(import.meta.url)('../js/i18n.js');
const W = 'i18n/work', src = JSON.parse(fs.readFileSync(W + '/src.json', 'utf8')), add = JSON.parse(fs.readFileSync(W + '/append.json', 'utf8'));
const have = new Set(src.map(u => u.id)); const added = [];
for (const a of add) {
  const key = keyOfEntry(I, a), id = I.hk(key);
  if (have.has(id)) { console.log('există deja:', src.findIndex(u => u.id === id) + 1, '—', key.slice(0, 60)); continue; }
  if (!I.worth(key)) throw new Error('nu este „de tradus”: ' + key);
  src.push({ id, k: key, g: a.g || '?', G: a.G || 'interfata' }); have.add(id); added.push([src.length, key]);
}
if (!process.argv.includes('--dry-run')) {
  fs.writeFileSync(W + '/src.json', JSON.stringify(src));
  fs.writeFileSync(W + '/src.tsv', src.map((u, i) => (i + 1) + '\t' + u.k.replace(/\t/g, ' ')).join('\n') + '\n');
} else console.log('(--dry-run: nu s-a scris nimic)');
console.log('adăugate:', added.map(([n, k]) => n + ' «' + k.slice(0, 70) + '»').join('\n           '), '\ntotal unități:', src.length);
