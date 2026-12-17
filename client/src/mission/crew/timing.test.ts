import assert from 'node:assert/strict';
import { test } from 'node:test';
import { keys, ramp } from './timing.ts';

test('a ramp eases from 0 to 1 and holds past either end', () => {
  assert.equal(ramp(-1, 0, 1), 0);
  assert.equal(ramp(0.25, 0, 1), 0.15625);
  assert.equal(ramp(0.5, 0, 1), 0.5);
  assert.equal(ramp(2, 0, 1), 1);
});

test('a track holds its first and last keys and eases between the two around a time', () => {
  const track = [
    [0, 9, 56],
    [0.43, 10, 55],
    [0.86, 11, 53],
  ];
  assert.deepEqual(keys(-1, track), [9, 56]);
  assert.deepEqual(keys(0.43, track), [10, 55]);
  assert.deepEqual(keys(5, track), [11, 53]);
  const [x, y] = keys<[number, number]>(0.2, track);
  assert.ok(Math.abs(x - 9.447759316789718) < 1e-12 && Math.abs(y - 55.552240683210286) < 1e-12);
});
