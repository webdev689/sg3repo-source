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
// The graded way in to every place is cut 20 m wide, not 12: an army could only go up most of them in file.
// The AIR1 heights include the canopy, crystals and rock crowns. The preceding survey and orders stay intact.
const pinned: readonly [Planned['at'], Planned['kind'], number, readonly [string, string, string]][] = [
  ['juniper/sower-fen', 'open', 0, ['1eab2700404c6e1e', 'a7d96227f0b27b3a', '3a06e25f46b90486']],
  ['tern/chain-ridge', 'conquest', 1, ['bdd825677467997c', '89890245e4c47201', 'd1ffc5266ced7bb9']],
  ['rusk/last-bore', 'hold', 2, ['1d34f93f44327f2f', '761987a9120da55d', 'bb8aaf5235f70ace']],
  ['nacre/breakwater', 'open', 3, ['32bc0ea0cd8a09db', 'feea426ce3c88619', '8aacedbb127db781']],
  ['brindle/canvas-road', 'conquest', 4, ['e0cfdbcac9cf50ec', '5ae3b760f8c499ba', '2db8c74216f4a7a8']],
  ['castor/rotor-beach', 'hold', 1, ['9b2c491c94ba7357', '6b2b4f7084572d01', 'd4d05f87b072c1d3']],
  ['thorn/needle-field', 'open', 4, ['381e1c1129115485', '71e56dc7cca8a28c', 'd7a289e84e788729']],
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
