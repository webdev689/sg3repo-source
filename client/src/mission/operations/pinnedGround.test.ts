// The room and every page make a mission's ground each for itself, and must make the same bytes. These marks were taken
// of it, so a change that moves a height or puts two solids in another order cannot pass unseen. A new mark needs a
// stated reason: the land was meant to change, or a new version of Node rounds a sine otherwise in its last bit.
import assert from 'node:assert/strict';
import { createHash } from 'node:crypto';
import { readFileSync } from 'node:fs';
import { test } from 'node:test';
import type { Planned } from '../../../../shared/rooms/rally.ts';
import { landing } from './landings.ts';
import { groundFor, survey } from './missionAt.ts';
import { generateRegion } from './regions.ts';
import { circles } from './sortiePlan.ts';
import { random } from './land.ts';

const mark = (...parts: readonly (Uint8Array | Float32Array)[]) => {
  const sum = createHash('sha256');
  for (const { buffer, byteOffset, byteLength } of parts) sum.update(new Uint8Array(buffer, byteOffset, byteLength));
  return sum.digest('hex').slice(0, 16);
};
const sides = { ours: 'Dorset', theirs: 'Crimson', attacks: true, garrison: null } as const;

/** A place of each terrain and each landform, the kinds in turn, at every difficulty, and the marks of what is made:
 *  the region, the land the rules are given and the orders. The file is in the protocol's version too, so that a page
 *  opened before the ground changed loads anew and draws the ground its room plays on. */
// The solids take in outposts, a road's bridges, storeys, search furniture, fieldworks and all that stands on a lot,
// and of two as large to the litre the one found first comes first, so that every browser has them in one order. The
// land goes on 288 m past the mission's own square, for whoever has to turn back. It has a flag for ground nobody can
// dig and one for steep ground, and ends with the AIR1 heights, which take in the canopy, crystals and rock crowns.
// The orders hold the garrison's positions, and no search in a house nobody can walk to. The graded way in to every
// place is 20 m wide, so an army need not go up in file. Ash House is here for its road, across two flows of lava.

// R4 faults, scree, rock shelters and raised roads change contacts, flight peaks and placements.
// The revised bores change land contacts on Chain Ridge, Canvas Road and Needle Field.
// Needle Field also has the city's rail cutting, which changes both its bed and its orders.
// Drum Hill is here for its raised lane, which the ground goes on beneath. Breakwater's sea arch stands in its land.
// Conquest appends the field order, variant and regional record to the original order bytes.
// Field orders now carry the regional survey. Daily Open orders select an assignment and may cut a walk-in shelter.
// Fitted rocks and props change clear ground, cover IDs and orders, and water has a flag of its own.
// The solids also take in mounted cases and each breakable piece of stock, fencing and hoarding.
const pinned = readFileSync(new URL('./ground-marks.tsv', import.meta.url), 'utf8')
  .trim()
  .split('\n')
  .slice(1)
  .map((row) => row.split('\t') as [Planned['at'], Planned['kind'], string, string, string, string]);
for (const [at, kind, level, ...marks] of pinned)
  test(`the ground of ${at} is the same to the byte wherever it is made`, () => {
    const made = survey({ at, kind, level: +level, day: 20_000, won: 1, cause: { front: 0, sides } }),
      { region, land, orders, parts } = groundFor(made, null);
    if (made.kind !== 'expedition') {
      const mounts = parts.filter((part) => part.mount);
      assert.ok(mounts.length > 0 && mounts.length * 4 === parts.filter((part) => part.kind === 'rail').length);
      assert.ok(mounts.every((part) => part.kind === 'bay' && !part.built && !part.storage));
    }
    if (made.kind === 'open')
      for (const find of made.plan.containers)
        if (find.solid !== undefined) assert.equal(parts[find.solid]?.storage, find.container);
    assert.deepEqual([mark(region.heights, region.lanes, region.reserved), mark(land), mark(orders)], marks);
  });

test('the circles of a region wider than a mission is ever made on come in the same order', () => {
  const { province, seed, shape } = landing('castor/rotor-beach')!,
    found = circles(generateRegion(province, seed, shape, 1472), random(1));
  assert.equal(mark(Float32Array.from(found.flatMap(({ x, z }) => [x, z]))), 'a09cd6128bf2f3d7');
});
