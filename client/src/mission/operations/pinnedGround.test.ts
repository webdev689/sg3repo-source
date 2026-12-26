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
// A 1 km survey changes the eligible circles, so both orders and land change on open and Conquest missions.
// Region fingerprints and both entire Defense missions retain the original marks.
// On Chain Ridge and Canvas Road the order marks also pin the bends kept clear of blocked ground.
const pinned: readonly [Planned['at'], Planned['kind'], number, readonly [string, string, string]][] = [
  ['juniper/sower-fen', 'open', 0, ['de50d8d9f12ec802', '8df7337fdfe86b80', '3446421a9861cc62']],
  ['tern/chain-ridge', 'conquest', 1, ['45631b23a6407ca8', '112e2d58d31b521f', '61e631f22dbf832b']],
  ['rusk/last-bore', 'hold', 2, ['f12d33e231eddb12', '5d1d29a675f1b7a0', 'bb8aaf5235f70ace']],
  ['nacre/breakwater', 'open', 3, ['284d18fda99167bd', '59d83390a9561fc1', '6a42c9c41202cacd']],
  ['brindle/canvas-road', 'conquest', 4, ['424b99401cbf5d57', 'cd1b0a705e8377be', '7efb760f7e9cb750']],
  ['castor/rotor-beach', 'hold', 1, ['b7fbd7a9eb46ca3a', '4d850c2f42ec895b', 'd4d05f87b072c1d3']],
  ['thorn/needle-field', 'open', 4, ['842345e9d0131fa8', 'c4d4543c2c3b3515', 'a2d09dd3ae3f0c9d']],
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
  assert.equal(mark(Float32Array.from(found.flatMap(({ x, z }) => [x, z]))), 'ad67137882428a29');
});
