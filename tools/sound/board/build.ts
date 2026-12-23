// Builds the owner's sound board: cuts each option of options.json as the game's art is cut, fits it to its sound's
// place in the game's own mix (the level the ear hears as loud, how soon it hits), and bundles the page with every
// recording it plays, ready to publish from the folder.
//
//   STARGRIM_REFERENCE=<staged builds> node tools/sound/board/build.ts <Freesound's downloads> <page's folder>
import { execFile, execFileSync } from 'node:child_process';
import { globSync, mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { availableParallelism, tmpdir } from 'node:os';
import { join, resolve } from 'node:path';
import { promisify } from 'node:util';
import { format, resolveConfig } from 'prettier';
import { build } from 'vite';
import { ART, type ArtName } from '../../../client/src/platform/art.ts';
import { RECORDED, SOUNDS, type Take } from '../../../client/src/platform/soundSheet.ts';
import type { Heard } from '../heard.ts';
import { openBench, type Page } from '../openBench.ts';
import { servedAs, takesIn, type Offer, type Option } from './choices.ts';

const [downloads = '', out = ''] = process.argv.slice(2);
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
/** How a recording measures by itself. */
type Alone = Heard & { seconds: number; loudest: number };
/** The take of the repair tool each of its sounds stands in for: its start runs on in a loop. */
const TOOL: Readonly<Record<string, string>> = { 'utility.start': 'run', 'utility.stop': 'stop' };
/** Later than this a sound is off its moment, unless the sheet says so (tools/sound/figures.test.ts). */
const AT_ONCE = 0.15;
const run = promisify(execFile);
const cents = (value: number) => Math.round(value * 100) / 100;

const list = JSON.parse(readFileSync(LIST, 'utf8')) as { about: string; offers: (Offer & { options: Option[] })[] };
rmSync(out, { recursive: true, force: true });
mkdirSync(join(out, 'art'), { recursive: true });
mkdirSync(join(out, 'options'));

/** Cuts an option of the sound `name` into the page's folder and fits it on the bench of `page`. */
async function fitted(page: Page, kind: Offer['kind'], name: string, option: Option): Promise<Option> {
  const { id, again, others = [] } = option;
  const takes: string[] = [];
  for (const { cut: take, file: from } of takesIn(option)) {
    const { freesound, cut, mono, gain, fade, pace, loop } = take;
    // One the game has already is cut from the game's own file, already turned up as its cue asks.
    const source = again
      ? join(STAGED, ART[`freesound/${again}` as ArtName][0])
      : globSync(`${downloads}/*/${freesound}.mp3`)[0];
    if (!source) throw Error(`${id}: ${freesound} is in no download of ${downloads}`);
    const file = join(out, from);
    const recipe = JSON.stringify({ cut, mono, gain: gain ?? 0, fade, pace, loop });
    await run('python3', ['-I', '-c', CUT, FREESOUND, recipe, source, file]);
    takes.push(readFileSync(file).toString('base64'));
  }
  let set: Record<string, unknown> = { ...option.set, recording: id };
  const tool = name.startsWith('utility.');
  if (kind === 'recorded' || tool) {
    // The tool's own takes are the field utilities', and the game levels each by its loudest moment.
    const now = tool ? SOUNDS[name]! : RECORDED[name as Take];
    const [was, made] = (await Promise.all(
      [tool ? { file: 'mission/utility/' + TOOL[name] } : { take: name }, { bytes: takes[0] }].map((from) =>
        page.evaluate<Alone>(`bench.itself(${JSON.stringify(from)})`),
      ),
    )) as [Alone, Alone];
    const over = tool ? made.loudest - was.loudest : 0;
    const level = cents(now.level + was.heard - made.heard + over);
    set = tool ? { ...set, level } : { ...set, seconds: cents(made.seconds), level };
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
    const wanted = SOUNDS[name]!.heard ?? fits[0]!.heard;
    for (const { hits, lasts, heard } of fits)
      console.log(
        id,
        `hits ${hits} lasts ${lasts} heard ${heard}`,
        lasts > most ? `TOO LONG: ${most}` : '',
        Math.abs(heard - wanted) > 1 ? `NOT AS LOUD: ${wanted}` : '',
      );
    console.log(id, set);
  }
  return { ...option, set };
}

const { pages, close } = await openBench(availableParallelism());
const waiting = list.offers.flatMap(({ kind, names, options }) =>
  kind === 'music' ? [] : options.map((option, place) => ({ kind, name: names[0]!, option, options, place })),
);
await Promise.all(
  pages.map(async (page) => {
    for (let next = waiting.shift(); next; next = waiting.shift())
      next.options[next.place] = await fitted(page, next.kind, next.name, next.option);
  }),
);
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
