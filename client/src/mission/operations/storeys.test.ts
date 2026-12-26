import assert from 'node:assert/strict';
import { test } from 'node:test';
import { FLOATS } from '../render/geometry.ts';
import { breakable, bulk, lotOf, solids, standsAt, type Solid } from './breakable.ts';
import { drawLot } from './cityLandmarks.ts';
import { planCity, type Building } from './cityPlan.ts';
import { colony } from './colony.ts';
import { drawTown } from './hamlets.ts';
import { planHold } from './holdPlan.ts';
import { casing } from './roomFinish.ts';
import { atDoor } from './searchPlaces.ts';
import { bone, siteFrame, siteKit } from './siteKit.ts';
import { cityFloors, floorSolids, townFloors, towerShape, type Floor } from './storeys.ts';
import { capture } from './meshForTests.ts';
import type { Lot, LotKind } from './townPlan.ts';

const homes: LotKind[] = ['cottage', 'terrace', 'hall', 'workshop', 'store', 'cabin', 'tower'];
const lot = (kind: LotKind): Lot => ({ kind, x: 0, z: 0, spin: 0, seed: 17, broken: false });

/** Walk a return trip on every floor. Both landings and the aisle beside the stairs have a deck
 * underfoot, and a body can stride from the aisle to the actual search point on this floor. */
function walk(name: string, parts: Solid[], floors: Floor[]) {
  assert.equal(parts.filter((p) => p.stair).length, floors.length - 1, name);
  assert.equal(parts.filter((p) => p.storage).length, floors.length, name);
  const flight = floors[0]!.flight;
  for (const [i, floor] of floors.entries()) {
    const { base } = floor;
    const same = parts.filter((p) => p[4] < base + 1.87 && p[5] > base + 0.03);
    const under = parts.filter((p) => !p.stair && Math.abs(p[5] - base) < 1e-5);
    const check = (x: number, z: number) => {
      const overlap = ([u, v, w, d]: Solid, margin: number) =>
        Math.abs(u - x) < w / 2 + margin && Math.abs(v - z) < d / 2 + margin;
      const hit = same.find((part) => overlap(part, 0.4));
      if (hit || !under.some((part) => overlap(part, 0.001)))
        assert.fail(name + ' floor ' + i + ' blocked at ' + [x, z].join() + ' by ' + (hit?.join() ?? 'gap'));
    };
    const storage = parts.find((p) => p.storage && p.storey === i)!;
    assert.ok(storage, name);
    assert.equal(storage[4], base, name);
    for (let k = 0; k <= 8; k++) check((storage[0] * k) / 8, storage[1] + atDoor);
    if (!flight) continue;
    const [x, z, w, d] = flight;
    const side = x + w / 2 + 1.1;
    for (let k = 0; k <= 12; k++) {
      const v = (d / 2 + 0.75) * (k / 6 - 1);
      check(side, z + v);
      for (const sign of [-1, 1]) check(x + ((side - x) * k) / 12, z + sign * (d / 2 + 0.75));
    }
    if (floor.flight) {
      assert.deepEqual(floor.flight.slice(0, 4), flight.slice(0, 4));
      assert.equal(floor.flight[4], base);
      assert.equal(floor.flight[5], floors[i + 1]!.base);
      assert.ok(floor.flight[5] - base <= d * 1.5, name + ' too steep');
      assert.equal(floor.flight.stair, -1);
      assert.equal(floor.slab.length, 4);
      for (const [u, v, wide, deep] of floor.slab)
        assert.ok(
          Math.abs(x - u) >= (w + wide) / 2 - 1e-7 || Math.abs(z - v) >= (d + deep) / 2 - 1e-7,
          name + ' stairwell sealed',
        );
    }
  }
}

test('all remaining floors keep an uninterrupted staircase and a supported fixture after either stage of damage', () => {
  const seen = new Set<string>();
  for (const city of [planCity(7242), planCity(5, 1.22), planHold(111), planCity(39)]) {
    for (const b of city.blocks.flatMap((block) => block.buildings)) {
      const floors = cityFloors(b);
      if (!floors.length) continue;
      const name = b.form + ' ' + b.id;
      seen.add(b.form);
      const count = b.form === 'parking' ? 5 : b.form === 'crane' ? b.floors + 1 : b.floors;
      const loss = b.damage === 2 ? (b.form === 'tower' || b.form === 'slab' ? 2 : b.form === 'office' ? 1 : 0) : 0;
      assert.equal(floors.length, count - loss, name);
      walk(name, solids(b), floors);
      const changes = breakable(b);
      if (!changes) continue;
      const standing = (stage: 1 | 2) => changes.pieces.filter(([, s]) => standsAt(s, stage)).map(([p]) => p);
      walk(name + ' torn', standing(1), cityFloors({ ...b, damage: 2 }));
      assert.ok(!standing(2).some((p) => p.storage || p.stair), name);
    }
  }
  assert.deepEqual([...seen].sort(), [
    'crane',
    'hall',
    'office',
    'parking',
    'plant',
    'row',
    'shed',
    'slab',
    'spire',
    'tower',
  ]);
  for (const kind of homes) {
    const l = lot(kind),
      floors = townFloors(l, bulk(kind));
    walk(kind, floorSolids(floors), floors);
    const changed = lotOf(l);
    if (changed)
      walk(
        kind + ' torn',
        changed.pieces.filter(([, s]) => standsAt(s, 1)).map(([p]) => p),
        townFloors(l, bulk(kind), true),
      );
  }
});

