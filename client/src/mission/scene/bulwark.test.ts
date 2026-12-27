import assert from 'node:assert/strict';
import { test } from 'node:test';
import type { Host, Player, Volley } from '../run.ts';
import { braced, carapace, lockAdvice } from './bulwark.ts';
import { bulwarkPose, bulwarkTime } from './shared.ts';

test('a strike uses the same contact cel and recovery clock under every attack curve', () => {
  const { contact, recover } = bulwarkTime;
  for (const [phase, halfway] of [0.5, 0.5, 0.5, 0.25, 0.75, 0.5].entries()) {
    const sample = (age: number) => bulwarkPose({ status: 'attack', volley: { phase }, age, hp: 120 } as Host, 0);
    assert.deepEqual(sample(contact / 2), ['attack', contact * halfway]);
    assert.deepEqual(sample(contact), ['attack', contact]);
    assert.deepEqual(sample(recover), ['attack', recover]);
    let last = 0;
    for (let frame = 0; frame <= 27; frame++) {
      const time = sample(frame / 60)[1];
      assert.ok(time >= last && time <= contact);
      last = time;
    }
  }
});

test('the lock identifies all six volleys and delays the jump prompt until a hop can clear the wave', () => {
  const advice = (phase: number, t: number, height: number, x = 0) =>
    lockAdvice(
      {
        phase,
        finish: 2,
        radius: 1,
        tracks: [
          [
            { x: 0, z: 0 },
            { x: 0, z: 5 },
          ],
        ],
      } as unknown as Volley,
      { x, z: 2, motion: { height } } as Player,
      t,
      'SPACE   JUMP',
    );
  for (const [phase, label] of ['STRIKE', 'RUPTURE', 'TRIPLE RIFT', 'LOW WAVE', 'CHARGE', 'CROSSCUT'].entries()) {
    if (phase !== 3) assert.equal(advice(phase, 1, 0).action, 'MOVE');
    assert.equal(advice(phase, 1, 0, 1.01).label, label + '   /   CLEAR');
    // The vault's blows, but for the low wave, catch a boost however high it is.
    for (const height of [1, 2]) assert.equal(advice(phase, 1.8, height).safe, phase === 3);
    assert.equal(advice(phase, 1.8, 0, 1).safe, false);
  }
  assert.equal(advice(3, 1, 0).label, 'LOW WAVE   /   GET READY');
  assert.equal(advice(3, 1.6, 0.24).label, 'LOW WAVE   /   SPACE   JUMP');
  assert.equal(advice(3, 1.9, 0.25).label, 'LOW WAVE   /   CLEAR');
});

test('the carapace has the same bounded window after either break and never covers a dead boss', () => {
  assert.equal(braced({ hp: 120 } as Host, 0.5), false);
  for (const mask of [1, 2, 3]) {
    const boss = { hp: 54, shattered: 0, mask } as Host;
    assert.equal(braced(boss, carapace - 1 / 60), true);
    assert.equal(braced(boss, carapace), false);
    assert.equal(braced({ ...boss, hp: 0 }, 0.3), false);
  }
});

test('a low wave on high ground distinguishes boots on the hill from a jump', () => {
  const p = { x: -55, z: 260, stam: 90, motion: { height: 28.1 } } as Player;
  const volley = { phase: 3, radius: 1, finish: 2, start: 0, power: 4, tracks: [[p, p]] } as const;
  assert.equal(lockAdvice(volley, p, 1.65, 'JUMP', 28.1).action, 'JUMP');
  assert.equal(lockAdvice(volley, p, 1.65, 'JUMP', 27.7).safe, true);
  const wading = { ...p, motion: { kind: 'jump', height: -0.1, velocity: -2, tick: 40 } } as Player;
  assert.equal(lockAdvice(volley, wading, 1.7, 'JUMP', -0.4).action, 'MOVE', 'a jump that ends too soon, in water');
});
