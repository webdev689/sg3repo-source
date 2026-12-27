// The room and every page make a mission's ground each for itself, and must make the same bytes. These marks were taken
// of it, so a change that moves a height or puts two solids in another order cannot pass unseen. A new mark needs a
// stated reason: the land was meant to change, or a new version of Node rounds a sine otherwise in its last bit.
import assert from 'node:assert/strict';
import { createHash } from 'node:crypto';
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

/** A place of each terrain, the kinds in turn, each at a difficulty of its own, and the marks of what is made there:
 *  the region, the land the rules are given and the orders. */
// Conquest outposts add solids and undiggable foundations, and finds move clear of them. A road's bridges are solid.
// The graded way in to every place is cut 20 m wide, not 12: an army could only go up most of them in file.
// The AIR1 heights include the canopy, crystals and rock crowns, and end the land the rules are given.
// Extraction adds walkable storeys and indexed search furniture. The local garrison adds positions to open and
// hold orders, and destructible fieldworks and foundations between jobs.
// The return area extends the physical samples and AIR1 coverage by 288 m on each side, including the
// rendered terrain past the region. Additional cover follows the planned solids. Regions and orders are unchanged.
const pinned: readonly [Planned['at'], Planned['kind'], number, readonly [string, string, string]][] = [
  ['juniper/sower-fen', 'open', 0, ['1eab2700404c6e1e', '8a051496d1b5dc9d', '40d50d44329d0836']],
  ['tern/chain-ridge', 'conquest', 1, ['bdd825677467997c', '2dd09c9d7c5d2a32', '1be2d0527ff983c7']],
  ['rusk/last-bore', 'hold', 2, ['1d34f93f44327f2f', 'd661fc1df62769c0', 'feabfd6fdd282eb6']],
  ['nacre/breakwater', 'open', 3, ['32bc0ea0cd8a09db', 'f1756227ef07b013', 'b4b05ddae4038685']],
  ['brindle/canvas-road', 'conquest', 4, ['e0cfdbcac9cf50ec', '10b07746d12b1dc6', '0a4c81fb88676f2e']],
  ['castor/rotor-beach', 'hold', 1, ['9b2c491c94ba7357', '8401e39ac167e482', 'd5ad846788b97074']],
  ['thorn/needle-field', 'open', 4, ['381e1c1129115485', '3d7ef298a51c0b0c', '184a41d1c637cb46']],
];
for (const [at, kind, level, marks] of pinned)
  test(`the ground of ${at} is the same to the byte wherever it is made`, () => {
    const made = survey({ at, kind, level, day: 20_000, won: 1, cause: { front: 0, sides } }),
      { region, land, orders } = groundFor(made, null);
    assert.deepEqual([mark(region.heights, region.lanes, region.reserved), mark(land), mark(orders)], marks);
  });

test('the circles of a region wider than a mission is ever made on come in the same order', () => {
  const { province, seed, shape } = landing('castor/rotor-beach')!,
    found = circles(generateRegion(province, seed, shape, 1472), random(1));
  assert.equal(mark(Float32Array.from(found.flatMap(({ x, z }) => [x, z]))), '26066b3bf1b4baf9');
});
