import { test } from 'node:test';
import assert from 'node:assert/strict';
import { depthOf, debrisAt } from './destruction.ts';

test('overlapping blasts stop at basal rock, slope smoothly up to undisturbed soil', () => {
  const cut = { x: -7, z: -96, radius: 2, depth: 0.36 };
  assert.equal(depthOf([cut, cut], -7, -96), 0.36);
  assert.equal(depthOf([cut], -5, -96), 0);
  assert.equal(depthOf([cut], -6, -96), 0.36 * 0.75 * 0.75);
});
test('a loose plate keeps its final resting place even with a long gap between frames', () => {
  const start = debrisAt(1, 3, 0),
    after = debrisAt(1, 3, 3);
  assert.equal(start.height, 1);
  assert.ok(debrisAt(1, 3, 0.1).height > 1);
  assert.equal(after.height, 0);
  assert.deepEqual(after, debrisAt(1, 3, 600));
});
