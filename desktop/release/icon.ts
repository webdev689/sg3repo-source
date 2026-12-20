// Writes the app's icon, `out/resources/icon.png`, for the installers to make each platform's own from: the Stargrim S
// that marks the website and the Discord bot, as stargrim.com serves it from ChatGPT's website kit, so the app, the
// site and the bot wear one mark and no picture is kept in git. The file is held to its hash, so the icon changes only
// with this file.
import { createHash } from 'node:crypto';
import { mkdirSync, writeFileSync } from 'node:fs';
import path from 'node:path';

const ICON_URL = 'https://stargrim.com/art/Stargrim-S-Profile-1024.png';
const ICON_SHA256 = '9796f2a0fdaf6a1f39fa6eb7e27794a8a745c19784cdc595555db1f0e10d6265';

const answer = await fetch(ICON_URL);
if (!answer.ok) throw new Error(`${ICON_URL} answered ${answer.status}`);
const bytes = Buffer.from(await answer.arrayBuffer());
const hash = createHash('sha256').update(bytes).digest('hex');
if (hash !== ICON_SHA256) throw new Error(`${ICON_URL} is not the icon this app was made with (sha256 ${hash})`);
const out = path.join(import.meta.dirname, '..', 'out', 'resources', 'icon.png');
mkdirSync(path.dirname(out), { recursive: true });
writeFileSync(out, bytes);
console.log(`wrote ${path.relative(process.cwd(), out)}`);
