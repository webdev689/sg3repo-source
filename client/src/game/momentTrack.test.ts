import assert from 'node:assert/strict';
import { test } from 'node:test';
import type { MissionEnemy } from '../rules/enemies.ts';
import type { MissionState } from '../rules/mission.ts';
import { MomentTrack } from './momentTrack.ts';

type Heard = [voice: string, pan: number, gain: number];
const ground = (low: boolean) => ({ kind: 'ground', low });

function mission() {
  const track = new MomentTrack();
  const heard: Heard[] = [];
  return (t: number, state: object = {}, person: object = {}) => {
    const run = {
      t,
      step: 'siege',
      dead: false,
      paused: false,
      host: [],
      p: { x: 0, z: 0, yaw: 0, hp: 100, motion: ground(false), ...person },
      ...state,
    } as unknown as MissionState;
    track.follow(run, (...said) => heard.push(said));
    return heard.splice(0);
  };
}
const foe = (kind: MissionEnemy['kind'], id: number, x: number, z: number, more: object = {}) => ({
  id,
  kind,
  x,
  z,
  hp: 10,
  t: 1,
  ...more,
});

test('an enemy is heard at each stride, the nearest of its kind, from its side and by its distance', () => {
  const tick = mission();
  assert.deepEqual(tick(0, { host: [foe('husk', 1, 4, 0), foe('husk', 2, 0, -9)] }), []);
  assert.deepEqual(tick(0.1, { host: [foe('husk', 1, 4, 0.5), foe('husk', 2, 0, -8.5)] }), [], 'half a stride');
  const [step, ...rest] = tick(0.2, { host: [foe('husk', 1, 4, 0), foe('husk', 2, 0, -8)] });
  assert.deepEqual(rest, []);
  assert.equal(step?.[0], 'foe.huskStep');
  assert.ok(Math.abs(step[1] - 0.8) < 1e-9, 'to the right');
  assert.equal(step[2], 0.5, 'at its half distance');
  assert.deepEqual(tick(0.3, { host: [foe('husk', 2, 0, -40)] }), [], 'too far off to hear');
  assert.deepEqual(tick(0.4, { host: [foe('husk', 2, 0, -2, { hp: 0 })] }), [], 'the fallen do not walk');
  tick(0.5, { host: [foe('husk', 3, 0, -3, { flicker: {} })] });
  assert.deepEqual(tick(0.6, { host: [foe('husk', 3, 0, -5, { flicker: {} })] }), [], 'a Flicker takes no steps');
});

test('a creature calls as it comes, each in its own time, and cries when hurt', () => {
  const tick = mission();
  const pack = (more: object = {}) => [foe('husk', 1, 0, -6, { hp: 10, ...more }), foe('skitter', 2, 3, -6)];
  const calls = new Map<string, number[]>();
  for (let t = 0; t < 60; t += 0.1)
    for (const [voice] of tick(t, { host: pack() })) calls.set(voice, [...(calls.get(voice) ?? []), t]);
  assert.deepEqual([...calls.keys()].sort(), ['foe.huskCall', 'foe.skitterCall']);
  for (const times of calls.values()) {
    const waits = times.slice(1).map((time, index) => time - times[index]!);
    assert.ok(
      waits.every((wait) => wait > 3.4 && wait < 7.2),
      waits.join(),
    );
    assert.ok(new Set(waits.map((wait) => wait.toFixed(1))).size > 3, 'never on a beat');
  }
  const names = (heard: Heard[]) => heard.map(([name]) => name);
  assert.deepEqual(names(tick(60, { host: pack({ hp: 6 }) })), ['foe.huskHurt']);
  assert.deepEqual(names(tick(60.1, { host: pack({ hp: 0 }) })), [], 'the dying cry is the rules to send');
  tick(61, { host: pack({ hp: 9, flicker: {} }) });
  assert.deepEqual(names(tick(61.1, { host: pack({ hp: 5, flicker: {} }) })), [], 'a Flicker has its own voice');
  tick(62, { host: [foe('husk', 1, 0, -40)] });
  assert.deepEqual(names(tick(62.1, { host: [foe('husk', 1, 0, -40, { hp: 5 })] })), [], 'too far off to hear');
  const crowd = (health: number) => [15, 4, 9].map((far, id) => foe('husk', id, 0, -far, { hp: health }));
  tick(63, { host: crowd(9) });
  const cries = tick(63.1, { host: crowd(5) });
  assert.deepEqual(cries, [['foe.huskHurt', 0, 0.8]], 'a crowd hurt at once is one cry, the nearest one');
});

