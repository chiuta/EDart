// Adaugă la SFÂRȘITUL inventarului (fără a schimba numerotarea existentă) texte noi din i18n/work/append.json: [{ "t": "text românesc", "g": "#/ruta", "G": "interfata|catalog|pagini|legal" }]
// Rulare: node tools/i18n-append.mjs   — afișează numerele liniilor noi (de tradus în <cod>.<chunk>.tsv)
import fs from 'node:fs'; import { createRequire } from 'node:module'; globalThis.self = globalThis;
const I = createRequire(import.meta.url)('../js/i18n.js');
const W = 'i18n/work', src = JSON.parse(fs.readFileSync(W + '/src.json', 'utf8')), add = JSON.parse(fs.readFileSync(W + '/append.json', 'utf8'));
const have = new Set(src.map(u => u.id)); const added = [];
for (const a of add) {
  const n = I.normText(a.t), id = I.hk(n.key);
  if (have.has(id)) { console.log('există deja:', src.findIndex(u => u.id === id) + 1, '—', n.key.slice(0, 60)); continue; }
  if (!I.worth(n.key)) throw new Error('nu este „de tradus”: ' + n.key);
  src.push({ id, k: n.key, g: a.g || '?', G: a.G || 'interfata' }); have.add(id); added.push([src.length, n.key]);
}
fs.writeFileSync(W + '/src.json', JSON.stringify(src));
fs.writeFileSync(W + '/src.tsv', src.map((u, i) => (i + 1) + '\t' + u.k.replace(/\t/g, ' ')).join('\n') + '\n');
console.log('adăugate:', added.map(([n, k]) => n + ' «' + k.slice(0, 70) + '»').join('\n           '), '\ntotal unități:', src.length);
