import assert from 'node:assert/strict';
import { registerHooks } from 'node:module';
import { test } from 'node:test';
import { artAt } from '../../platform/art.ts';

// The arms' tables and pictures, blank, and no gun or blade: only which hands are asked for, and when, is under test.
const seven = Array.from({ length: 7 }, () => []);
const armory = {
  clips: {},
  beacon: { poses: [], colors: seven, skin: [] },
  frag: { skin: [] },
  tones: seven.map(() => ''),
  art: seven,
};
const pen = {
  drawImage() {},
  putImageData() {},
  getImageData: (_x: number, _y: number, w: number, h: number) => ({ data: new Uint8ClampedArray(w * h * 4) }),
};
class Canvas {
  readonly getContext = () => ({ ...pen, canvas: this });
}
registerHooks({
  resolve(specifier, context, next) {
    if (specifier === './blade.ts' || specifier === './firearmAtlas.ts')
      return { url: 'data:text/javascript,export const loadBlade=()=>{},loadFirearms=()=>{}', shortCircuit: true };
    return next(specifier, context);
  },
});
const asked: string[] = [];
const broken = new Set<string>();
let give = () => {};
const tables = new Promise<void>((resolve) => (give = resolve));
Object.assign(globalThis, {
  OffscreenCanvas: Canvas,
  createImageBitmap: () => Promise.resolve({}),
  fetch: (url: string) => {
    asked.push(url);
    if (broken.has(url)) return Promise.reject(new TypeError('Failed to fetch'));
    if (!url.endsWith('.json')) return Promise.resolve(new Response(''));
    return tables.then(() => new Response(JSON.stringify(armory)));
  },
});
const sheets = await import('./sheets.ts');

test('the hands are asked for beside the tables that say how to cut them, not after', async () => {
  const hands = sheets.prepare(2);
  assert.ok(asked.includes(artAt('mission/arms/tone-2')));
  give();
  await hands;
  assert.equal(sheets.live?.tone, 2);
});

test('hands whose pictures failed are asked for again after a pause, by the draw that needs them', async (t) => {
  t.mock.method(console, 'warn', () => {});
  let now = 0;
  t.mock.method(performance, 'now', () => now);
  // The second try that follows a failure comes at once.
  t.mock.method(
    globalThis,
    'setTimeout',
    (then: () => void, wait: number) => void (wait < 10_000 && setImmediate(then)),
  );
  const hands = artAt('mission/arms/tone-4');
  const times = () => asked.filter((url) => url === hands).length;
  /** Ten seconds of a draw that asks for the hands each frame. */
  const draw = async () => {
    for (let frame = 0; frame < 600; frame++, now += 1000 / 60) await sheets.prepare(4).catch(() => {});
  };
  broken.add(hands);
  await draw();
  assert.equal(sheets.live?.tone, 2, 'the last hands stay while the network is down');
  assert.equal(times(), 4, 'two tries each five seconds, never one a frame');

  broken.delete(hands);
  await draw();
  assert.equal(sheets.live?.tone, 4);
  await draw();
  assert.equal(times(), 5, 'nothing more is asked for once they are in');
});
