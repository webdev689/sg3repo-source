import assert from 'node:assert/strict';
import { test } from 'node:test';
import { CourtGuide, wardAt, goals } from './courtGuide.ts';
import { courtBoundary } from '../gpu/districts.ts';

test('all four gateways point into the correct avenue and the walls remain neutral', () => {
  goals.forEach(({ x, z }, index) => assert.equal(wardAt(x, z), index));
  assert.equal(wardAt(23, 25), 4);
  assert.equal(wardAt(-15, 24.9), 2);
});
test('a walking guide goes around a wall, recalculates after a transfer and rotates with the viewer', () => {
  const guide = new CourtGuide((x, z) => courtBoundary(x, z) && !(Math.abs(x) < 4 && z > 10 && z < 13));
  const player = { x: 0, z: 20, yaw: 0 };
  const first = guide.follow(player, 4)!;
  assert.ok(first.distance > 12 && Math.abs(first.angle) > 0.1);
  assert.ok(Math.abs(guide.follow({ ...player, yaw: first.angle }, 4)!.angle) < 0.001);
  assert.ok(guide.follow({ x: 0, z: 8, yaw: 0 }, 4)!.arrived);
  assert.equal(guide.follow(player, 6), null);
  assert.equal(guide.follow(player, -1), null);
  assert.ok(guide.follow({ x: 15.5, z: 35, yaw: 0 }, 3)!.distance <= 6.01);
});
test('an isolated destination never directs someone through scenery', () => {
  const guide = new CourtGuide((x, z) => courtBoundary(x, z) && Math.abs(z - 11) > 1);
  assert.equal(guide.follow({ x: 0, z: 20, yaw: 0 }, 4), null);
});
