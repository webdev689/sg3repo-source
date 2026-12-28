import assert from 'node:assert/strict';
import { test } from 'node:test';
import { landing } from '../../client/src/mission/operations/landings.ts';
import { generateRegion } from '../../client/src/mission/operations/surveyRegion.ts';
import { naturalView, obstruction } from './naturalViews.ts';

test('a tree on the far bank can cover the river even with its trunk past the target', () => {
  const { province, seed, shape } = landing('juniper/sower-fen')!;
  const region = generateRegion(province, seed, shape);
  const old = { x: 830.9282032302755, z: 772 };
  const target = { x: 824, z: 768 };
  assert.ok(obstruction(region, old, target, -0.152) > 0);
  const view = naturalView(region, true);
  assert.ok(view);
  assert.equal(obstruction(region, view.at, view.to, Math.tan(view.pitch)), 0);
  assert.ok(region.height(view.at.x, view.at.z) > 0);
});
