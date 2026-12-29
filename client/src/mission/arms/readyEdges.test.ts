import assert from 'node:assert/strict';
import { test } from 'node:test';
import { refineReady } from './readyEdges.ts';
import { prepareReady } from './readyPlate.ts';
import type { GunAtlas } from './firearmAtlas.ts';

function refine(values: number[], width: number, guarded?: Uint8Array) {
  const input = Uint32Array.from(values);
  const output = new Uint32Array(input.length * 4);
  refineReady(
    new Uint8ClampedArray(input.buffer),
    width,
    values.length / width,
    new Uint8ClampedArray(output.buffer),
    guarded,
  );
  assert.deepEqual([...input], values);
  assert.ok(output.every((pixel) => values.includes(pixel)));
  return output;
}
test('ready corners use original colours and stop at hand, fitting and gauge contacts', () => {
  const a = 0xff18212f,
    b = 0xff5e7485;
  const values = [0, 0, 0, 0, a, a, 0, a, b];
  const fine = refine(values, 3);
  assert.equal(fine[14], 0);
  assert.equal(fine[15], a);
  assert.equal(fine[20], a);
  for (const cell of [1, 3, 4, 5, 7]) {
    const mask = new Uint8Array(9);
    mask[cell] = 1;
    assert.equal(refine(values, 3, mask)[14], a);
  }
  const blade = refine([0, a, 0, 0, a, 0, 0, a, 0], 3);
  assert.equal(blade.filter((pixel) => pixel === a).length, 12);
  assert.throws(() => refineReady(new Uint8ClampedArray(4), 1, 1, new Uint8ClampedArray(4)), RangeError);
});

test('ready guns, fitted housings and aimed receivers are refined once per shared tile', async (t) => {
  const put: number[][] = [];
  const read: number[][] = [];
  const contexts: [string, boolean][] = [];
  const fake = {
    clearRect() {},
    drawImage() {},
    createImageData(w: number, h: number) {
      return { data: new Uint8ClampedArray(4 * w * h) };
    },
    getImageData(x: number, y: number, w: number, h: number) {
      read.push([x, y, w, h]);
      return this.createImageData(w, h);
    },
    putImageData(_: unknown, x: number, y: number) {
      put.push([x, y]);
    },
  };
  const old = Object.getOwnPropertyDescriptor(globalThis, 'OffscreenCanvas');
  Object.defineProperty(globalThis, 'OffscreenCanvas', {
    configurable: true,
    value: class {
      readonly getContext = (kind: string, options?: { willReadFrequently?: boolean }) => {
        contexts.push([kind, options?.willReadFrequently ?? false]);
        return fake;
      };
    },
  });
  t.after(() => {
    if (old) Object.defineProperty(globalThis, 'OffscreenCanvas', old);
    else Reflect.deleteProperty(globalThis, 'OffscreenCanvas');
  });
  const tile = (i: number) => [i, 4, 4];
  const layer = (i: number) => ({
    held: tile(i),
    aim: tile(i === 0 ? 4 : 6),
    shot: [[tile(i + 1), tile(i), null], [tile(i === 0 ? 4 : 6)]],
    poses: [tile(4)],
  });
  const v = { ...layer(0), optic: layer(2), hands: [layer(5)] };
  const gun = {
    views: [v, v],
    at: Array.from({ length: 7 }, (_, i) => [4 * i, 0, 4, 4]),
  } as unknown as GunAtlas[string];
  const plate = (await prepareReady({} as ImageBitmap, gun))!;
  assert.deepEqual([...plate.boxes.keys()].sort(), [0, 1, 2, 3, 4]);
  assert.deepEqual(contexts, [
    ['2d', false],
    ['2d', true],
  ]);
  assert.deepEqual([...plate.housings.keys()].sort(), [2, 3]);
  assert.equal(put.length, 7, 'five tiles plus the two metal-only light masks');
  assert.equal(read.filter(([, , w, h]) => w === 4 && h === 4).length, 8);
  assert.equal(read.filter(([, , w, h]) => w === 6 && h === 6).length, 2, 'only fittings need a border');
  assert.deepEqual(plate.boxes.get(0), [0, 0, 8, 8]);
});
