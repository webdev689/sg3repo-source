import assert from 'node:assert/strict';
import { test } from 'node:test';
import { ArtNotLoaded } from '../../platform/fetchArt.ts';

const pen = new Proxy({}, { get: () => () => ({ data: new Uint8ClampedArray(4) }), set: () => true });
globalThis.OffscreenCanvas = class {
  readonly getContext = () => pen;
} as unknown as typeof OffscreenCanvas;
globalThis.createImageBitmap = () => Promise.reject(new Error('no pictures here'));

test('Raum is fetched as it is first asked for, and again after a failure', async (t) => {
  const asked: string[] = [];
  t.mock.method(globalThis, 'fetch', (url: string) => {
    asked.push(url);
    return Promise.reject(new TypeError('Failed to fetch'));
  });
  t.mock.method(
    globalThis,
    'setTimeout',
    (then: () => void, wait: number) => void (wait < 10_000 && setImmediate(then)),
  );
  const { Raum } = await import('./raum.ts');
  assert.deepEqual(asked, []);
  /** Every file an ask of Raum that fails has asked for, once the last of them has failed. */
  const fails = async () => {
    asked.length = 0;
    await assert.rejects(Raum.ready, ArtNotLoaded);
    for (let turn = 0; turn < 50; turn++) await new Promise(setImmediate);
    return [...new Set(asked)].sort();
  };
  const first = await fails();
  assert.ok(first.length > 5);
  assert.deepEqual(await fails(), first);
});
