// Measures what the player hears: each moment of moments.ts and each effect alone, played by the game's own sound code
// in headless Chromium (bench.ts), with the art the dev server serves from the staged builds, into figures.json: each
// one's peak, its loudness and, for a moment, its loudness each second. With a folder, an MP3 of each to hear.
//
//   STARGRIM_REFERENCE=<staged builds> node tools/sound/measure.ts [mp3 folder]
import { execFileSync } from 'node:child_process';
import { mkdirSync, writeFileSync } from 'node:fs';
import { createRequire } from 'node:module';
import { join } from 'node:path';
import { format, resolveConfig } from 'prettier';
import { createServer } from 'vite';
import { fingerprint } from './fingerprint.ts';
import { EFFECT_SECONDS, EFFECTS, MOMENTS } from './moments.ts';

/** What the bench is driven with of Playwright, which the machine has and the game does not depend on. */
interface Route {
  fulfill(reply: { contentType: string; body: string }): Promise<void>;
}
interface Page {
  on(event: 'pageerror', heard: (error: Error) => void): void;
  route(url: string, answer: (route: Route) => Promise<void>): Promise<void>;
  goto(url: string): Promise<unknown>;
  waitForFunction(expression: string, argument?: unknown, options?: { timeout: number }): Promise<unknown>;
  evaluate<T>(expression: string): Promise<T>;
}
interface Playwright {
  chromium: { launch(): Promise<{ newPage(): Promise<Page>; close(): Promise<void> }> };
}

const ROOT = join(import.meta.dirname, '../..');
const FIGURES = join(import.meta.dirname, 'figures.json');
const [mp3s] = process.argv.slice(2);

const server = await createServer({ configFile: join(ROOT, 'vite.config.ts'), logLevel: 'warn' });
await server.listen();
const base = server.resolvedUrls?.local[0];
if (!base) throw Error('the dev server gave no address');
const { chromium } = createRequire(import.meta.url)('playwright') as Playwright;
const browser = await chromium.launch();
const page = await browser.newPage();
page.on('pageerror', (error) => console.error(error));
const bench = `${base}sound-bench/`;
await page.route(bench, (route) =>
  route.fulfill({
    contentType: 'text/html',
    body: `<script type="module" src="/@fs${ROOT}/tools/sound/bench.ts"></script>`,
  }),
);
await page.goto(bench);
await page.waitForFunction('globalThis.bench', undefined, { timeout: 60_000 });

const names = [...Object.keys(MOMENTS), 'effects'];
const measured: Record<string, unknown> = {};
for (const name of names) {
  const found = await page.evaluate<{ peak: number; rms?: number }>(`bench.render(${JSON.stringify(name)})`);
  measured[name] = found;
  console.log(name, 'peak', found.peak, 'rms', found.rms ?? '');
  if (!mp3s) continue;
  mkdirSync(mp3s, { recursive: true });
  const seconds = MOMENTS[name]?.seconds ?? EFFECTS.length * EFFECT_SECONDS;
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
await browser.close();
await server.close();

const { effects, ...moments } = measured;
const figures = { fingerprint: fingerprint(loaded), art: loaded, moments, effects };
// Laid out as Prettier lays it out, so the format check takes a fresh measure as it is written.
const options = { ...(await resolveConfig(FIGURES)), filepath: FIGURES };
writeFileSync(FIGURES, await format(`${JSON.stringify(figures, null, 2)}\n`, options));
console.log('wrote', FIGURES);
