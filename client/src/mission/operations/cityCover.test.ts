import assert from 'node:assert/strict';
import { test } from 'node:test';
import { solids } from './breakable.ts';
import { cover, plant } from './cityCover.ts';
import { planCity, type Building } from './cityPlan.ts';
import { bare, cityLot, shot, sight, unseen } from './drawnForTests.ts';
import { capture } from './meshForTests.ts';
import { cityFloors, floorSolids } from './storeys.ts';

const lots = planCity(7242, 1.1).blocks.flatMap((block) => block.buildings);
/** A lot of each kind, the freight yards by their size, but for the crater and what fell before the squad came. */
const each = new Map<string, Building>();
for (const b of lots)
  if (b.damage < 3 && b.form !== 'crater') each.set(b.form + (b.form === 'yard' && b.w > 40 ? ' large' : ''), b);

test('what one sees on a city lot at breast height is in the way there, and what is in the way is seen', () => {
  assert.equal(each.size, 13);
  for (const [name, b] of each) {
    const paint = cityLot(b, 0, 'plain');
    const [worst] = bare(paint, 1, solids(b), 0.75);
    assert.ok(!worst, `${name} ${b.id}: drawn at ${worst?.x}, ${worst?.z}, ${worst?.by} m from anything solid`);
    assert.deepEqual(unseen(capture(paint), cover(b)), [], `${name} ${b.id}`);
  }
});

test('a round goes by a cooling tower where one sees past it, high up at its waist too', () => {
  const b = each.get('plant')!,
    mesh = capture(cityLot(b, 0, 'plain')),
    { r, towers } = plant(b);
  for (const { x, z } of towers)
    for (const y of [6, 12, 20, 28, 36, 44]) {
      /** The way from behind the plant past the middle of the tower, so far out on the side away from the other. */
      const way = (off: number) => {
        const u = x + off * Math.sign(x);
        return [[u, y, z - 40] as const, [u, y, z] as const] as const;
      };
      const steps = [...Array(40).keys()].map((i) => (i * r) / 30),
        edge = steps.findLast((off) => sight(mesh, ...way(off)).far < 40)!;
      for (const share of [0, 0.4, 0.8, 1.2]) {
        const stops = shot(solids(b), ...way(share * edge)) < 40;
        assert.equal(stops, share < 1, `${y} m up, ${share} of the way from its middle to its edge`);
      }
    }
});

test('what stands beside the rooms of a city building comes after them, so that every find keeps its place', () => {
  for (const b of lots) {
    const floors = cityFloors(b);
    assert.ok(!cover(b).some((part) => part.storage));
    if (!floors.length) continue;
    const rooms = floorSolids(floors);
    assert.deepEqual(solids(b).slice(0, rooms.length), rooms, `${b.form} ${b.id}`);
  }
});
