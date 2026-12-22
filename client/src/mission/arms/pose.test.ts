import assert from 'node:assert/strict';
import { test } from 'node:test';
import { guns, type Clip } from './guns.ts';
import { cycle, frame, muzzle, pose } from './pose.ts';
import { gait } from './firearmMotion.ts';
import { grip, horizon, windFrame } from './traversal.ts';

// The clips come with the art; these stand in for them.
const fire: Clip = {
  ms: [20, 20, 40],
  columns: 3,
  durationMs: 80,
  loop: false,
  recoilPx: [
    [2, -3],
    [5, -9],
    [0, 0],
  ],
};
guns['Crimson']!.clips = {
  Fire: fire,
  AimFire: {
    ...fire,
    recoilPx: [
      [0, -2],
      [0, -6],
      [0, 0],
    ],
  },
  Walk: { ms: [100, 100], columns: 2, durationMs: 200, loop: true },
};

test('a clip holds each cel for its milliseconds, a loop wraps and a one-shot holds its last', () => {
  assert.equal(frame(fire, 0), 0);
  assert.equal(frame(fire, 0.02), 1);
  assert.equal(frame(fire, 0.0399), 1);
  assert.equal(frame(fire, 5), 2);
  assert.equal(frame({ ms: [100, 100], columns: 2, durationMs: 200, loop: true }, 0.25), 0);
});

test('the muzzle is the gun port moved by the cel recoil, four overlay pixels a cel pixel', () => {
  const shot = { gun: 'Crimson', action: 'fire', aim: 0 };
  assert.deepEqual(muzzle({ ...shot, age: 0 }), [448, 236]);
  assert.deepEqual(muzzle({ ...shot, age: 0.02 }), [460, 212]);
  assert.deepEqual(muzzle({ ...shot, age: 1 }), [440, 248]);
  assert.deepEqual(muzzle({ ...shot, aim: 1, age: 0.02 }), [384, 212]);
});

test('without a gun the muzzle is the centre of the view', () => {
  assert.deepEqual(muzzle({ gun: null, action: 'idle', aim: 0 }), [384, 216]);
});

test("the Gatling's shots step through its nine bore poses", () => {
  assert.equal(cycle({ gun: 'Gatling', action: 'fire', aim: 0 }, 0.05), 0.24 + 0.05);
  assert.equal(cycle({ gun: 'Gatling', action: 'fire', aim: 0, ammo: 70 }, 0), 0.24 + 0.12);
  assert.equal(cycle({ gun: 'Gatling', action: 'fire', aim: 0, ammo: 62 }, 0), 0.24);
  assert.equal(cycle({ gun: 'Crimson', action: 'fire', aim: 0 }, 0.05), 0.05);
});

test('the hands leave the view for a throw and come back raised', () => {
  const s = { gun: 'Crimson', action: 'throw', aim: 0 };
  assert.deepEqual(pose({ ...s, age: 0.1 }), ['Lower', 0.1]);
  assert.equal(pose({ ...s, age: 0.5 }), null);
  assert.deepEqual(pose({ ...s, age: 1 }), ['Raise', 1 - 0.98]);
  assert.equal(pose({ ...s, action: 'frag', age: 0.9 }), null);
});

test('a walk follows the step phase, and a stopped gun rests on its ready pose', () => {
  assert.deepEqual(pose({ gun: 'Crimson', action: 'idle', aim: 0, walk: 1, stepPhase: 1.25 }), [
    'Walk',
    0.25 * 200 * 0.001,
  ]);
  assert.deepEqual(pose({ gun: 'Crimson', action: 'fire', aim: 1, age: 3 }), ['ADS', 0]);
  assert.deepEqual(pose({ gun: 'Crimson', action: 'idle', aim: 0, age: 3 }), ['Idle', 3]);
});

test('traversal keeps the fire port with the wrist and keeps aim and reduced motion steady', () => {
  const motion = {
    kind: 'jump' as const,
    tick: 27,
    height: 1,
    low: false,
    crouch: 0,
    ledge: 0,
    impact: 0,
    armed: false,
    charge: 1,
  };
  const shot = { gun: 'Crimson', action: 'fire', age: 0, aim: 0, motion };
  assert.deepEqual(muzzle(shot), [436, 292]);
  assert.deepEqual(muzzle({ ...shot, steady: true }), [448, 236]);
  assert.deepEqual(muzzle({ ...shot, aim: 1 }), [384, 228]);
  assert.deepEqual(horizon(motion, false, 1), { pitch: 0, fov: 0 });
  assert.deepEqual(horizon(motion, true, 0), { pitch: 0, fov: 0 });
  const jet = { ...motion, kind: 'boost' as const };
  assert.deepEqual(horizon(jet, false, 0), { pitch: Math.atan(3 / 96), fov: 0 });
  assert.equal(windFrame({ ...shot, motion: jet }), 9);
  assert.equal(windFrame({ ...shot, motion: jet, steady: true }), null);
  assert.equal(windFrame(shot), null);
});

test('the launch and recovery use the ready grip without adding idle sway or the last stride', () => {
  const carry = { gun: 'Gatling', action: 'idle', age: 0.5, aim: 0, sprint: true, walk: 1, stepPhase: 0.26 };
  const motion = { tick: 24, height: 0, low: false, crouch: 0, ledge: 0, impact: 0, armed: true, charge: 0 };
  for (const kind of ['jump', 'boost'] as const) {
    const air = { ...carry, motion: { ...motion, kind } };
    const land = { ...carry, motion: { ...motion, kind: 'ground' as const, landing: kind, tick: 6, impact: 0.5 } };
    for (const s of [air, land]) {
      assert.deepEqual(pose(s), ['Idle', 0]);
      assert.deepEqual(gait(s), [0, 0]);
      assert.deepEqual(gait({ ...s, walk: 0 }), [0, 0]);
      assert.deepEqual(grip({ ...s, aim: 1 }), [0, 0]);
      assert.deepEqual(grip({ ...s, steady: true }), [0, 0]);
    }
    assert.deepEqual(grip(land), kind === 'jump' ? [-1, 12] : [-2, 16]);
    assert.equal(windFrame(land), null);
  }
});

test('the weapon is stowed only while the hands are on the ledge', () => {
  for (const kind of ['mantle', 'climb'] as const) {
    const motion = { kind, tick: 3, height: 0, low: false, crouch: 0, ledge: 0, impact: 0, armed: true, charge: 1 };
    const shot = { gun: 'Crimson', action: 'idle', aim: 0, motion };
    assert.deepEqual(pose(shot), ['Lower', 3 / 30]);
    motion.tick = 5;
    assert.equal(pose(shot), null);
    motion.tick = (kind === 'climb' ? 50 : 30) - 6;
    assert.deepEqual(pose(shot), ['Raise', 0]);
  }
});
