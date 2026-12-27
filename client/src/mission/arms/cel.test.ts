import assert from 'node:assert/strict';
import { test } from 'node:test';
import { LEFT_PAD, VIEW_STRIDE, prepareWeaponCel } from './cel.ts';

const opaque = (cel: Uint8ClampedArray, x: number, y: number, value: number) =>
  cel.set([value, value, value, 255], 4 * (192 * y + x));

test('the cel lands in the wide view after its left padding', () => {
  const src = new Uint8ClampedArray(192 * 108 * 4),
    out = new Uint8ClampedArray(VIEW_STRIDE * 108 * 4);
  opaque(src, 96, 54, 7);
  prepareWeaponCel(src, out);
  const at = 4 * (54 * VIEW_STRIDE + LEFT_PAD + 96);
  assert.deepEqual([...out.subarray(at, at + 4)], [7, 7, 7, 255]);
  assert.equal(
    out.reduce((sum, v) => sum + v, 0),
    7 * 3 + 255,
  );
});

test('a cut edge carries down the side of the view along its slope', () => {
  const src = new Uint8ClampedArray(192 * 108 * 4),
    out = new Uint8ClampedArray(VIEW_STRIDE * 108 * 4);
  // The right edge is opaque from row 100 down; eight texels in, from row 96: a slope of 4/8, clamped to .5.
  for (let y = 100; y < 108; y++) opaque(src, 191, y, 50 + y);
  for (let y = 96; y < 108; y++) opaque(src, 183, y, 1);
  prepareWeaponCel(src, out);
  const texel = (x: number, y: number) => out[4 * (y * VIEW_STRIDE + LEFT_PAD + x)];
  assert.equal(texel(191, 100), 150);
  // One texel right drops one row (round(.5)), two drop one, three drop two.
  assert.equal(texel(192, 101), 150);
  assert.equal(texel(193, 101), 150);
  assert.equal(texel(194, 102), 150);
  assert.equal(texel(194, 101), 0);
  assert.equal(texel(192, 107), 156);
});
