import assert from 'node:assert/strict';
import { test } from 'node:test';
import type { Palette, Rgb } from '../forge/palette.ts';
import { addSprite, asDrawn, crispScale, packPaint } from './paint.ts';

const ramp = (base: number): Rgb[] => Array.from({ length: 16 }, (_unused, step) => [base, step, 0] as const);
const PALETTE: Palette = new Map([
  ['sand', ramp(1)],
  ['ember', ramp(2)],
  ['indigo', ramp(3)],
]);
const CHANNELS = [
  { name: 'primary', ramp: 'sand', step: 13 },
  { name: 'secondary', ramp: 'ember', step: 8 },
];
const SMALL = { width: 480, height: 270, scale: 2 };
const DEPTH = { base: -16, scale: 2000 };

test('the paint packs each channel drawn and as chosen, the pattern by its place', () => {
  const paint = { ramps: { primary: 'indigo', secondary: 'ember' }, pattern: 'split' };
  const values = packPaint(PALETTE, CHANNELS, ['stripes', 'split'], paint, SMALL, DEPTH);
  assert.deepEqual([...values.slice(0, 7)], [480, 270, 1, 0, -16, 2000, 4000]);
  assert.deepEqual([...values.slice(8, 10)], [13, 8]);
  // The primary's step 5 as drawn (sand) and as painted (indigo).
  assert.deepEqual([...values.slice(12 + 5 * 4, 12 + 5 * 4 + 3)], [1, 5, 0]);
  assert.deepEqual([...values.slice(12 + 256 + 5 * 4, 12 + 256 + 5 * 4 + 3)], [3, 5, 0]);
  const plain = packPaint(PALETTE, CHANNELS, ['stripes'], asDrawn(CHANNELS), SMALL, DEPTH);
  assert.equal(plain[2], -1);
  assert.deepEqual([...plain.slice(12 + 256 + 16 * 4, 12 + 256 + 16 * 4 + 3)], [2, 0, 0]);
});

test("a sprite's corner lands its middle where asked, at its scale", () => {
  const sprites: number[] = [];
  addSprite(sprites, [1, 10, 20, 30, 40, -15, -8], 100, 50, 30, 2, true);
  assert.deepEqual(sprites, [70, 34, 30, 1, 10, 20, 2, 1, 30, 40]);
});

test('a scale keeps texels square: whole numbers up close, whole shares far off', () => {
  assert.equal(crispScale(10, 10), 1);
  assert.equal(crispScale(27, 10), 3);
  assert.equal(crispScale(5, 10), 0.5);
  assert.equal(crispScale(4, 10), 1 / 3);
  assert.equal(crispScale(2.6, 10), 0.25);
  assert.equal(crispScale(0.01, 10), 0.001);
});
