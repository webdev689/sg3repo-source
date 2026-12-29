// `npm run survey`: builds the survey into one file that opens with no server, `target/survey.html`. The mission's
// WebAssembly is built apart from the game's, with the field's contacts in it (`--features operations`). The art comes
// from the staged builds, as `npm run dev` has it, and is held to its hash.
import { stillKeys } from './reviewFrames.ts';
import { rifleSource } from './rifleSource.ts';
import { execFileSync } from 'node:child_process';
import { createHash } from 'node:crypto';
import { existsSync, readFileSync, writeFileSync } from 'node:fs';
import { join, resolve } from 'node:path';
import { build, type Rolldown } from 'vite';
import { ART, type ArtName } from '../../client/src/platform/art.ts';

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
execFileSync(process.execPath, ['--test', '--test-reporter=dot', here('damage.check.ts'), here('movement.check.ts')], {
  stdio: 'inherit',
});
const base64 = (bytes: Buffer) => bytes.toString('base64');
// Optional in-engine frames and the licensed review actors from a local light study.
const review = process.env['STARGRIM_LIGHT_REVIEW'];
const assets = {
  ...(review
    ? {
        pictures: Object.fromEntries(
          stillKeys.flatMap((key) => {
            const picture = join(review, key + '.webp');
            return existsSync(picture) ? [[key, base64(readFileSync(picture))]] : [];
          }),
        ),
        ...(existsSync(join(review, 'actors.png')) ? { actors: base64(readFileSync(join(review, 'actors.png'))) } : {}),
        ...(existsSync(join(review, 'grip.png')) ? { grip: base64(readFileSync(join(review, 'grip.png'))) } : {}),
      }
    : {}),
  mission: base64(readFileSync(join(root, 'target/operations', wasm, 'release/mission_wasm.wasm'))),
  understory: base64(art('mission/field/understory')),
  study: process.argv.includes('--flora'),
  trees: base64(art('mission/field/trees')),
  herbarium: base64(art('mission/field/herbarium')),
  convoy: base64(art('mission/field/convoy')),
  firearms: rifleSource(staged),
  panther: base64(art('mission/field/panther')),
  armour: base64(art('mission/field/armour')),
  cabin: base64(art('mission/field/panther-cabin')),
  crew: base64(art('mission/field/panther-crew')),
  speed: base64(art('mission/field/panther-speed')),
  wheel: [base64(art('mission/field/wheel-skin')), base64(art('mission/arms/hands'))],
};
const faces = { Barlow: 'fonts/barlow', DM: 'fonts/dm-mono', Space: 'fonts/space-grotesk' } as const;
const fonts = Object.entries(faces).map(
  ([face, name]) => `@font-face{font-family:${face};src:url(data:font/woff2;base64,${base64(art(name))})}`,
);
const licences = Object.values(faces).map((name) => art(`${name}-licence`).toString());
const page = await bundle('page.ts', 'es');
const worker = await bundle('worker.ts', 'iife');
const terrain = await bundle('terrainJob.ts', 'iife');
const script = `const ASSETS=${JSON.stringify(assets)},WORKER=${JSON.stringify(worker)},TERRAIN=${JSON.stringify(terrain)};\n${page}`;
const html = readFileSync(here('index.html'), 'utf8')
  .replace('/*FONTS*/', () => fonts.join('\n'))
  .replace('/*APP*/', () => script.replace(/<\/script>/gi, '<\\/script>'))
  .concat('<!--\n', licences.join('\n').replaceAll('--', '- -'), '\n-->\n');
const out = join(root, 'target/survey.html');
writeFileSync(out, html);
console.log(`${out}: ${(html.length / 1e6).toFixed(1)} MB`);
