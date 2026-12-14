import assert from 'node:assert/strict';
import { test } from 'node:test';
import type { Palette, Rgb } from '../forge/palette.ts';
import { motesOf, seeded, starsOf, wrapped } from './sky.ts';

const ramp: Rgb[] = Array.from({ length: 16 }, (_unused, step) => [step, step, step] as const);
const PALETTE: Palette = new Map(['void', 'photon', 'ember', 'hazard'].map((name) => [name, ramp]));

test('the sky is the same every run', () => {
  const [one, other] = [seeded(3), seeded(3)];
  assert.deepEqual([one(), one(), one()], [other(), other(), other()]);
  assert.deepEqual(starsOf(PALETTE), starsOf(PALETTE));
  assert.deepEqual(motesOf(), motesOf());
});

test('every star is a way off, spread over the whole sky', () => {
  const stars = starsOf(PALETTE);
  for (const { way } of stars) assert.ok(Math.abs(Math.hypot(...way) - 1) < 1e-9);
  const above = stars.filter((star) => star.way[2] > 0).length / stars.length;
  assert.ok(above > 0.45 && above < 0.55, `${above} of the stars are above`);
});

test('a mote is moved by whole boxes to within half a box of the craft', () => {
  for (const [value, about] of [
    [10, 0],
    [170, 0],
    [-500, 30],
    [1e5, -1e5],
  ] as const) {
    const moved = wrapped(value, about);
    assert.ok(Math.abs(moved - about) <= 80, `${value} about ${about} is ${moved}`);
    const boxes = (moved - value) / 160;
    assert.ok(Math.abs(boxes - Math.round(boxes)) < 1e-9, `${value} moved ${boxes} boxes`);
  }
});
