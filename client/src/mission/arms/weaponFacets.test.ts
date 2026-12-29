import assert from 'node:assert/strict';
import { test } from 'node:test';
import { clusterPlates, handRim } from './weaponFacets.ts';
import { steelHand, weaponPixels } from './weaponPixels.ts';

test('one-step plate noise settles without erasing a diagonal ridge, a seam or a different material', () => {
  for (const [key, diagonal, expected] of [
    [11, false, 12],
    [11, true, 11],
    [10, false, 10],
    [19, false, 19],
    [0, false, 0],
  ] as const) {
    const w = 7,
      center = 24;
    const keys = new Uint8Array(w * w).fill(12);
    keys[center] = key;
    if (diagonal) keys[center - w - 1] = keys[center + w + 1] = key;
    const src = Uint32Array.from(keys, (v) => v + 100);
    const dst = Uint32Array.from(keys, (v) => v + 200);
    clusterPlates(src, dst, keys, w);
    assert.deepEqual([keys[center], src[center], dst[center]], [expected, expected + 100, expected + 200]);
  }
});

test('an illuminated inlay retains its stepped reflection under each skin and stops at the charge mask', () => {
  const width = 20,
    lamp = 0xff72c409;
  const mask = new Uint8Array((width * 8) / 4);
  for (let j = 0; j < 4; j++) mask[j * 10 + 6] = 1;
  let base: Uint32Array | undefined;
  for (const finish of [undefined, 'dusk', 'glacier', 'solar'] as const) {
    const plate = new Uint32Array(width * 8).fill(lamp);
    plate[0] = 0;
    plate[1] = 0x7f72c409;
    weaponPixels(new Uint8ClampedArray(plate.buffer), width, 'ready', finish, mask);
    assert.equal(plate[0], 0);
    assert.equal(plate[1], 0x7f72c409);
    assert.ok((plate[4]! & 255) > (plate[4 + width * 4]! & 255));
    assert.ok(((plate[4 + width * 4]! >>> 8) & 255) > ((plate[4 + width * 7]! >>> 8) & 255));
    for (let j = 0; j < 8; j++)
      assert.deepEqual(plate.slice(j * width + 12, j * width + 14), Uint32Array.of(lamp, lamp));
    base ??= plate;
    assert.deepEqual(plate, base);
  }
});

test('the steel wrist keeps its outline inside occupied pixels through a muzzle flash', () => {
  for (const age of [0, 17, 74]) {
    const pixels = new Uint32Array(48);
    for (let row = 1; row <= 4; row++) pixels.fill(0xffe5dcd2, 8 * row + 1, 8 * row + 7);
    pixels[9] = 0x7fe5dcd2;
    const before = pixels.slice();
    steelHand(new Uint8ClampedArray(pixels.buffer), age);
    handRim(pixels, 8);
    assert.deepEqual(
      pixels.map((c) => c >>> 24),
      before.map((c) => c >>> 24),
    );
    assert.equal(pixels[9], before[9]);
    assert.notEqual(pixels[27], before[27]);
    assert.ok((pixels[25]! & 255) < (pixels[27]! & 255));
  }
});
