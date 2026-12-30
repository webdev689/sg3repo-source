import assert from 'node:assert/strict';
import { test } from 'node:test';
import { burntFloor } from './char.ts';
import { fragCloud } from './smoke.ts';

class Stamp {
  pixels = new Map<number, string>();
  readonly width: number;
  readonly height: number;
  constructor(width: number, height: number) {
    [this.width, this.height] = [width, height];
  }
  createImageData = (width: number, height: number) => ({ data: new Uint8ClampedArray(4 * width * height) });
  putImageData({ data }: { data: Uint8ClampedArray }) {
    for (const [i, pixel] of new Uint32Array(data.buffer).entries())
      if (pixel) this.pixels.set(i, '#' + Buffer.from(data.slice(4 * i, 4 * i + 3)).toString('hex'));
  }
  fillStyle = '';
  getContext = (kind: string) => {
    assert.equal(kind, '2d');
    return this;
  };
  fillRect(x: number, y: number) {
    this.pixels.set(y * 40 + x, this.fillStyle);
  }
}

test('a warm puff reflects the fire below and cools in place without a different silhouette or extra stamps', (t) => {
  const original = globalThis.OffscreenCanvas;
  t.after(() => {
    globalThis.OffscreenCanvas = original;
  });
  globalThis.OffscreenCanvas = Stamp as unknown as typeof OffscreenCanvas;
  const cold = fragCloud(0, 0, 0) as unknown as Stamp;
  const hot = fragCloud(0, 0.32, 0) as unknown as Stamp;
  assert.deepEqual([...cold.pixels.keys()], [...hot.pixels.keys()]);
  assert.ok([...hot.pixels.values()].some((pixel) => pixel === '#503836' || pixel === '#64463c'));
  assert.ok(![...cold.pixels.values()].some((pixel) => pixel === '#503836' || pixel === '#64463c'));
  assert.equal(fragCloud(4, 0.33, 0.01), hot);
});

test('four cached scorch pictures cover all bullet, grenade and artillery ages', (t) => {
  const original = globalThis.OffscreenCanvas;
  t.after(() => {
    globalThis.OffscreenCanvas = original;
  });
  globalThis.OffscreenCanvas = Stamp as unknown as typeof OffscreenCanvas;
  const stamped = new Set();
  for (const radius of [0.2, 1.29, 3.8])
    for (const age of [0.02, 0.18, 0.8, 1.6, 120]) stamped.add(burntFloor(age, radius, false));
  assert.equal(stamped.size, 4);
  assert.equal(burntFloor(0, 1.29, true), burntFloor(10, 1.29, false));
  const hot = burntFloor(0, 1.29, false) as unknown as Stamp;
  const cold = burntFloor(120, 1.29, false) as unknown as Stamp;
  assert.ok([...hot.pixels.values()].includes('#faad47'));
  assert.ok(![...cold.pixels.values()].includes('#faad47'));
});
