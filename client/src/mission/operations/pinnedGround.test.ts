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
// Conquest outposts add solids and undiggable foundations, and finds move clear of them. A road's bridges are solid.
// The graded way in to every place is cut 20 m wide, not 12: an army could only go up most of them in file.
// The AIR1 heights include the canopy, crystals and rock crowns, and end the land the rules are given.
// Extraction adds walkable storeys and indexed search furniture. The local garrison adds positions to open and
// hold orders, and destructible fieldworks and foundations between jobs. A house nobody can walk to holds nothing to
// search. What stands on a lot beside its rooms is solid too: a column, a stall, a parked car, a chimney, a crate.
// Of two solids as large to the litre the one found first comes first, so that every browser has them in one order.
// Ash House is here for its road, which crosses two flows of lava without a bridge.
const pinned = readFileSync(new URL('./ground-marks.tsv', import.meta.url), 'utf8')
  .trim()
  .split('\n')
  .slice(1)
  .map((row) => row.split('\t') as [Planned['at'], Planned['kind'], string, string, string, string]);
for (const [at, kind, level, ...marks] of pinned)
  test(`the ground of ${at} is the same to the byte wherever it is made`, () => {
    const made = survey({ at, kind, level: +level, day: 20_000, won: 1, cause: { front: 0, sides } }),
      { region, land, orders } = groundFor(made, null);
    assert.deepEqual([mark(region.heights, region.lanes, region.reserved), mark(land), mark(orders)], marks);
  });

test('the circles of a region wider than a mission is ever made on come in the same order', () => {
  const { province, seed, shape } = landing('castor/rotor-beach')!,
    found = circles(generateRegion(province, seed, shape, 1472), random(1));
  assert.equal(mark(Float32Array.from(found.flatMap(({ x, z }) => [x, z]))), '26066b3bf1b4baf9');
});
