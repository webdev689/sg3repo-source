import assert from 'node:assert/strict';
import { test } from 'node:test';
import { LEFT_PAD, VIEW_STRIDE, fluid, prepareWeaponCel } from './cel.ts';

test('a reservoir texel takes its empty colour once the rounds fall below its level', () => {
  const cel = new Uint8ClampedArray(3 * 4).fill(255);
  // Texel 0 empties below 50 %, texel 2 below 90 %.
  fluid(cel, [0, 50, 0x123456, 2, 90, 0xabcdef], 70);
  assert.deepEqual([...cel], [255, 255, 255, 255, 255, 255, 255, 255, 0xab, 0xcd, 0xef, 255]);
  fluid(cel, [0, 50, 0x123456, 2, 90, 0xabcdef], 40);
  assert.deepEqual([...cel], [0x12, 0x34, 0x56, 255, 255, 255, 255, 255, 0xab, 0xcd, 0xef, 255]);
});

test('a full magazine leaves the cel as drawn', () => {
  const cel = new Uint8ClampedArray(4).fill(9);
  fluid(cel, [0, 100, 0], 100);
  assert.deepEqual([...cel], [9, 9, 9, 9]);
});

const opaque = (cel: Uint8ClampedArray, x: number, y: number, value: number) =>
  cel.set([value, value, value, 255], 4 * (192 * y + x));

test('the cel lands in the wide view after its left padding', () => {
  const src = new Uint8ClampedArray(192 * 108 * 4),
    out = new Uint8ClampedArray(VIEW_STRIDE * 108 * 4);
  opaque(src, 96, 54, 7);
  prepareWeaponCel(src, out, true);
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
  prepareWeaponCel(src, out, false);
  const texel = (x: number, y: number) => out[4 * (y * VIEW_STRIDE + LEFT_PAD + x)];
  assert.equal(texel(191, 100), 150);
  // One texel right drops one row (round(.5)), two drop one, three drop two.
  assert.equal(texel(192, 101), 150);
  assert.equal(texel(193, 101), 150);
  assert.equal(texel(194, 102), 150);
  assert.equal(texel(194, 101), 0);
  assert.equal(texel(192, 107), 156);
});
