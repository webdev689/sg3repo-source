import assert from 'node:assert/strict';
import { mock, test } from 'node:test';
import { RETRY_AFTER_MS } from './stripCache.ts';
import { StripStore } from './strips.ts';

/** A decoded picture as the browser gives it: its size reads 0 once closed. */
class Picture {
  width = 67;
  height = 555;
  close(): void {
    [this.width, this.height] = [0, 0];
  }
}

test('a layer’s strips lie colour over depth in one texture, the depth starting at the colour’s height', async (t) => {
  Object.assign(globalThis, { createImageBitmap: () => Promise.resolve(new Picture()) });
  t.after(() => Reflect.deleteProperty(globalThis, 'createImageBitmap'));
  const sizes: number[][] = [];
  const origins: number[][] = [];
  const device = {
    createTexture: ({ size }: { size: number[] }) => (sizes.push(size), { width: size[0], height: size[1] }),
    queue: {
      copyExternalImageToTexture: (_from: unknown, to: { origin?: number[] }) => origins.push(to.origin ?? [0, 0]),
    },
  } as unknown as GPUDevice;
  const store = new StripStore(device, () => Promise.resolve(new Blob(['picture'])));
  assert.equal(store.strip('man', 'body', 'idle'), undefined);
  await new Promise((done) => setTimeout(done, 0));
  const strip = store.strip('man', 'body', 'idle');
  assert.equal(strip?.height, 555);
  assert.deepEqual(sizes, [[67, 1110]]);
  assert.deepEqual(origins, [
    [0, 0],
    [0, 555],
  ]);
});

test('a strip that failed to load is none for a while, then asked for again', async (t) => {
  Object.assign(globalThis, { createImageBitmap: () => Promise.resolve(new Picture()) });
  t.after(() => Reflect.deleteProperty(globalThis, 'createImageBitmap'));
  const realWarn = console.warn;
  console.warn = () => undefined;
  t.after(() => (console.warn = realWarn));
  mock.timers.enable({ apis: ['setTimeout'] });
  t.after(() => mock.timers.reset());
  let asked = 0;
  const device = {
    createTexture: ({ size }: { size: number[] }) => ({ width: size[0], height: size[1] }),
    queue: { copyExternalImageToTexture: () => undefined },
  } as unknown as GPUDevice;
  const store = new StripStore(device, () =>
    asked++ < 2 ? Promise.reject(new Error('cut off')) : Promise.resolve(new Blob(['p'])),
  );
  store.strip('unisex', 'body', 'idle');
  await new Promise((done) => setImmediate(done));
  assert.equal(store.strip('unisex', 'body', 'idle'), null, 'none while it waits');
  assert.equal(asked, 2);
  mock.timers.tick(RETRY_AFTER_MS);
  assert.equal(store.strip('unisex', 'body', 'idle'), undefined, 'asked for again');
  await new Promise((done) => setImmediate(done));
  assert.equal(store.strip('unisex', 'body', 'idle')?.height, 555);
});
