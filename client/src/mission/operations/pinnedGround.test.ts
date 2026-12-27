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
// Conquest outposts add solids and undiggable foundations. The supply finds move clear of the new cover.
// The region, heights, posts, landing pads and exit are unchanged on both fields.
// A road's bridges are solid. Breakwater's field has some, so its solids and the ways across it changed. Its region did
// not, nor did any field without a bridge.
// The AIR1 heights include the canopy, crystals and rock crowns. The preceding survey and orders stay intact.
// Extraction adds walkable storeys and indexed search furniture. The local garrison adds positions to open and
// hold orders, and destructible fieldworks and foundations between jobs. Region height and lane marks are unchanged.
// The land then ends with the terrain the aircraft fly over. Breakwater's bridges moved two of its loose finds.
const pinned: readonly [Planned['at'], Planned['kind'], number, readonly [string, string, string]][] = [
  ['juniper/sower-fen', 'open', 0, ['de50d8d9f12ec802', 'f62648ded0b80e5b', '63f5820e2b0d95ee']],
  ['tern/chain-ridge', 'conquest', 1, ['45631b23a6407ca8', '81a5c6de1b7cbcda', '5ac89bcd54e072f4']],
  ['rusk/last-bore', 'hold', 2, ['f12d33e231eddb12', 'dfe9c9fc0d6aa3ee', 'feabfd6fdd282eb6']],
  ['nacre/breakwater', 'open', 3, ['284d18fda99167bd', 'c49e7a298ad23f60', '708faba3080df361']],
  ['brindle/canvas-road', 'conquest', 4, ['424b99401cbf5d57', 'faef6a1ac46b6693', '10730a5ca8b022b7']],
  ['castor/rotor-beach', 'hold', 1, ['b7fbd7a9eb46ca3a', 'be6a9e99d2a8bd1e', 'd5ad846788b97074']],
  ['thorn/needle-field', 'open', 4, ['842345e9d0131fa8', '25d799b3cc6edc7e', '89fcf6927718244d']],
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
