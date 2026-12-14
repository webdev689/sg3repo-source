import assert from 'node:assert/strict';
import { test } from 'node:test';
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
  const store = new StripStore(device, '/forge/', () => Promise.resolve(new Response('picture')));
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
