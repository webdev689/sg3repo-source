// Measures what the player hears: each moment of moments.ts and each effect alone, played by the game's own sound code
// in headless Chromium (bench.ts), with the art the dev server serves from the staged builds, into figures.json: each
// one's peak, its loudness and, for a moment, its loudness each second. With a folder, an MP3 of each to hear.
//
//   STARGRIM_REFERENCE=<staged builds> node tools/sound/measure.ts [mp3 folder]
import { execFileSync } from 'node:child_process';
import { mkdirSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { format, resolveConfig } from 'prettier';
import { fingerprint } from './fingerprint.ts';
import { EFFECT_SECONDS, MOMENTS, TAKES } from './moments.ts';
import { openBench } from './openBench.ts';

const FIGURES = join(import.meta.dirname, 'figures.json');
const [mp3s] = process.argv.slice(2);

const { pages, close } = await openBench();
const page = pages[0]!;

const names = [...Object.keys(MOMENTS), 'effects'];
const measured: Record<string, unknown> = {};
for (const name of names) {
  const found = await page.evaluate<{ peak: number; rms?: number }>(`bench.render(${JSON.stringify(name)})`);
  measured[name] = found;
  console.log(name, 'peak', found.peak, 'rms', found.rms ?? '');
  if (!mp3s) continue;
  mkdirSync(mp3s, { recursive: true });
  const seconds = MOMENTS[name]?.seconds ?? TAKES.length * EFFECT_SECONDS;
  const parts: Buffer[] = [];
  for (let from = 0; from < seconds; from += 20)
    parts.push(Buffer.from(await page.evaluate<string>(`bench.pcmOf(${from}, ${from + 20})`), 'base64'));
  const file = join(mp3s, `${name}.mp3`);
  execFileSync(
    'ffmpeg',
    ['-y', '-loglevel', 'error', '-f', 's16le', '-ar', '48000', '-ac', '2', '-i', 'pipe:0', '-b:a', '192k', file],
    { input: Buffer.concat(parts) },
  );
  console.log('wrote', file);
}
const loaded = await page.evaluate<string[]>('bench.loaded()');
await close();

const { effects, ...moments } = measured;
const figures = { fingerprint: fingerprint(loaded), art: loaded, moments, effects };
// Laid out as Prettier lays it out, so the format check takes a fresh measure as it is written.
const options = { ...(await resolveConfig(FIGURES)), filepath: FIGURES };
writeFileSync(FIGURES, await format(`${JSON.stringify(figures, null, 2)}\n`, options));
console.log('wrote', FIGURES);
