// The crawl check, `npm run crawl`: the game's own renderers draw a scene of each kind in a headless Chrome, the eye
// turning by an eighth of a pixel at a time (`scenes.ts`), and it fails where more of the picture pops than the scene
// is allowed, where nothing drew, or where Chrome refuses a shader of the client's (`shaders.ts`). Chrome draws with
// its software renderer, so it needs no graphics card and answers the same everywhere. The pictures and their pops are
// left in `target/crawl/`.
import { spawn } from 'node:child_process';
import { existsSync, mkdirSync, rmSync, writeFileSync } from 'node:fs';
import type { IncomingMessage } from 'node:http';
import { join, resolve } from 'node:path';
import { createServer, type Plugin } from 'vite';
import { shaders } from './shaders.ts';

/** Of each scene's pixels, the most in a hundred that may pop in one step. Read at the nearest pixel, or drawn without
 *  samples, each scene pops several times over its limit. */
const LIMITS: Readonly<Record<string, number>> = {
  'vessel: the passage': 0.02,
  'vessel: the bridge': 0.006,
  'vessel: the passage, ribbed': 0.02,
  'the wreck, and a figure in it': 0.25,
  'the switchgear bay, back at the pumps': 0.2,
  'the archive, back at Quarantine': 0.2,
  'the road': 0.05,
  'the road the Axis has crossed': 0.05,
  "a planet's yard": 0.05,
  "a planet's plants": 0.05,
  'a gravel road': 0.05,
  'a wet twin track': 0.05,
  'Sol Court': 0.15,
  'the galaxy chart': 0.05,
  'a person drawn over the scene': 0.05,
};
const MINUTES = 6;

const ROOT = resolve(import.meta.dirname, '../..');
const PICTURES = join(ROOT, 'target/crawl');

function chrome(): string {
  const places = [
    process.env['CHROME'],
    '/usr/bin/google-chrome',
    '/usr/bin/chromium',
    '/Applications/Google Chrome.app/Contents/MacOS/Google Chrome',
    'C:\\Program Files\\Google\\Chrome\\Application\\chrome.exe',
  ];
  const found = places.find((place) => place && existsSync(place));
  if (!found) throw new Error('The crawl check draws in Chrome and found none: name it in CHROME');
  return found;
}

async function body(request: IncomingMessage): Promise<Buffer<ArrayBuffer>> {
  const parts: Buffer[] = [];
  for await (const part of request) parts.push(part as Buffer);
  return Buffer.concat(parts);
}

/** The page the scenes run from, and where their answers arrive. */
function stage(crawled: (answer: FormData) => Promise<void>, done: (error: string) => void): Plugin {
  const worker = `/@fs/${join(ROOT, 'tools/crawl/scenes.ts').replaceAll('\\', '/').replace(/^\//, '')}`;
  return {
    name: 'stargrim-crawl',
    configureServer({ middlewares }) {
      middlewares.use('/crawl', (_request, response) => {
        response.setHeader('content-type', 'text/html');
        response.end(`<!doctype html><script type="module">
          const worker = new Worker(${JSON.stringify(worker)}, { type: 'module' });
          worker.onerror = (event) => fetch('/done', { method: 'POST', body: event.message || 'the scenes did not load' });
        </script>`);
      });
      middlewares.use('/shaders', (_request, response, next) => {
        shaders(ROOT).then((codes) => response.end(JSON.stringify(codes)), next);
      });
      middlewares.use('/crawled', (request, response, next) => {
        const headers = { 'content-type': request.headers['content-type'] ?? '' };
        body(request)
          .then((bytes) => new Response(bytes, { headers }).formData())
          .then(crawled)
          .then(() => response.end(), next);
      });
      middlewares.use('/done', (request, response, next) => {
        body(request).then((bytes) => {
          response.end();
          done(bytes.toString());
        }, next);
      });
    },
  };
}

async function main(): Promise<boolean> {
  mkdirSync(PICTURES, { recursive: true });
  const seen = new Set<string>();
  let steady = true;
  const crawled = async (answer: FormData) => {
    const scene = answer.get('scene') as string;
    const [popped, most] = [Number(answer.get('popped')), LIMITS[scene]];
    const blank = answer.get('blank') !== 'false';
    const within = !blank && most !== undefined && popped <= most;
    seen.add(scene);
    steady &&= within;
    console.log(
      blank
        ? `BLANK   ${scene}: nothing of it drew`
        : `${within ? 'steady' : 'CRAWLS'}  ${scene}: ${popped.toFixed(3)}% of it pops, ${most ?? 'no'}% allowed`,
    );
    const name = scene.replaceAll(/\W+/g, '-');
    for (const kind of ['first', 'jumps']) {
      const picture = answer.get(kind) as File;
      writeFileSync(join(PICTURES, `${name}-${kind}.png`), Buffer.from(await picture.arrayBuffer()));
    }
  };
  let done: (error: string) => void = () => undefined;
  const finished = new Promise<string>((settle) => (done = settle));
  const server = await createServer({
    configFile: join(ROOT, 'vite.config.ts'),
    cacheDir: join(ROOT, 'target/crawl/vite'),
    server: { port: 0, host: '127.0.0.1', fs: { allow: [ROOT] }, hmr: false, watch: null },
    logLevel: 'error',
    plugins: [stage(crawled, (error) => done(error))],
  });
  await server.listen();
  // Cleared before a run, not after: Chrome still writes there as it closes.
  const profile = join(PICTURES, 'chrome');
  rmSync(profile, { recursive: true, force: true });
  const browser = spawn(
    chrome(),
    [
      '--headless=new',
      '--no-sandbox',
      '--no-first-run',
      `--user-data-dir=${profile}`,
      '--enable-unsafe-webgpu',
      '--use-webgpu-adapter=swiftshader',
      '--enable-unsafe-swiftshader',
      new URL('/crawl', server.resolvedUrls!.local[0]).href,
    ],
    { stdio: 'ignore' },
  );
  browser.once('error', ({ message }) => done(`Chrome did not start: ${message}`));
  browser.once('exit', (code) => done(`Chrome stopped with ${code} before the scenes were done`));
  const late = setTimeout(() => done(`The scenes were not done in ${MINUTES} minutes`), MINUTES * 60_000);
  const error = await finished;
  clearTimeout(late);
  browser.removeAllListeners('exit');
  const gone = new Promise((settled) => browser.once('exit', settled));
  if (browser.exitCode === null && browser.kill()) await gone;
  await server.close();
  if (error) console.error(error);
  const missed = Object.keys(LIMITS).filter((scene) => !seen.has(scene));
  if (missed.length > 0) console.error(`not drawn: ${missed.join(', ')}`);
  return steady && !error && missed.length === 0;
}

process.exitCode = (await main()) ? 0 : 1;
