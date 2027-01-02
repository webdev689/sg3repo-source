import assert from 'node:assert/strict';
import { test } from 'node:test';
import { HEARD_RATE, heardOf } from './heard.ts';

const wave = (seconds: number, level: (t: number) => number) =>
  Float32Array.from({ length: seconds * HEARD_RATE }, (_unused, index) => level(index / HEARD_RATE));
const tone = (hertz: number) => (t: number) => Math.sin(2 * Math.PI * hertz * t);

test('a full tone in one ear reads as the standard says, and one the ear barely hears reads far under it', () => {
  assert.ok(Math.abs(heardOf([wave(1, tone(997))]).heard + 3.01) < 0.1);
  assert.ok(heardOf([wave(1, tone(30))]).heard < -11);
  assert.equal(heardOf([wave(1, () => 0)]).heard, -120);
});

test('a tap hits at once and is over; a swell of the same peak hits late, lasts and is heard louder', () => {
  const tap = heardOf([wave(2, (t) => tone(997)(t) * Math.exp(-t / 0.02))]);
  const swell = heardOf([wave(2, (t) => tone(997)(t) * Math.sin((Math.PI * t) / 2) ** 2)]);
  assert.ok(tap.hits === 0 && tap.lasts < 0.12, JSON.stringify(tap));
  assert.ok(swell.hits > 0.4 && swell.lasts > 1.6, JSON.stringify(swell));
  assert.ok(swell.heard > tap.heard + 8);
});

test('a sound is timed from when it was asked for', () => {
  const late = [wave(2, (t) => (t < 1.25 ? 0 : tone(997)(t) * Math.exp((1.25 - t) / 0.02)))];
  assert.equal(heardOf(late, 1).hits, 0.25);
});

test('a quiet gap still leaves a later hit to measure, and filtering keeps the original samples', () => {
  const side = new Float32Array(HEARD_RATE * 6);
  side[HEARD_RATE] = 0.1;
  side[HEARD_RATE * 4] = 1;
  const original = side.slice();
  assert.deepEqual(heardOf([side], 1), { hits: 3, lasts: 3.01, heard: -39.7 });
  assert.deepEqual(side, original);
});
