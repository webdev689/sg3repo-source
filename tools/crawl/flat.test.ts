import assert from 'node:assert/strict';
import { test } from 'node:test';
import { isFlat } from './flat.ts';

/** A picture of `count` pixels, each of `colour`. */
const filled = (count: number, colour: readonly number[]) =>
  Uint8ClampedArray.from({ length: count * 4 }, (_unused, index) => colour[index % 4] ?? 0);

test('a picture of one colour is flat, whatever its colour or alpha; one pixel off is a scene', () => {
  assert.equal(isFlat(filled(64, [0, 0, 0, 0])), true, 'nothing drawn at all');
  const cleared = filled(64, [12, 30, 44, 255]);
  assert.equal(isFlat(cleared), true, 'cleared to a colour');
  cleared[7] = 0;
  assert.equal(isFlat(cleared), true, 'alpha is not seen');
  cleared[4 * 63 + 1] = 31;
  assert.equal(isFlat(cleared), false);
});
