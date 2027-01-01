import assert from 'node:assert/strict';
import { test } from 'node:test';
import { runAt, shellAt } from './shellForTests.ts';

test("an enemy's sound is sent with its place, and the ear follows the player only while it may still play", () => {
  const { shell, score, clear } = shellAt('search');
  const tick = (t: number, yaw: number) => {
    const run = runAt('search');
    return { ...run, t, p: { ...run.p, x: 1, z: 2, yaw } };
  };
  shell.stepped(tick(10, 0), []);
  clear();
  shell.stepped(tick(10.1, 0), [{ kind: 'fx', name: 'husk', pan: 0.3, voice: 'husk', at: [5, 6] }]);
  assert.deepEqual(score, [
    { kind: 'ear', ear: { x: 1, z: 2, yaw: 0 } },
    { kind: 'fx', voice: 'husk', pan: 0.3, at: [5, 6] },
  ]);
  clear();
  shell.stepped(tick(10.2, 0), []);
  assert.deepEqual(score, [], 'standing still says nothing');
  shell.stepped(tick(10.3, 1), []);
  assert.deepEqual(score, [{ kind: 'ear', ear: { x: 1, z: 2, yaw: 1 } }]);
  clear();
  shell.stepped(tick(18.2, 2), []);
  assert.deepEqual(score, []);
});

test('a spatial troop shot uses the equipped frame at soldier level while the player keeps full gain', () => {
  const { shell, score, clear } = shellAt('search');
  const run = runAt('search');
  shell.stepped(run, []);
  clear();
  const time = run.t + 0.1;
  shell.stepped({ ...run, t: time }, [
    { kind: 'fx', name: 'jovianShot', voice: 'fireHorizonHigh', at: [4, 8], pan: 0.2 },
    { kind: 'fx', name: 'fireHorizonHigh', voice: 'fireHorizonHigh', pan: 0 },
  ]);
  assert.deepEqual(
    score.filter((entry) => entry.kind === 'fx'),
    [
      { kind: 'fx', voice: 'fireHorizonHigh', at: [4, 8], pan: 0.2, gain: 0.2, shot: { time, slot: null } },
      { kind: 'fx', voice: 'fireHorizonHigh', pan: 0, shot: time },
    ],
  );
});

test('starter and rotary rounds carry the firing clock, while the spin-down stays a regular effect', () => {
  const { shell, score, clear } = shellAt('search');
  const run = runAt('search');
  shell.stepped(run, []);
  clear();
  const names = ['auto', 'plasma', 'gun', 'beam', 'gatling', 'gatlingCoast'];
  const time = run.t + 0.15;
  shell.stepped(
    { ...run, t: time },
    names.map((voice) => ({ kind: 'fx' as const, name: voice, voice, pan: 0 })),
  );
  assert.deepEqual(
    score.filter((event) => event.kind === 'fx'),
    names.map((voice) => ({ kind: 'fx', voice, pan: 0, ...(voice === 'gatlingCoast' ? {} : { shot: time }) })),
  );
});
