// Whose body a sound is told by, and where it is heard from.
import assert from 'node:assert/strict';
import { test } from 'node:test';
import type { Spot } from '../platform/messages.ts';
import { bodySound } from './bodySound.ts';
import type { FieldRun } from './menuState.ts';

const says = (voice: string, spot?: Spot) => ({
  ...{ kind: 'fx' as const, name: voice, pan: 0, voice },
  ...(spot && { at: spot }),
});
const pose = (kind: string, more: object = {}) => ({ kind, tick: 1, impact: 0, ...more });
const mate = (x: number, motion: object, foundry: string, seat?: number) => ({
  ...{ p: { x, z: 4, motion }, armory: { foundry } },
  ...(seat !== undefined && { seat }),
});
/** The player climbs, a friend beside them slides, and another stands farther off, with a recruit nearer to him. */
const run = {
  p: { motion: pose('climb') },
  profile: { starter: 'Dorset' },
  squad: {
    mates: [
      mate(3, pose('slide'), 'Jovian', 1),
      mate(20, pose('ground'), 'Saturnian', 2),
      mate(21, pose('jump'), 'Crimson'),
    ],
  },
} as unknown as FieldRun;

test('a step, a boost and a blade are told by the pose and the maker of whoever makes them, from where they are', () => {
  const heard = (voice: string, spot?: Spot) => bodySound(says(voice, spot), run).slice(2);
  assert.deepEqual(heard('step'), ['cloth', undefined]);
  assert.deepEqual(heard('dash'), ['dash', undefined]);
  assert.deepEqual(heard('bladeQuick'), ['bladeQuickDorset', undefined]);
  assert.deepEqual(heard('dash', [3, 4]), ['scrape', [3, 4]]);
  assert.deepEqual(heard('bladeQuick', [3, 4]), ['bladeQuickJovian', [3, 4]]);
  assert.deepEqual(heard('step', [21, 4]), ['step', [21, 4]], 'nobody plays the recruit, who says nothing');
  assert.deepEqual(heard('bladeQuick', [21, 4]), ['bladeQuickSaturnian', [21, 4]]);
  assert.deepEqual(bodySound(says('step', [3, 4]), null).slice(2), ['step', [3, 4]]);
});

test('the blade follows the active kit after a swap, with the right clock per soldier', () => {
  const paired = {
    ...run,
    gun: 'Gatling',
    armory: { foundry: 'Saturnian' },
    blade: { melee: 'shiv', action: 'quick' },
    squad: { mates: [{ ...mate(3, pose('ground'), 'Crimson', 1), blade: { melee: 'cleaver', action: 'heavy' } }] },
  } as unknown as FieldRun;
  assert.deepEqual(bodySound(says('bladeQuick'), paired).slice(2), ['bladeQuickSaturnian', undefined, 510 / 340]);
  assert.deepEqual(bodySound(says('bladeHeavy', [3, 4]), paired).slice(2), ['bladeHeavyCrimson', [3, 4], 950 / 1250]);
  assert.deepEqual(bodySound(says('bladeImpact'), paired).slice(2), ['bladeImpactSaturnian', undefined]);
  assert.equal(bodySound(says('bladeQuick'), { ...run, gun: 'Crimson' })[2], 'bladeQuickCrimson');
});

test('the Shrike warns and fires at its own position without changing a Flicker at the same time', () => {
  const spot: Spot = [-4, 9];
  for (const [name, voice, take] of [
    ['shrikeCharge', 'flickerCharge', 'shrike.lock'],
    ['shrikeFire', 'flickerFire', 'shrike.dive'],
  ] as const) {
    const event = { ...says(voice, spot), pan: -0.35 };
    assert.deepEqual(bodySound({ ...event, name }, run), [name, -0.35, take, spot]);
    assert.deepEqual(bodySound(event, run), [voice, -0.35, voice, spot]);
  }
});
