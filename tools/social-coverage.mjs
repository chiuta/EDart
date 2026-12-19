// Acoperirea traducerii postărilor sociale: pentru fiecare limbă cu dicționar (i18n/social/<cod>.json),
// câte postări și câte fraze sunt traduse și câte rămân în original (fraze omise la traducere sau fără model).
// Rulare: node tools/social-coverage.mjs [coduri,separate,prin,virgulă]   (implicit: toate dicționarele din i18n/social/)
import fs from 'node:fs'; import vm from 'node:vm'; import { createRequire } from 'node:module';
const req = createRequire(import.meta.url), SOCTR = req('../js/soctr.js');
const R = f => new URL('../' + f, import.meta.url);
const lang = JSON.parse(fs.readFileSync(R('i18n/work/social-units.lang.json'), 'utf8')); // cheie unitate → limba sursă detectată
const sb = { window: {} }; vm.createContext(sb); vm.runInContext(fs.readFileSync(R('js/social.js'), 'utf8'), sb);
const posts = (sb.window.EDART_SOCIAL.items || []).map(x => String(x.text || '').trim()).filter(t => t && !SOCTR.SKIP.test(t));
const codes = (process.argv[2] ? process.argv[2].split(',') : fs.readdirSync(R('i18n/social')).filter(f => /\.json$/.test(f)).map(f => f.replace('.json', ''))).sort();
const pc = (a, b) => (100 * a / (b || 1)).toFixed(1) + '%';
for (const c of codes) {
  const dict = JSON.parse(fs.readFileSync(R('i18n/social/' + c + '.json'), 'utf8'));
  let full = 0, part = 0, none = 0, srcL = 0, uTr = 0, uLeft = 0, uOwn = 0;
  for (const t of posts) {
    const us = SOCTR.units(t); let left = 0, tr = 0;
    for (const u of us) { const k = SOCTR.key(u), l = lang[k]; if (l === c) uOwn++; else if (k in dict) { tr++; uTr++; } else { left++; uLeft++; } }
    if (!us.length || (!left && !tr)) srcL++; else if (!left) full++; else if (tr) part++; else none++;
  }
  console.log(c.padEnd(4), 'postări', posts.length + ':', 'integral în ' + c + ' ' + (full + srcL) + ' (' + pc(full + srcL, posts.length) + ')', '· parțial ' + part, '· netradus ' + none, '|| fraze: traduse ' + uTr + ', deja în ' + c + ' ' + uOwn + ', rămase în original ' + uLeft + ' (' + pc(uLeft, uTr + uLeft) + ')');
}
