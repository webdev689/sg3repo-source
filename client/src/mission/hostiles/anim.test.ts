import assert from 'node:assert/strict';
import { test } from 'node:test';
import { indexAt } from './anim.ts';

const walk = { base: 44, count: 32, duration: 1.6, loop: true };
const death = { base: 124, count: 84, duration: 4.2, loop: false };

test('a clip starts on its base cel and steps at count over duration', () => {
  assert.equal(indexAt(walk, 0), 44);
  assert.equal(indexAt(walk, 0.049), 44);
  assert.equal(indexAt(walk, 0.05), 45);
  assert.equal(indexAt(walk, 1.55), 75);
});

test('a loop wraps to its base cel and a one-shot holds its last', () => {
  assert.equal(indexAt(walk, 1.6), 44);
  assert.equal(indexAt(walk, 3.25), 45);
  assert.equal(indexAt(death, 4.2), 207);
  assert.equal(indexAt(death, 60), 207);
});

test('the sample lands on the cel a time names exactly, despite rounding', () => {
  // 0.75 * 44 / 2.2 is 14.999999999999998 in floating point.
  assert.equal(indexAt({ base: 0, count: 44, duration: 2.2, loop: true }, 0.75), 15);
});

test('a time before the clip or not a number is its first cel', () => {
  assert.equal(indexAt(death, -2), 124);
  assert.equal(indexAt(death, Number.NaN), 124);
});