/** A vertical probe through triangles submitted to the renderer, including all the original facade work.
 * A cornice, cantilever or full backing box over the opening is as visible as an uncut ceiling. */
function clear(name: string, mesh: number[], mirror: number, floors: Floor[]) {
  const stair = floors[0]!.flight;
  if (!stair) return;
  const [x, z, , d] = stair;
  const samples = Array.from({ length: 15 }, (_, i) => (i + 0.35) / 15);
  const probe = (u: number, v: number, y: number) => {
    const hits: number[] = [];
    for (let a = 0; a < mesh.length; a += 3 * FLOATS) {
      const b = a + FLOATS,
        c = b + FLOATS;
      const x1 = mesh[b]! - mesh[a]!,
        z1 = mesh[b + 2]! - mesh[a + 2]!,
        x2 = mesh[c]! - mesh[a]!,
        z2 = mesh[c + 2]! - mesh[a + 2]!;
      const det = x1 * z2 - x2 * z1;
      if (Math.abs(det) < 1e-9) continue;
      const dx = u * mirror - mesh[a]!,
        dz = v - mesh[a + 2]!;
      const j = (dx * z2 - dz * x2) / det,
        k = (dz * x1 - dx * z1) / det;
      if (j < 0 || k < 0 || j + k > 1) continue;
      const at = mesh[a + 1]! * (1 - j - k) + j * mesh[b + 1]! + k * mesh[c + 1]!;
      if (at > y + 0.2 && at < y + 1.85) hits.push(at);
    }
    if (hits.length) assert.fail(name + ' at ' + [u, y, v].join() + ' hit ' + hits.join());
  };
  for (const { flight, base, room } of floors) {
    if (flight) for (const k of samples) probe(x, z + d * (0.5 - k), base + (flight[5] - base) * k);
    probe(x + 2.3, z, base);
    const storage = room.fittings.find(({ solid }) => solid.storage)!.solid;
    probe(storage[0], storage[1] + atDoor, base);
  }
}

test('the actual meshes leave headroom over flights and the return aisle, including both tower setbacks', () => {
  const towers = new Map<string, Building>();
  for (let i = 0; i < 16; i++)
    for (const b of planCity(i).blocks.flatMap((block) => block.buildings)) {
      if (!cityFloors(b).length || b.damage > 1) continue;
      towers.set(b.form + (b.form === 'tower' ? towerShape(b).form : ''), b);
    }
  assert.equal(towers.size, 13);
  const seed = 17,
    mirror = siteFrame(0, 0, 0, 0, seed).mirror;
  for (const [name, b] of towers) {
    const mesh = capture((g) => drawLot(colony(siteKit(g, 0, 0, 0, 0, seed), 'storm'), b, 0));
    clear(name, mesh, mirror, cityFloors(b));
  }
  for (const kind of homes) {
    const l = lot(kind);
    const mesh = capture((g) =>
      drawTown(colony(siteKit(g, 0, 0, 0, 0, seed), 'storm'), { lots: [l], lanes: [], radius: 20 }, false, false),
    );
    clear(kind, mesh, mirror, townFloors(l, bulk(kind)));
  }
});

test('both stair cheeks label every landing and point to the descent at the last surviving floor', () => {
  const tower = planCity(7242)
    .blocks.flatMap((block) => block.buildings)
    .find((b) => b.form === 'tower' && b.floors > 12)!;
  for (const damage of [0, 2] as const) {
    const floors = cityFloors({ ...tower, damage });
    const shaft = floors[0]!.flight!;
    for (const [i, floor] of floors.entries()) {
      const sides = new Set<number>();
      let arrows = 0;
      capture((g) => {
        const c = colony(siteKit(g, 0, 0, 0, 0, i), 'storm');
        casing(
          {
            ...c,
            quad(a, b, d, e, col) {
              if (col === bone) {
                sides.add(Math.sign(a[0] - shaft[0]));
                for (const p of [a, b, d, e]) {
                  assert.ok(p[1] > 0 && p[1] < floor.guards[0]![5]);
                  assert.ok(Math.abs(p[2] - shaft[1]) < shaft[3] / 2);
                }
              } else {
                arrows++;
                assert.equal(Math.sign(b[2] - a[2]), floor.flight ? 1 : -1);
              }
            },
          },
          floor,
          shaft,
          i,
          !damage,
        );
      });
      assert.equal(sides.size, 2);
      assert.ok(arrows > 0);
    }
  }
});
