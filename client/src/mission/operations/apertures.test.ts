import assert from 'node:assert/strict';
import { test } from 'node:test';
import { FLOATS } from '../render/geometry.ts';
import { drawWindows } from './apertures.ts';
import { breakable, bulk, standsAt, type Solid } from './breakable.ts';
import { drawLot } from './cityLandmarks.ts';
import { planCity, type Building } from './cityPlan.ts';
import { colony } from './colony.ts';
import { drawTown } from './hamlets.ts';
import { siteFrame, siteKit } from './siteKit.ts';
import { cityFloors, townFloors, type Floor } from './storeys.ts';
import { capture } from './meshForTests.ts';
import type { Lot, LotKind } from './townPlan.ts';

const lots = planCity(7242).blocks.flatMap((block) => block.buildings);
const seed = 17,
  mirror = siteFrame(0, 0, 0, 0, seed).mirror;

function solid(parts: readonly Solid[], x: number, y: number, z: number) {
  return parts.some(
    ([u, v, w, d, low, high]) => Math.abs(x - u) < w / 2 && Math.abs(z - v) < d / 2 && y > low && y < high,
  );
}

// Intersect a horizontal ray with the final triangles, after cladding, trim and damage.
function hit(mesh: readonly number[], x: number, y: number, z: number) {
  for (let a = 0; a < mesh.length; a += 3 * FLOATS) {
    const b = a + FLOATS,
      c = b + FLOATS,
      dx = x * mirror - mesh[a]!,
      dy = y - mesh[a + 1]!;
    const u = mesh[b]! - mesh[a]!,
      v = mesh[b + 1]! - mesh[a + 1]!,
      w = mesh[c]! - mesh[a]!,
      h = mesh[c + 1]! - mesh[a + 1]!;
    const det = u * h - v * w;
    if (Math.abs(det) < 1e-9) continue;
    const j = (dx * h - dy * w) / det,
      k = (u * dy - v * dx) / det;
    if (j < 0 || k < 0 || j + k > 1) continue;
    const at = mesh[a + 2]! * (1 - j - k) + mesh[b + 2]! * j + mesh[c + 2]! * k;
    if (Math.abs(at - z) < 0.62) return true;
  }
  return false;
}

function clear(name: string, mesh: number[], floors: Floor[]) {
  for (const { base, windows } of floors)
    for (const { x, z, sill, width } of windows) {
      for (const u of [x - width * 0.3, x, x + width * 0.3])
        assert.ok(!hit(mesh, u, base + 1.6, z), name + ' obstructed at ' + [u, base + 1.6, z].join());
      assert.equal(hit(mesh, x, base + 0.54, z), sill > 0, name + ' sill at ' + [x, base, z].join());
    }
}

test('real sill and lintel solids frame a clear eye and gun line on each enclosed storey', () => {
  for (const b of lots)
    for (const floor of cityFloors(b)) {
      const { walls, windows, open } = floor;
      assert.equal(windows.length > 0, !open, b.form);
      for (const { x, z, width, sill, head } of windows) {
        assert.ok(width > 0.6 && head > 1.92);
        assert.equal(solid(walls, x, 0.54, z), sill > 0);
        assert.ok(solid(walls, x, head + 0.05, z));
        for (const y of [1.28, 1.65]) for (const k of [-0.45, 0, 0.45]) assert.ok(!solid(walls, x + k * width, y, z));
      }
    }
});

test('city facades and town roofs leave the same apertures at room and street distance', () => {
  const forms = new Map<string, Building>();
  for (const b of lots) if (b.damage < 2 && cityFloors(b)[0]?.windows.length) forms.set(b.form, b);
  assert.ok(forms.size >= 7);
  for (const [name, b] of forms) {
    for (const stage of [0, 1] as const) {
      if (stage && !breakable(b)) continue;
      const floors = cityFloors(stage ? { ...b, damage: 2 } : b);
      for (const level of [0, 1] as const) {
        const mesh = capture((g) => drawLot(colony(siteKit(g, 0, 0, 0, 0, seed), 'storm'), b, level, stage));
        clear([name, level, stage].join(), mesh, floors);
      }
    }
  }
  for (const kind of ['cottage', 'store', 'terrace', 'workshop', 'cabin', 'tower', 'hall'] as LotKind[]) {
    const lot: Lot = { kind, x: 0, z: 0, seed, broken: false, spin: 0 };
    for (const inside of ['dressed', 'plain'] as const) {
      const mesh = capture((g) =>
        drawTown(
          colony(siteKit(g, 0, 0, 0, 0, seed), 'storm'),
          { lots: [lot], lanes: [], radius: 20 },
          false,
          false,
          undefined,
          inside,
        ),
      );
      clear(kind, mesh, townFloors(lot, bulk(kind)));
    }
  }
});

