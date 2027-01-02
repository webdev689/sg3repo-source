// Measures what the player hears: each moment of moments.ts and each effect alone, played by the game's own sound code
// in headless Chromium (bench.ts), with the art the dev server serves from the staged builds, into figures.json: each
// one's peak, its loudness and, for a moment, its loudness each second. With a folder, an MP3 of each to hear.
//
//   STARGRIM_REFERENCE=<staged builds> node tools/sound/measure.ts [mp3 folder]
import { spawn } from 'node:child_process';
import { once } from 'node:events';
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

// Keep at most eight effects for the optional reel. A full stereo float reel exceeds 1.4 GiB
// before even one frame has reached the encoder.
async function measure(name: string) {
  if (mp3s) mkdirSync(mp3s, { recursive: true });
  const encoder = mp3s
    ? spawn(
        'ffmpeg',
        [
          '-y',
          '-loglevel',
          'error',
          '-f',
          's16le',
          '-ar',
          '48000',
          '-ac',
          '2',
          '-i',
          'pipe:0',
          '-b:a',
          '192k',
          join(mp3s, name + '.mp3'),
        ],
        { stdio: ['pipe', 'ignore', 'inherit'] },
      )
    : undefined;
  const done = encoder && once(encoder, 'close');
  const reel = name === 'effects';
  const total = reel ? TAKES.length : 1;
  const each: Record<string, unknown> = {};
  let peak = -120;
  try {
    for (let start = 0; start < total; start += 8) {
      const count = Math.min(8, total - start);
      const found = await page.evaluate<{ peak: number; rms?: number; each?: Record<string, unknown> }>(
        `bench.render(${JSON.stringify(name)},${start},${count},${!!encoder})`,
      );
      const seconds = reel ? count * EFFECT_SECONDS : MOMENTS[name]!.seconds;
      if (encoder)
        for (let from = 0; from < seconds; from += 10) {
          const bytes = Buffer.from(await page.evaluate<string>(`bench.pcmOf(${from},${from + 10})`), 'base64');
          if (!encoder.stdin.write(bytes)) await once(encoder.stdin, 'drain');
        }
      if (!reel) return found;
      if (!found.each || Object.keys(found.each).length !== count) throw Error('Incomplete effects batch');
      for (const [key, value] of Object.entries(found.each)) each[key] = value;
      peak = Math.max(peak, found.peak);
    }
    return { peak, each };
  } finally {
    encoder?.stdin.end();
    if (done && (await done)[0] !== 0) throw Error('Cannot encode ' + name);
  }
}

const measured: Record<string, unknown> = {};
for (const name of [...Object.keys(MOMENTS), 'effects']) {
  const found = await measure(name);
  measured[name] = found;
  console.log(name, 'peak', found.peak, 'rms', 'rms' in found ? found.rms : '');
}
const loaded = await page.evaluate<string[]>('bench.loaded()');
await close();

const { effects, ...moments } = measured;
const figures = { fingerprint: fingerprint(loaded), art: loaded, moments, effects };
// Laid out as Prettier lays it out, so the format check takes a fresh measure as it is written.
const options = { ...(await resolveConfig(FIGURES)), filepath: FIGURES };
writeFileSync(FIGURES, await format(`${JSON.stringify(figures, null, 2)}\n`, options));
console.log('wrote', FIGURES);
