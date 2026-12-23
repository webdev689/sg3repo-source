// `npm run survey`: builds the survey into one file that opens with no server, `target/survey.html`. The mission's
// WebAssembly is built apart from the game's, with the field's contacts in it (`--features operations`). The art comes
// from the staged builds, as `npm run dev` has it, and is held to its hash.
import { execFileSync } from 'node:child_process';
import { createHash } from 'node:crypto';
import { existsSync, readFileSync, writeFileSync } from 'node:fs';
import { join, resolve } from 'node:path';
import { build, type Rolldown } from 'vite';
import { pagesFor, type GunAtlas } from '../../client/src/mission/arms/firearmAtlas.ts';
import { provinces } from '../../client/src/mission/operations/provinces.ts';
import { ART, artAt, type ArtName } from '../../client/src/platform/art.ts';
import type { Assets } from './messages.ts';
import { planets } from './planets.ts';
import { sheet } from './sheets.ts';

const root = resolve(import.meta.dirname, '../..');
const here = (name: string) => join(root, 'tools/survey', name);
const staged = resolve(root, process.env['STARGRIM_REFERENCE'] ?? '../sg3-reference');

function art(name: ArtName): Buffer {
  const [from, hash] = ART[name],
    path = join(staged, from);
  if (!existsSync(path)) throw new Error(`${path} is not staged: run tools/stargrim/intake.py with --stage ${staged}`);
  const bytes = readFileSync(path);
  if (createHash('sha256').update(bytes).digest('hex') !== hash)
    throw new Error(`${name} is not the file its hash names`);
  return bytes;
}
async function bundle(name: string, format: 'es' | 'iife'): Promise<string> {
  const made = await build({
    configFile: false,
    logLevel: 'warn',
    build: {
      write: false,
      target: 'es2023',
      lib: { entry: here(name), formats: [format], name: 'survey', fileName: name },
    },
  });
  const [{ output }] = made as [Rolldown.RolldownOutput];
  return output[0].code;
}

const wasm = 'wasm32-unknown-unknown';
execFileSync(
  'cargo',
  [
    'build',
    '--locked',
    '--release',
    '--target',
    wasm,
    '--target-dir',
    'target/operations',
    '-p',
    'mission-wasm',
  ].concat(['--features', 'operations']),
  { cwd: root, stdio: 'inherit' },
);
execFileSync(process.execPath, ['--test', '--test-reporter=dot', here('damage.check.ts')], { stdio: 'inherit' });
const base64 = (bytes: Buffer) => bytes.toString('base64');
const faces = { Barlow: 'fonts/barlow', DM: 'fonts/dm-mono', Space: 'fonts/space-grotesk' } as const;
/** The game's gun files cut down to the one rifle the mission prototype holds, and its hands. */
function rifle(): Record<string, string> {
  const guns = JSON.parse(art('mission/arms/firearms').toString()) as GunAtlas,
    view = guns.views['Claret0']!,
    used = pagesFor(guns, view),
    arms = JSON.parse(art('mission/arms/armory').toString()) as { art: unknown[] };
  const atlases = guns.atlases.map((page, i) => (used.has(i) ? page : ''));
  const text = (table: unknown) => base64(Buffer.from(JSON.stringify(table)));
  return {
    [artAt('mission/arms/firearms')]: text({ ...guns, views: { Claret0: view }, atlases }),
    [artAt('mission/arms/armory')]: text({ ...arms, art: arms.art.map(() => []) }),
    [artAt('mission/arms/tone-2')]: '',
    [artAt('mission/arms/beacon')]: base64(art('mission/arms/beacon')),
    [artAt('mission/arms/clasp')]: base64(art('mission/arms/clasp')),
  };
}
/** What the pause menu's look, its soldiers and the galaxy map fetch. */
function menus(): Record<string, string> {
  const { worlds } = JSON.parse(art('mission/keel/chart-scenario').toString()) as { worlds: { id: string }[] },
    kept = provinces.map(({ id }) => worlds.findIndex((world) => world.id === id));
  const plain: ArtName[] = [
    ...(['pause/logo', 'pause/symbols', 'pause/items', 'pause/hangar', 'pause/starfarers'] as const),
    ...(['pause/faction-0', 'pause/faction-1', 'pause/faction-2', 'pause/faction-3'] as const),
    ...(['mission/menus/weapons', 'mission/utility/medpatch-icon', 'mission/keel/chart-scenario'] as const),
    ...(['mission/keel/chart-hud', 'mission/keel/chart-atlas'] as const),
  ];
  return {
    ...Object.fromEntries(plain.map((name) => [artAt(name), base64(art(name))])),
    [artAt('mission/keel/worlds')]: base64(planets(art('mission/keel/worlds'), kept)),
  };
}
const creatures = JSON.parse(art('mission/hostiles/data').toString()) as Parameters<typeof sheet>[2];
const assets: Assets = {
  mission: base64(readFileSync(join(root, 'target/operations', wasm, 'release/mission_wasm.wasm'))),
  herbarium: base64(art('mission/field/herbarium')),
  convoy: base64(art('mission/field/convoy')),
  creatures: {
    husk: sheet('husk', art('mission/hostiles/husk'), creatures),
    skitter: sheet('skitter', art('mission/hostiles/skitter'), creatures),
  },
  files: rifle(),
  faces: { DM: base64(art(faces.DM)), Space: base64(art(faces.Space)) },
  art: menus(),
};
const fonts = Object.entries(faces).map(
  ([face, name]) => `@font-face{font-family:${face};src:url(data:font/woff2;base64,${base64(art(name))})}`,
);
const licences = Object.values(faces).map((name) => art(`${name}-licence`).toString());
const [page, worker] = [await bundle('page.ts', 'es'), await bundle('worker.ts', 'iife')];
const script = `const ASSETS=${JSON.stringify(assets)},WORKER=${JSON.stringify(worker)};\n${page}`;
const html = readFileSync(here('index.html'), 'utf8')
  .replace('/*FONTS*/', () => fonts.join('\n'))
  .replace('/*APP*/', () => script.replace(/<\/script>/gi, '<\\/script>'))
  .concat('<!--\n', licences.join('\n').replaceAll('--', '- -'), '\n-->\n');
const out = join(root, 'target/survey.html');
writeFileSync(out, html);
console.log(`${out}: ${(html.length / 1e6).toFixed(1)} MB`);