test('a torn floor loses a sill and the crown opens over the street corner without sealing the stair', () => {
  for (const b of lots) {
    const changes = breakable(b);
    if (!changes || b.damage > 1) continue;
    const torn = changes.pieces.filter(([, s]) => standsAt(s, 1)).map(([p]) => p);
    const floors = cityFloors({ ...b, damage: 2 });
    for (const floor of floors) {
      const hole = floor.windows.find((window) => !window.sill);
      assert.ok(hole, b.form);
      assert.ok(!solid(torn, hole.x, floor.base + 0.42, hole.z), b.form);
    }
    const top = floors.at(-1)!;
    const { w, z, d } = top.room;
    const y = top.slab[0]![5] - 0.12;
    assert.ok(!solid(torn, w / 4, y, z + d / 4));
    assert.ok(solid(torn, -w / 4, y, z + d / 4));
    assert.ok(solid(torn, w / 4, y, z - d / 4));
  }
});

test('the field cabin has open observation slots over sills on both sides of the entrance', () => {
  const mesh = capture((g) => siteKit(g, 0, 0, 0, 0, seed).cabin(0, 0, 0x584349));
  for (const side of [-1, 1]) {
    assert.ok(hit(mesh, side * 2.7, 0.75, 2.19));
    assert.ok(!hit(mesh, side * 2.7, 1.58, 2.19));
    assert.ok(hit(mesh, side * 2.7, 2.53, 2.19));
  }
});

test('rear windows clear nearby furnishings and leave continuous jambs on narrow storeys', () => {
  let shifted = 0;
  const check = (floors: Floor[]) => {
    for (const { windows, walls, room } of floors)
      for (const { side, x, z, width } of windows) {
        if (side > 0) continue;
        if (Math.abs(x) > 0.01) shifted++;
        assert.ok(width > 0.6);
        const posts = walls.filter(([, at, , , low, high]) => at === z && !low && high === room.height);
        assert.equal(posts.length, 2);
        for (const [u, , wide] of posts) {
          const end = Math.sign(u - x);
          assert.ok(wide > 0.319);
          assert.ok(Math.abs(u + (end * (wide - room.w)) / 2) < 1e-6);
          assert.ok(Math.abs(u - x - (end * (wide + width)) / 2) < 1e-6);
        }
        for (const {
          solid: [u, at, wide, deep],
        } of room.fittings)
          if (at - deep / 2 <= z + 0.88) assert.ok(Math.abs(u - x) >= (wide + width) / 2 + 0.2199);
      }
  };
  for (const seed of [7242, 5, 39]) {
    for (const b of planCity(seed, 1.22).blocks.flatMap((block) => block.buildings)) check(cityFloors(b));
    for (const kind of ['cottage', 'store', 'terrace', 'workshop', 'cabin', 'tower', 'hall'] as LotKind[])
      check(townFloors({ kind, x: 0, z: 0, seed, broken: false, spin: 0 }, bulk(kind)));
  }
  assert.ok(shifted > 0);
});

test('torn jambs expose the same fracture on both faces without narrowing the breach', () => {
  const cut = { x: 0, z: 0, width: 1.2, sill: 0, head: 2.54, side: 1 as const };
  const fractures = (floor: number) => {
    const inside: number[] = [],
      outside: number[] = [];
    capture((g) => {
      const c = colony(siteKit(g, 0, 0, 0, 0, seed), 'storm');
      drawWindows(
        {
          ...c,
          tri(a, b, d) {
            for (const [x, y, z] of [a, b, d]) {
              assert.ok(Math.abs(x) >= cut.width / 2 && Math.abs(x) <= cut.width / 2 + 0.32);
              assert.ok(y >= 0 && y <= cut.head);
              (z < 0 ? inside : outside).push(x, y);
            }
          },
        },
        [cut],
        true,
        floor,
      );
    });
    assert.ok(inside.length);
    assert.deepEqual(inside, outside);
    return inside;
  };
  assert.deepEqual(fractures(2), fractures(2));
  assert.notDeepEqual(fractures(2), fractures(3));
});
