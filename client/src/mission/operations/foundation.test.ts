import assert from 'node:assert/strict';
import { test } from 'node:test';
import { lotOf } from './breakable.ts';
import { fieldParts } from './fieldDamage.ts';
import { bench, onSlope, terraces } from './foundation.ts';
import { sample } from './land.ts';
import { capture } from './meshForTests.ts';
import { drawLandmark } from './settlements.ts';
import { siteFrame } from './siteKit.ts';
import { planOf, rim } from './townPlan.ts';
import { FLOATS } from '../render/geometry.ts';

test('an inlet or a narrow ridge costs more than a bench with the same height at the centre', () => {
  const level = bench(() => 16, 0, 0, 68, 16, 120);
  const coast = bench((x) => (x > 43 ? -1 : 16), 0, 0, 68, 16, 120);
  const ridge = bench((x) => (Math.abs(x) > 28 ? 6 : 16), 0, 0, 68, 16, 120);
  assert.ok(level.cost < ridge.cost && ridge.cost < coast.cost);
  assert.equal(level.y, 16);
  assert.ok(bench(() => 35, 0, 0, 68, 16, 120).y < 21);
});

test('stepped cottages share one footing from the heightmap to the walls, storage and rubble', () => {
  for (const seed of [1, 5, 17, 47, 101, 232]) {
    const base = { x: seed % 3, z: seed % 5, y: 20, radius: 68, seed, angle: 1.487 * seed };
    const { p } = siteFrame(base.x, base.y, base.z, base.angle, seed);
    const slope = (x: number, z: number) =>
      base.y + ((x - base.x) * Math.cos(base.angle) + (z - base.z) * Math.sin(base.angle)) / 10;
    const h = {
      ...base,
      town: onSlope(base, slope),
      kind: 'village' as const,
      access: { x: 0, y: base.y, z: 120, bridge: false },
    };
    const heights = new Float32Array(65 * 65).fill(h.y);
    terraces(h, heights, 128);
    const height = (x: number, z: number) => sample(heights, x, z, 65);
    const check = (u: number, v: number, rise = 0) => {
      const [x, y, z] = p(u, rise, v);
      assert.ok(Math.abs(height(x, z) - y) < 0.001);
    };
    const { lots, lanes } = planOf(h);
    assert.deepEqual(
      lots
        .filter((l) => l.rise)
        .map((l) => l.rise)
        .sort(),
      [-1.5, 1.5],
    );
    for (const lot of lots) for (const corner of rim(lot)) check(corner.x, corner.z, lot.rise);
    for (const lane of lanes) for (const point of lane.line) check(point.x, point.z);
    for (let i = 0; i < 64; i++) check(64 * Math.sin(i), 64 * Math.cos(i));
    const parts = fieldParts({ landmarks: [h], outskirts: [], sites: [], height, roadDistance: () => 200 });
    const mesh = capture((g) => drawLandmark(g, h, 'frost', true));
    for (const [index, lot] of lots.entries()) {
      if (!lot.rise) continue;
      const [x, y, z] = p(lot.x, lot.rise, lot.z);
      const of = 'village-lot-' + index;
      const solids = parts.filter((stand) => stand.building === of);
      const plan = lotOf(lot)!.pieces;
      assert.equal(solids.length, plan.length);
      for (const [i, solid] of solids.entries()) {
        const [piece] = plan[i]!;
        assert.ok(Math.abs(solid.y - solid.h / 2 - piece[4] - y) < 1e-6);
        if (piece.storage) assert.equal(solid.storageY, y + piece[4]);
      }
      let bottom = Infinity;
      for (let i = 0; i < mesh.length; i += FLOATS)
        if (Math.hypot(mesh[i]! - x, mesh[i + 2]! - z) < 8) bottom = Math.min(bottom, mesh[i + 1]!);
      assert.ok(Math.abs(y - bottom) < 0.1);
    }
  }
});
