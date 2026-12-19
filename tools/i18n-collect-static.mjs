// Colectează unitățile de text din paginile statice (română): node tools/i18n-collect-static.mjs → i18n/work/rec-static.json
import fs from 'node:fs'; import path from 'node:path'; import os from 'node:os'; import { execFileSync } from 'node:child_process';
const tmp = fs.mkdtempSync(path.join(os.tmpdir(), 'edart-static-')); fs.mkdirSync('i18n/work', { recursive: true });
execFileSync('node', ['tools/prerender.mjs', tmp], { stdio: ['ignore', 'inherit', 'inherit'], env: { ...process.env, EDART_REC: '1', I18N_REC_OUT: 'i18n/work/rec-static.json', EDART_LANGS: 'none' } });
const r = JSON.parse(fs.readFileSync('i18n/work/rec-static.json', 'utf8')); console.log('unități statice:', Object.keys(r.rec).length);
fs.rmSync(tmp, { recursive: true, force: true });
