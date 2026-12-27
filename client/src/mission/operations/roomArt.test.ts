import assert from 'node:assert/strict';
import { test } from 'node:test';
import type { G, Point } from '../render/g.ts';
import { bulk, solids, type Solid } from './breakable.ts';
import { planCity, type Form } from './cityPlan.ts';
import { bare, cityLot, shot, sight, townLot, whole } from './drawnForTests.ts';
import { capture } from './meshForTests.ts';
import { cityFloors, floorSolids, townFloors, type Floor } from './storeys.ts';
import type { Lot, LotKind } from './townPlan.ts';

const lots = planCity(7242, 1.1).blocks.flatMap((block) => block.buildings);
const homes: readonly LotKind[] = ['cottage', 'terrace', 'store', 'workshop', 'hall', 'cabin', 'tower'];

/** Aims through the open door at each thing on the ground floor, and holds where the round stops to what is drawn on
 *  that line, from the street and from some streets off. Gives how many of them can be seen from the street at all. */
function throughTheDoor(name: string, { room, flight }: Floor, parts: readonly Solid[], views: readonly number[][]) {
  const front = room.z + room.d / 2,
    things = [
      ...room.fittings.map(({ type, solid }) => [type, solid] as const),
      ...(flight ? [['stairs', flight] as const] : []),
    ];
  let seen = 0;
  for (const [type, [x, z, , d, low, high]] of things) {
    // The third step of a flight, which rises from the door side, and otherwise the front of the thing.
    const to: Point =
      type === 'stairs' ? [x, low + (high - low) * 0.2, z + d * 0.3] : [x, Math.min(1.2, high * 0.7) + 0.12, z + d / 2];
    const lines = [0, 1.2, -1.2, 2].flatMap((side) => {
      const from: Point = [side, 1.6, front + 8],
        stop = shot(parts, from, to);
      return Math.abs(stop - Math.hypot(to[0] - from[0], to[1] - from[1], to[2] - from[2])) > 0.6
        ? []
        : [{ from, stop }];
    });
    if (!lines.length) continue;
    seen++;
    for (const [streetsOff, mesh] of views.entries()) {
      // A thin post of the door can stand in one line. From some streets off a thing is one sheet, from corner to
      // corner of the block that it is.
      const drawn = lines.map(({ from, stop }) => ({ stop, far: sight(mesh, from, to).far }));
      assert.ok(
        drawn.some(({ stop, far }) => Math.abs(far - stop) < 0.6 + streetsOff * d),
        `${name}: a round stops at the ${type} ${drawn[0]!.stop.toFixed(1)} m off, and one sees ${drawn[0]!.far.toFixed(1)} m`,
      );
    }
  }
  return seen;
}

test('what stops a round fired through a city door is there to see, from the street and from over it', () => {
  const left = new Set<Form>(['office', 'slab', 'row', 'shed', 'tower', 'spire', 'plant']);
  let seen = 0;
  for (const b of lots) {
    if (b.damage || !left.delete(b.form)) continue;
    const views = [cityLot(b, 0, 'plain'), cityLot(b, 1, 'outlines')].map(capture);
    seen += throughTheDoor(`${b.form} ${b.id}`, cityFloors(b)[0]!, solids(b), views);
  }
  assert.equal(left.size, 0);
  assert.ok(seen > 10, String(seen));
});

test('what stops a round fired through the door of a home is there to see from down the lane', () => {
  let seen = 0;
  for (const kind of homes)
    for (const seed of [17, 34]) {
      const lot: Lot = { kind, x: 0, z: 0, spin: 0, seed, broken: false },
        floors = townFloors(lot, bulk(kind));
      seen += throughTheDoor(`${kind} ${seed}`, floors[0]!, floorSolids(floors), [
        capture(townLot(lot, false, 'plain')),
      ]);
    }
  assert.ok(seen > 10, String(seen));
});

/** Holds all that is drawn within the walls at breast height, on each of these storeys, to what is solid there. */
function inTheWay(name: string, floors: readonly Floor[], parts: readonly Solid[], fitted: (g: G) => void) {
  for (const { base, room } of floors) {
    const [free] = bare(fitted, base + 1, parts, 0.3).filter(
      ({ x, z }) => Math.abs(x) < room.w / 2 - 0.2 && Math.abs(z - room.z) < room.d / 2 - 0.2,
    );
    assert.ok(!free, `${name}, ${base} m up: drawn at ${free?.x}, ${free?.z}, ${free?.by} m from anything solid`);
  }
}

test('no wall, column or parked car stands in a room of the city for show alone', () => {
  const left = new Set(lots.map(({ form }) => form));
  for (const b of lots) {
    if (b.damage || !left.delete(b.form)) continue;
    const floors = cityFloors(b);
    inTheWay(`${b.form} ${b.id}`, [...floors.slice(0, 2), ...floors.slice(-1)], solids(b), cityLot(b, 0, 'dressed'));
  }
});

test('no wall stands in a room of a home for show alone, whole or broken', () => {
  for (const kind of homes)
    for (const broken of [false, true]) {
      const lot: Lot = { kind, x: 0, z: 0, spin: 0, seed: 17, broken },
        floors = townFloors(lot, bulk(kind));
      inTheWay(`${kind}${broken ? ' broken' : ''}`, floors, whole(lot), townLot(lot, false, 'dressed'));
    }
});
