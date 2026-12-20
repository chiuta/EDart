// Generează dist/edart-single.html: tot site-ul (CSS, JS, date, dicționare, favicon) într-un singur fișier.
// Se încorporează și ce se vede la prima deschidere: portretul, sigla și fonturile mici (latin, chirilic, grecesc, armean, ebraic).
// Imaginile catalogului (≈ 200 MB) rămân fișiere externe `media/…`: dacă folderul `media/` se află lângă fișier se văd imaginile reale,
// altfel apar coperțile generate (funcționează și offline). Fonturile japoneze, coreene și chineze (≈ 1 MB) rămân externe: în lipsă, font de rezervă.
import { readFile, writeFile, mkdir, readdir } from 'node:fs/promises';
import { readFileSync } from 'node:fs';

const read = (p) => readFile(new URL(p, import.meta.url), 'utf8');
const b64 = (p) => readFileSync(new URL(p, import.meta.url)).toString('base64');
let html = await read('./index.html');
/* fonturile mici (nu cele CJK) intră în CSS ca date: url(../fonts/<nume>.woff2) → url(data:font/woff2;base64,…) */
const css = (await read('./css/style.css')).replace(/url\(\.\.\/fonts\/(Hiatus-core|Hiatus|hb-cyr-ext|hb-cyr|hb-el|hb-hy|hb-he)\.woff2\)/g, (m, n) => `url(data:font/woff2;base64,${b64('./fonts/' + n + '.woff2')})`);
const data = await read('./js/data.js');
const arts = await read('./js/articles.js').catch(() => '');
/* portretul și sigla din prima pagină (≈ 70 KB) → date încorporate */
const IMG = { 'media/portret.webp': 'data:image/webp;base64,' + b64('./media/portret.webp'), 'media/logo-320.webp': 'data:image/webp;base64,' + b64('./media/logo-320.webp') };
const app = (await read('./js/app.js')).replace(/media\/(?:portret|logo-320)\.webp/g, (m) => IMG[m]);
const i18n = await read('./js/i18n.js');
/* preîncărcarea portretului din pre.js nu are rost când el e deja încorporat */
const pre = (await read('./js/pre.js')).replace("if(home){var l=d.createElement('link');l.rel='preload';l.as='image';l.href='media/portret.webp';l.setAttribute('fetchpriority','high');d.head.appendChild(l)}", '');
const hidden = await read('./js/hidden.js').catch(() => '');
/* dicționarele de traducere, încorporate ca JSON inert (se citesc doar când se alege limba) */
const READY = (/var READY = \[([^\]]*)\]/.exec(i18n)[1].match(/[a-z]+/g) || []).filter((c) => c !== 'ro');
let dicts = '';
for (const c of READY) { const j = await read('./i18n/' + c + '.js').catch(() => ''); const m = /=\s*(\{[\s\S]*\});\s*$/.exec(j.trim()); if (m) dicts += `<script type="application/json" id="i18n-${c}">${m[1].replace(/</g, '\\u003c')}</script>\n`; }
const social = await read('./js/social.js');
const fav = (await read('./favicon.svg')).trim();
const icon96 = (await readFile(new URL('./icon-96.png', import.meta.url))).toString('base64');

html = html
  .replace(/<link rel="(icon|shortcut icon|apple-touch-icon|manifest)" href="(?!data:)[^"]*"[^>]*>\n?/g, (m) => m.includes('favicon.svg') ? m : '')
  .replace('src="icon-96.png"', () => `src="data:image/png;base64,${icon96}"`)
  .replace(/<meta http-equiv="Content-Security-Policy"[^>]*>\n?/, '')
  .replace(/<meta name="robots" content="[^"]*">/, '<meta name="robots" content="noindex, follow">') /* varianta într-un singur fișier nu se indexează (dublează site-ul); fără canonical, ca să nu se amestece semnale cu noindex */
  .replace(/<link rel="canonical"[^>]*>\n?/, '')
  .replace(/<link rel="preload"[^>]*>\n?/, '').replace('<link rel="stylesheet" href="css/style.css">', () => `<style>\n${css}\n</style>`)
  .replace('<link rel="icon" href="favicon.svg" type="image/svg+xml">', () => `<link rel="icon" href="data:image/svg+xml;base64,${Buffer.from(fav).toString('base64')}">`)
  .replace('<script src="js/pre.js"></script>', () => `<script>\n${pre}\n</script>`)
  .replace('<script src="js/i18n.js" defer></script>', () => `${dicts}<script>\n${i18n}\n</script>`)
  .replace('<script src="js/hidden.js" defer></script>', () => (hidden ? `<script>\n${hidden}\n</script>` : ''))
  .replace('<script src="js/data.js" defer></script>', () => `<script>\n${data}\n</script>`)
  .replace('<!--lazy-scripts-->', () => (arts ? `<script>\n${arts}\n</script>\n` : '') + `<script>\n${social}\n</script>`)
  .replace('<script src="js/app.js" defer></script>', () => `<script>\n${app}\n</script>`);

await mkdir(new URL('./dist/', import.meta.url), { recursive: true });
await writeFile(new URL('./dist/edart-single.html', import.meta.url), html);
console.log('dist/edart-single.html', (html.length / 1024).toFixed(1), 'KB');
