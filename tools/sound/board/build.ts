// Builds the owner's sound board: cuts each option of options.json as the game's art is cut, fits it to its sound's
// place in the game's own mix (the level the ear hears as loud, how soon it hits), and bundles the page with every
// recording it plays, ready to publish from the folder.
//
//   STARGRIM_REFERENCE=<staged builds> node tools/sound/board/build.ts <Freesound's downloads> <page's folder>
import { execFileSync } from 'node:child_process';
import { globSync, mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join, resolve } from 'node:path';
import { format, resolveConfig } from 'prettier';
import { build } from 'vite';
import { ART, type ArtName } from '../../../client/src/platform/art.ts';
import { RECORDED, SOUNDS, type Take } from '../../../client/src/platform/soundSheet.ts';
import type { Heard } from '../heard.ts';
import { openBench } from '../openBench.ts';
import { servedAs, type Cut, type Offer, type Option } from './choices.ts';

const [downloads, out] = process.argv.slice(2);
if (!downloads || !out) throw Error('usage: node tools/sound/board/build.ts <downloads> <page folder>');
const ROOT = resolve(import.meta.dirname, '../../..');
const STAGED = resolve(process.env['STARGRIM_REFERENCE'] ?? join(ROOT, '../sg3-reference'));
/** Cuts a recording by the Freesound workflow's own `cut`, so an option is what the game would get. */
const FREESOUND = join(ROOT, 'tools/stargrim/freesound.py');
const CUT = `import json, pathlib, runpy, sys
tool, recipe, source, out = sys.argv[1:]
cut = runpy.run_path(tool)['cut']
pathlib.Path(out).write_bytes(cut(pathlib.Path(source).read_bytes(), json.loads(recipe)))`;
const LIST = join(import.meta.dirname, 'options.json');
/** What no scene of the board plays: the opening film's score. */
const LEFT_OUT = new Set<string>(['opening/score']);
/** The art that is sound: recordings, the mixes' lists and packs, and the packs of guns, falls and the Flicker. */
const PACKED = new Set(['mission/arms/cues', 'mission/aftermath/foley', 'mission/flicker/voice']);
const isSound = (name: string, from: string) =>
  /\.(?:mp3|ogg|wav|flac)$/.test(from) || /^(?:audio-v3|studio)\//.test(name) || PACKED.has(name);
/** Later than this a sound is off its moment, unless the sheet says so (tools/sound/figures.test.ts). */
const AT_ONCE = 0.15;
const cents = (value: number) => Math.round(value * 100) / 100;

const list = JSON.parse(readFileSync(LIST, 'utf8')) as { about: string; offers: (Offer & { options: Option[] })[] };
rmSync(out, { recursive: true, force: true });
mkdirSync(join(out, 'art'), { recursive: true });
mkdirSync(join(out, 'options'));

const { page, close } = await openBench();
for (const { kind, names, options } of list.offers) {
  if (kind === 'music') continue;
  const name = names[0]!;
  for (const [place, option] of options.entries()) {
    const { id, again, others = [] } = option;
    const takes = [option, ...others].map((take: Cut, index) => {
      const { freesound, cut, mono, gain, fade, pace } = take;
      // One the game has already is cut from the game's own file, already turned up as its cue asks.
      const source = again
        ? join(STAGED, ART[`freesound/${again}` as ArtName][0])
        : globSync(`${downloads}/*/${freesound}.mp3`)[0];
      if (!source) throw Error(`${id}: ${freesound} is in no download of ${downloads}`);
      const file = join(out, 'options', `${id}${index ? `.${index + 1}` : ''}.mp3`);
      const recipe = JSON.stringify({ cut, mono, gain: gain ?? 0, fade, pace });
      execFileSync('python3', ['-I', '-c', CUT, FREESOUND, recipe, source, file]);
      return readFileSync(file).toString('base64');
    });
    let set: Record<string, unknown> = { ...option.set, recording: id };
    if (kind === 'recorded') {
      const now = RECORDED[name as Take];
      const own = JSON.stringify(`freesound/${now.recording}`);
      const [was, made] = [
        await page.evaluate<Heard>(`bench.itself(${own})`),
        await page.evaluate<Heard & { seconds: number }>(`bench.itself('', ${JSON.stringify(takes[0])})`),
      ];
      set = { ...set, seconds: cents(made.seconds), level: cents(now.level + was.heard - made.heard) };
      console.log(id, set, `lasts ${made.lasts}`);
    } else {
      delete set['takes'];
      const fits: (Heard & { level: number })[] = [];
      for (const bytes of takes) {
        const asked = [name, bytes, set].map((each) => JSON.stringify(each)).join(', ');
        fits.push(await page.evaluate(`bench.fit(${asked})`));
      }
      delete set['hits'];
      const { level } = fits[0]!;
      const hits = Math.max(...fits.map((fit) => fit.hits));
      set = {
        ...set,
        level,
        ...(others.length && { takes: fits.map((fit) => cents(fit.level - level)) }),
        ...(hits > AT_ONCE && { hits: Math.ceil(hits * 20) / 20 }),
      };
      const most = SOUNDS[name]!.lasts ?? Infinity;
      const wanted = SOUNDS[name]!.heard!;
      for (const { hits, lasts, heard } of fits)
        console.log(
          id,
          `hits ${hits} lasts ${lasts} heard ${heard}`,
          lasts > most ? `TOO LONG: ${most}` : '',
          Math.abs(heard - wanted) > 1 ? `NOT AS LOUD: ${wanted}` : '',
        );
      console.log(id, set);
    }
    options[place] = { ...option, set };
  }
}
await close();
const layout = { ...(await resolveConfig(LIST)), filepath: LIST };
writeFileSync(LIST, await format(JSON.stringify(list), layout));

for (const [name, [from, hash]] of Object.entries(ART))
  if (isSound(name, from) && !LEFT_OUT.has(name)) {
    const file = servedAs(from, hash);
    const bytes = readFileSync(join(STAGED, from));
    writeFileSync(join(out, file), file.endsWith('.txt') ? bytes.toString('base64') : bytes);
  }
const made = mkdtempSync(join(tmpdir(), 'sound-board-'));
/** Names that stay, so a new version of the page replaces the last one's files. */
const NAMES = { entryFileNames: 'board.js', assetFileNames: 'board[extname]' };
await build({
  configFile: false,
  root: import.meta.dirname,
  base: './',
  logLevel: 'warn',
  build: { outDir: made, emptyOutDir: true, minify: false, modulePreload: false, rolldownOptions: { output: NAMES } },
});
execFileSync('cp', ['-R', `${made}/.`, out]);
rmSync(made, { recursive: true });
console.log('built', out);
