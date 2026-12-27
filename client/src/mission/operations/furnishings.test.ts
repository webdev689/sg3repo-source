import assert from 'node:assert/strict';
import { test } from 'node:test';
import { FLOATS } from '../render/geometry.ts';
import { solids, type Solid } from './breakable.ts';
import { planCity } from './cityPlan.ts';
import { colony } from './colony.ts';
import { dressRoom, furnishing } from './furnishings.ts';
import { furnish, type Room, type Use } from './interiors.ts';
import { siteKit } from './siteKit.ts';
import { cityFloors, floorSolids } from './storeys.ts';
import { capture } from './meshForTests.ts';

test('furnished areas stay between the walls and separate from other fittings, shafts and stairs', () => {
  const seen = new Set<string>();
  const overlap = ([x, z, w, d]: Solid, [u, v, a, b]: Solid) =>
    Math.abs(x - u) < (w + a) / 2 && Math.abs(z - v) < (d + b) / 2;
  for (const seed of [7242, 5, 39]) {
    const city = planCity(seed, 1.22);
    for (const b of city.blocks.flatMap((block) => block.buildings)) {
      const floors = cityFloors(b);
      if (!floors.length) continue;
      const fixed = solids(b).slice(floorSolids(floors).length);
      for (const [i, { room, guards, flight, base }] of floors.entries()) {
        const items = room.fittings;
        assert.equal(items.filter(({ solid }) => solid.storage).length, 1);
        const obstacles = [...guards, ...fixed.filter((s) => s[4] < base + room.height && s[5] > base)];
        if (flight) obstacles.push(flight);
        for (const { type, solid } of items) {
          const [x, z, w, d, , h] = solid,
            id = [seed, b.id, b.form, i, type].join('/');
          assert.ok(Math.abs(x) + w / 2 <= room.w / 2 - 0.32 && Math.abs(z - room.z) + d / 2 <= room.d / 2 - 0.32, id);
          assert.ok(h <= room.height && w > 0 && d > 0, id);
          assert.ok(!obstacles.some((other) => overlap(solid, other)), id);
          obstacles.push(solid);
          seen.add(type);
        }
      }
    }
  }
  for (const style of [
    'station',
    'bunk',
    'sofa',
    'kitchen',
    'counter',
    'pump',
    'switchboard',
    'car',
    'shelves',
    'pallet',
    'partition',
  ])
    assert.ok(seen.has(style), style);
});

test('detailed contents use the same floor plan, remain below the ceiling and preserve the lot random stream', () => {
  const size = { w: 19, d: 20, z: 0 },
    seed = 507;
  for (const use of ['home', 'office', 'market', 'plant', 'freight'] as Use[]) {
    const parking = use === 'freight';
    const make = (i: number): Room => ({
      ...size,
      seed,
      use,
      door: parking ? 0 : 4.4,
      dock: false,
      height: 2.7,
      fittings: furnish(size, seed, use, i, parking, parking ? 'parking' : undefined),
    });
    const room = make(2);
    assert.notDeepEqual(room.fittings, make(3).fittings);
    const draw = () =>
      capture((g) => {
        const c = colony(siteKit(g, 0, 0, 0, 0, seed), 'storm');
        for (const { solid, type } of room.fittings) furnishing(c, type, solid, room, 2);
        dressRoom(c, room, 2);
        assert.equal(c.rnd(), siteKit(g, 0, 0, 0, 0, seed).rnd());
      });
    const mesh = draw();
    assert.ok(mesh.length > 0, use);
    assert.deepEqual(mesh, draw());
    for (let p = 0; p < mesh.length; p += FLOATS) {
      assert.ok(mesh[p + 1]! >= -0.001 && mesh[p + 1]! < room.height, use);
      assert.ok(Math.abs(mesh[p]!) < room.w / 2 && Math.abs(mesh[p + 2]! - room.z) < room.d / 2, use);
    }
  }
});
