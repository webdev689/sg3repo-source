import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { test } from 'node:test';
import { type Palette, type Rgb, readPalette } from '../forge/palette.ts';
import { addSprite, asDrawn, COLOURS, crispScale, packPaint } from './paint.ts';

const ramp = (base: number): Rgb[] => Array.from({ length: 16 }, (_unused, step) => [base, step, 0] as const);
const PALETTE: Palette = new Map([
  ['sand', ramp(1)],
  ['ember', ramp(2)],
  ['indigo', ramp(3)],
]);
const CHANNELS = [
  { name: 'primary', ramp: 'sand', step: 13 },
  { name: 'secondary', ramp: 'ember', step: 8 },
  { name: 'trim', ramp: 'sand', step: 4 },
];
const SMALL = { width: 480, height: 270, scale: 2 };
const DEPTH = { base: -16, scale: 2000 };
const painted = (values: Float32Array, channel: number, step: number) => {
  const start = 8 + 64 * 4 + (channel * 16 + step) * 4;
  return [...values.slice(start, start + 3)];
};

test('a colour paints its channel as many steps from its own as the texel stood from the channel', () => {
  const values = packPaint(PALETTE, CHANNELS, { colours: { primary: 'Blue' } }, SMALL, DEPTH);
  assert.deepEqual([...values.slice(0, 7)], [480, 270, 0, 0, -16, 2000, 4000]);
  // The primary's step 5 as drawn (sand), and painted Blue: indigo, 6 steps down from Blue's own 7, the most dark.
  assert.deepEqual([...values.slice(8 + 5 * 4, 8 + 5 * 4 + 3)], [1, 5, 0]);
  assert.deepEqual(painted(values, 0, 13), [3, 7, 0]);
  assert.deepEqual(painted(values, 0, 15), [3, 9, 0]);
  assert.deepEqual(painted(values, 0, 5), [3, 0, 0]);
  assert.deepEqual(painted(values, 1, 8), [2, 8, 0], 'a channel with no colour stays as drawn');
});

test('the paint as drawn names the colour each channel was drawn, where one is', () => {
  assert.deepEqual(asDrawn(CHANNELS), { colours: { primary: 'Cream', secondary: 'Red' } });
});

test("every colour is a step of one of the palette's ramps", () => {
  const palette = readPalette(
    JSON.parse(readFileSync(new URL('../../../shared/palette.json', import.meta.url), 'utf8')),
  );
  assert.equal(Object.keys(COLOURS).length, 12);
  for (const [name, { ramp, step }] of Object.entries(COLOURS)) {
    assert.ok(palette.has(ramp) && step >= 0 && step < 16, name);
  }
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
