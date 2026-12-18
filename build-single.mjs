// Generează dist/edart-single.html: tot site-ul (CSS, JS, date, favicon) într-un singur fișier.
// Imaginile rămân externe (edart.ro), iar coperțile generate funcționează și offline.
import { readFile, writeFile, mkdir } from 'node:fs/promises';

const read = (p) => readFile(new URL(p, import.meta.url), 'utf8');
let html = await read('./index.html');
const css = await read('./css/style.css');
const data = await read('./js/data.js');
const arts = await read('./js/articles.js').catch(() => '');
const app = await read('./js/app.js');
const social = await read('./js/social.js');
const fav = (await read('./favicon.svg')).trim();
const icon96 = (await readFile(new URL('./icon-96.png', import.meta.url))).toString('base64');

html = html
  .replace(/<link rel="(icon|shortcut icon|apple-touch-icon|manifest)" href="(?!data:)[^"]*"[^>]*>\n?/g, (m) => m.includes('favicon.svg') ? m : '')
  .replace('src="icon-96.png"', () => `src="data:image/png;base64,${icon96}"`)
  .replace(/<meta http-equiv="Content-Security-Policy"[^>]*>\n?/, '')
  .replace(/<link rel="preload"[^>]*>\n?/, '').replace('<link rel="stylesheet" href="css/style.css">', () => `<style>\n${css}\n</style>`)
  .replace('<link rel="icon" href="favicon.svg" type="image/svg+xml">', () => `<link rel="icon" href="data:image/svg+xml;base64,${Buffer.from(fav).toString('base64')}">`)
  .replace('<script src="js/data.js" defer></script>', () => `<script>\n${data}\n</script>`)
  .replace('<!--lazy-scripts-->', () => (arts ? `<script>\n${arts}\n</script>\n` : '') + `<script>\n${social}\n</script>`)
  .replace('<script src="js/app.js" defer></script>', () => `<script>\n${app}\n</script>`);

await mkdir(new URL('./dist/', import.meta.url), { recursive: true });
await writeFile(new URL('./dist/edart-single.html', import.meta.url), html);
console.log('dist/edart-single.html', (html.length / 1024).toFixed(1), 'KB');
