import assert from 'node:assert/strict';
import { test } from 'node:test';
import { levels } from './mipmaps.ts';

test('a texture has a level for each halving of its longer side, down to one pixel', () => {
  assert.deepEqual(
    [levels(1, 1), levels(4, 4), levels(8, 4), levels(96, 56), levels(128, 128), levels(260, 52)],
    [1, 3, 4, 7, 8, 9],
  );
});