test('a round is heard where it passes close, and not one that hits, stops short or passes wide', () => {
  const shot = (tracer: number[], fired: number) => ({
    host: [foe('soldier', 1, 0, -10, { rifle: { tracer, fired } })],
  });
  const tick = mission();
  tick(0.9);
  const [pass] = tick(1, shot([2, 1, 10], 1));
  assert.equal(pass?.[0], 'fight.near');
  assert.ok(pass[1] > 0);
  assert.deepEqual(tick(1.1, shot([2, 1, 10], 1)), [], 'the same round');
  assert.deepEqual(tick(1.2, shot([12, 1, 10], 1.2)), [], 'wide');
  assert.deepEqual(tick(1.3, shot([0, 1, -4], 1.3)), [], 'short');
  assert.deepEqual(
    tick(1.4, { ...shot([0, 1, 10], 1.4), incoming: [{ born: 1.4, bearing: 0, loss: 4 }] }),
    [],
    'a hit',
  );
});

test('the heart beats while health is low, and stops as it recovers or the player falls', () => {
  const tick = mission();
  const names = (heard: Heard[]) => heard.map(([name]) => name);
  tick(0.9);
  assert.deepEqual(names(tick(1, {}, { hp: 20 })), ['fight.low']);
  for (const t of [1.5, 2]) assert.deepEqual(tick(t, {}, { hp: 20 }), []);
  assert.deepEqual(names(tick(2.3, {}, { hp: 20 })), ['fight.low']);
  assert.deepEqual(tick(2.6, {}, { hp: 80 }), []);
  assert.deepEqual(names(tick(3, { dead: true }, { hp: 0 })), ['fight.defeat']);
  assert.deepEqual(tick(3.4, { dead: true }, { hp: 0 }), []);
  assert.deepEqual(tick(0, {}, { hp: 20 }), [], 'a run made again starts silent');
});

test('a crouch, an orbital call chosen or ready again and a drop landing are each heard once', () => {
  const tick = mission();
  const calls = (selected: number, wait: number) => ({ support: { selected, cooldown: [0, wait, 0, 0] } });
  const loot = { loot: { drops: [{ born: 1, x: 0, z: -5 }] } };
  tick(0, calls(0, 3));
  assert.deepEqual(tick(0.5, calls(0, 2), { motion: ground(true) }), [['move.crouch', 0, 1]]);
  assert.deepEqual(tick(0.6, calls(2, 2), { motion: ground(true) }), [['fight.pick', 0, 1]]);
  assert.deepEqual(tick(0.7, calls(2, 0), { motion: ground(true) }), [['fight.ready', 0, 1]]);
  assert.deepEqual(tick(1.3, { ...calls(0, 0), ...loot }, { motion: ground(true) }), []);
  assert.deepEqual(tick(1.4, { ...calls(0, 0), ...loot }, { motion: ground(true) }), [['loot.land', 0, 0.5]]);
  assert.deepEqual(tick(1.5, { ...calls(0, 0), ...loot }, { motion: ground(true) }), []);
});

test('a page that catches up with its mission hears nothing of what it missed but that the squad was lost', () => {
  const tick = mission();
  /** From one to the next a creature comes on and is hurt, a round passes, and the player crouches and picks. */
  const names = (t: number, far: number, low: boolean) =>
    tick(
      t,
      {
        host: [foe('skitter', 1, 0, -far, { hp: far, rifle: { tracer: [1, 1, 10], fired: t } })],
        support: { selected: low ? 1 : 2, cooldown: [low ? 0 : 1, 0, 0, 0] },
      },
      { motion: ground(low) },
    ).map(([voice]) => voice);
  names(0, 10, false);
  assert.deepEqual(names(4, 8, true), []);
  assert.deepEqual(names(8, 6, false), []);
  assert.deepEqual(names(9.5, 4, true), [], 'the last tick of it takes what is left');
  const now = ['foe.skitterRun', 'foe.skitterHurt', 'fight.near', 'move.crouch', 'fight.pick'];
  assert.deepEqual(names(9.6, 2, false), now);
  assert.deepEqual(tick(12, { dead: true }, { hp: 0 }), [['fight.defeat', 0, 1]]);
  assert.deepEqual(tick(14, { dead: true }, { hp: 0 }), []);
});

test('nothing is heard while the run is paused, or as it changes scene', () => {
  const tick = mission();
  tick(0.9);
  assert.deepEqual(tick(1, { paused: true }, { hp: 20 }), []);
  assert.deepEqual(tick(1.1, { step: 'boss' }, { hp: 20 }), []);
});

test('the closest audible pass wins from either army, on its original line and at the listener’s elevation', () => {
  const tick = mission();
  const shot = (id: number, x: number, y: number) =>
    foe('soldier', id, 70, 40, { rifle: { fired: 1, launch: [x, y, -11], tracer: [x, y, 12] } });
  const ear = { y: 22 };
  tick(0.9, {}, ear);
  const heard = tick(
    1,
    { host: [shot(1, 1.4, 22), shot(2, 0.1, 29)], conquest: { friends: [shot(3, -0.52, 22)] } },
    ear,
  );
  assert.equal(heard.length, 1);
  assert.equal(heard[0]![0], 'fight.near');
  assert.ok(heard[0]![1] < 0);
});

