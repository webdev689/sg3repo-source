import assert from 'node:assert/strict';
import { test } from 'node:test';
import { planTrail } from './trails.ts';

const dry = { radius: 768, water: 0, height: () => 12, roadDistance: () => Infinity };

test('the same road gives the same covered shortcut, including the two off-grid pad centres', () => {
  const start = { x: -261.3, z: 0.6 },
    goal = { x: 262, z: -0.8 };
  const field = {
    ...dry,
    roadDistance: (x: number, z: number) => Math.min(Math.abs(x), Math.abs(z)),
    height: (_x: number, z: number) => 12 + Math.min(3, Math.max(0, (z - 20) * 0.25)),
  };
  const trail = planTrail(start, goal, field, 4109);
  assert.deepEqual(trail, planTrail(start, goal, field, 4109));
  assert.deepEqual(trail[0], start);
  assert.deepEqual(trail.at(-1), goal);
  // The bank on one side of the east-west road shelters the trail. Cross the
  // north-south road once, without doubling back or following its shoulder.
  assert.ok(trail.filter(({ z }) => z >= 16 && z <= 28).length > 0.75 * trail.length);
  assert.equal(trail.filter(({ x }) => x === 0).length, 1);
});

test('the low saddle wins over a steep scramble or a flooded ravine', () => {
  const start = { x: -264, z: 0 },
    goal = { x: 264, z: 0 };
  const height = (x: number, z: number) => {
    if (x === 0 && z < 40) return z < -20 ? -1 : 16.2;
    if (Math.abs(x) === 2 && z < 38) return z < -22 ? 5.5 : 14.1;
    return 12;
  };
  const trail = planTrail(start, goal, { ...dry, height }, 113);
  assert.ok(trail.some(({ x, z }) => x === 0 && z >= 40));
  for (let i = 1; i < trail.length; i++) {
    const a = trail[i - 1]!,
      b = trail[i]!;
    const run = Math.hypot(b.x - a.x, b.z - a.z);
    assert.ok(run > 0 && run <= 4 * Math.SQRT2);
    assert.ok(Math.abs(height(a.x, a.z) - height(b.x, b.z)) <= 0.65 * run);
  }
});

test('a diagonal cannot skip a flooded or near-vertical triangle seam', () => {
  const a = { x: 0, z: 0 },
    b = { x: 4, z: 4 };
  for (const seam of [-1, 20]) {
    const height = (x: number, z: number) => (x === z && (x === 0 || x === 4) ? 12 : seam);
    assert.deepEqual(planTrail(a, b, { ...dry, height }, 0), []);
  }
});

test('reject impassable grades and wet pads, and never sample across a map seam', () => {
  const a = { x: -768, z: 768 },
    b = { x: -408, z: 768 };
  const height = (x: number, z: number) => {
    assert.ok(Math.abs(x) <= 768 && Math.abs(z) <= 768);
    return 4;
  };
  assert.deepEqual(planTrail(a, b, { ...dry, height }, 1).at(-1), b);
  assert.deepEqual(planTrail(a, b, { ...dry, height, water: 4 }, 1), []);
  const cliff = (x: number, z: number) => 8 + Math.max(x + 768, 768 - z) * 2;
  assert.deepEqual(planTrail(a, b, { ...dry, height: cliff }, 1), []);
});
