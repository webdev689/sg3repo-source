// Offline restore from a reviewed survey. Only read data. No script or path from that page is run.
// Usage: node tools/survey/juniperBuild.ts <saved R3 or R4.html> [meerkat.bin] [captures]
import { readFileSync, writeFileSync, existsSync } from 'node:fs';
import { join, resolve } from 'node:path';
import { build, type Rolldown } from 'vite';
import { createHash } from 'node:crypto';
import type { Assets } from './messages.ts';
const root = resolve(import.meta.dirname, '../..');
const local = (name: string) => join(import.meta.dirname, name);
const page = readFileSync(process.argv[2]!, 'utf8');
const data = page.split('const ASSETS=')[1]!.split(',WORKER=')[0]!;
const a = JSON.parse(data) as Assets;
const sha = (content: Buffer | string) => createHash('sha256').update(content).digest('hex');
const src = process.argv[3];
if (src && src !== '-') a.meerkat = readFileSync(src).toString('base64');
if (
  !a.meerkat ||
  sha(Buffer.from(a.meerkat, 'base64')) !== '1a28545fd4af5427d39746f0cb4ca6044ed222d967d19ff673fe3139299cc53e'
)
  throw Error('Meerkat exterior is missing or changed');
const wasm = join(root, 'target/operations/wasm32-unknown-unknown/release/mission_wasm.wasm');
a.mission = readFileSync(wasm).toString('base64');
if (
  !WebAssembly.Module.exports(new WebAssembly.Module(Buffer.from(a.mission, 'base64'))).some(
    (e) => e.name === 'survey_fight',
  )
)
  throw Error('Rebuild the operations WASM');
const media = process.argv[4];
if (media)
  for (let i = 0; i < 10; i++) {
    for (const prefix of ['juniper', 'reference']) {
      const key = prefix + i;
      const file = join(media, key + '.webp');
      if (existsSync(file)) (a.pictures ??= {})[key] = readFileSync(file).toString('base64');
    }
  }
async function bundle(name: string, format: 'es' | 'iife') {
  const result = await build({
    configFile: false,
    logLevel: 'warn',
    build: {
      write: false,
      target: 'es2023',
      lib: { entry: local(name), name: 'survey', formats: [format], fileName: name },
    },
  });
  return (result as [Rolldown.RolldownOutput])[0].output[0].code;
}
const worker = await bundle('worker.ts', 'iife');
const scripts = `const ASSETS=${JSON.stringify(a)},WORKER=${JSON.stringify(worker)},TERRAIN=${JSON.stringify(await bundle('terrainJob.ts', 'iife'))};
if(location.hash==='#atlas'){await (async()=>{${await bundle('page.ts', 'es')}
})()}else{await (async()=>{${await bundle('juniperPage.ts', 'es')}
})()}`;
const font = page.match(/@font-face\{font-family:\w+;src:url\(data:font\/woff2;base64,[\w+/=]+\)\}/g);
if (font?.length !== 3) throw Error('Missing survey type');
const text = readFileSync(local('index.html'), 'utf8')
  .replace('/*FONTS*/', () => font.join('\n'))
  .replace('/*APP*/', () => scripts.replace(/<\/script>/gi, '<\\/script>'))
  .replace('<body>', () => '<body>\n' + readFileSync(local('juniper.html'), 'utf8'))
  .replace('Light &amp; Materials R3', 'Juniper Crossing • R4')
  .replace(
    '<button id="deck">Views</button>',
    '<button id="deck">Views</button><button onclick="location.hash=String();location.reload()">Juniper R4</button>',
  )
  .replace(
    '<button id="openAtlas">',
    '<button id="returnJuniper" onclick="location.hash=String();location.reload()">Juniper R4</button><button id="openAtlas">',
  )
  .replace(
    '</head>',
    '<style>#review #openAtlas{margin-left:0}@media(max-width:520px){#review .mark span{display:none}#review .mark button{font-size:11px;padding:0 7px}}</style></head>',
  )
  .concat('\n', page.slice(page.lastIndexOf('</html>') + 7).trimStart());
writeFileSync(join(root, 'target/juniper.html'), text);
console.log(text.length, sha(text));