test('hard contacts ring at the actual point and time of impact, once only', () => {
  const tick = mission();
  const wall = {
    host: [
      foe('soldier', 1, -8, -3, { rifle: { fired: 1, launch: [-8, 22, -3], tracer: [2, 22, -3], impact: 'surface' } }),
    ],
  };
  const ear = { y: 22 };
  tick(0.9, {}, ear);
  assert.deepEqual(tick(1, wall, ear), []);
  assert.deepEqual(tick(1.06, wall, ear), []);
  const [hit] = tick(1.07, wall, ear);
  assert.equal(hit?.[0], 'ricochet');
  assert.ok(hit[1] > 0);
  assert.deepEqual(tick(1.09, wall, ear), []);
});

test('a passing patrol brings its own steps, passing fire and delayed impacts into a mission', () => {
  const tick = mission(),
    ear = { y: 22 };
  const patrol = (x: number, rifle?: object) => ({ front: { friends: [foe('soldier', 1, x, -3, { rifle })] } });
  assert.deepEqual(tick(0, patrol(-6), ear), []);
  const [step] = tick(0.5, patrol(-4.5), ear);
  assert.equal(step?.[0], 'foe.soldierStep');
  assert.ok(step[1] < 0);
  const shot = patrol(-4.5, { fired: 1, launch: [-4, 22, -3], tracer: [4, 22, 3], impact: 'surface' });
  assert.deepEqual(
    tick(1, shot, ear).map(([voice]) => voice),
    ['fight.near'],
  );
  assert.deepEqual(tick(1.06, shot, ear), []);
  const [hit] = tick(1.07, shot, ear);
  assert.equal(hit?.[0], 'ricochet');
  assert.ok(hit[1] > 0);
  assert.deepEqual(tick(1.2, shot, ear), []);
  assert.deepEqual(tick(2, {}, ear), []);
});

test('the knocks after a cut move along the passage once, without a late backlog', () => {
  const tick = mission();
  const heard = (t: number) => tick(t, { step: 'search', hollow: { beat: 2, since: t, cuts: 1 } }, { z: 417 });
  assert.deepEqual(heard(0.4), []);
  assert.equal(heard(0.5)[0]?.[0], 'doorHit1');
  assert.deepEqual(heard(0.7), []);
  assert.equal(heard(1)[0]?.[0], 'doorHit2');
  assert.deepEqual(heard(3.8), []);
});

test('a skipped render across a breach still delivers one glass cue, never one on a rewind', () => {
  const tick = mission();
  const hear = (t: number, beat: number, since: number) =>
    tick(t, { step: 'search', hollow: { beat, since, cuts: 3 } }, { z: 344 });
  assert.deepEqual(hear(10, 5, 8), []);
  assert.equal(hear(10.18, 6, 0.16)[0]?.[0], 'axis.crystal');
  assert.deepEqual(hear(10.21, 6, 0.19), []);
  assert.deepEqual(hear(10.26, 7, 0.02), []);
  assert.deepEqual(hear(10.35, 6, 0.17), []);
  assert.deepEqual(hear(10.45, 7, 0.64), []);
  assert.equal(hear(10.57, 7, 0.76)[0]?.[0], 'looseGlass');
  assert.deepEqual(hear(10.67, 7, 0.86), []);
});

test('an airborne Shrike never adds ground strides or a duplicate skitter cry to its room cues', () => {
  const tick = mission();
  for (let i = 0; i < 20; i++) {
    const flyer = foe('skitter', 2, 2 * (i % 2), -4, { shrike: {}, lift: 4, hp: 40 - i });
    assert.deepEqual(tick(i * 0.1, { host: [flyer] }), []);
  }
});

test('a flight calls once on a shared downstroke, only for the closest flying Shrike in reach', () => {
  const tick = mission();
  const wing = (t: number, phase = 'cruise', state: object = {}, more: object = {}) => {
    const air = { t, shrike: { phase }, lift: 4, ...more };
    return tick(t, { host: [foe('skitter', 1, -12, 0, air), foe('skitter', 2, 6, 0, air)], ...state });
  };
  // IDs 1 and 2 reach their sixth downstroke between 1 and 1.2 s.
  assert.deepEqual(wing(1), []);
  assert.deepEqual(wing(1.2), [['shrike.wing', 0.8, 0.5]]);
  assert.deepEqual(wing(1.21), []);
  assert.deepEqual(wing(1.35), []);
  assert.deepEqual(wing(2.32), [], 'no backlog after a late frame');
  assert.deepEqual(wing(2.52, 'charge'), [], 'leave the warning clear');
  assert.deepEqual(wing(3.64), []);
  assert.deepEqual(wing(3.84, 'stun'), []);
  assert.deepEqual(wing(4.96), []);
  assert.deepEqual(wing(5.16, 'cruise', {}, { hp: 0 }), []);
  assert.deepEqual(wing(6.28), []);
  assert.deepEqual(wing(6.48, 'cruise', {}, { x: 30 }), []);
});
