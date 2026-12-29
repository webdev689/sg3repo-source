import assert from 'node:assert/strict';
import { test } from 'node:test';
import type { Camera } from '../render/g.ts';
import { type Frame, outsideView, setFrame } from './frame.ts';
import { liftSeconds, lowerSeconds, type CarryPhase } from '../recovery.ts';
import { CarryCamera, carryPivot, missionView } from './perspective.ts';
import { rescueCamera } from './rescueCamera.ts';
import { REF_SCREEN } from './screen.ts';
import { angle } from './shared.ts';

const tick = 1 / 60;
function sample(phase: CarryPhase = 'carry', age = 3) {
  const p = { x: 0.4, y: 1.61, z: 430, yaw: 0, pitch: 0, vx: 0, vz: 0 };
  return {
    run: {
      step: 'search',
      rescue: { phase, age },
      p,
      aim: 0,
      t: 42,
      walls: [],
      cover: [],
      ramps: [],
      craters: [],
      gun: null,
    },
    g: {},
    prefs: { steady: false, assist: false },
    profile: {},
    screen: REF_SCREEN,
  } as unknown as Frame;
}
function distance(a: Camera, b: Camera) {
  return Math.hypot(a.x - b.x, a.y - b.y, a.z - b.z);
}
const open = () => 1;

test('only a carry leaves the pilot’s eyes, and every moment of one does, the wrist map open or not', () => {
  const f = sample();
  const eye = f.run.p;
  function check(outside: boolean) {
    setFrame(f);
    assert.equal(missionView(eye, f) !== eye, outside);
    assert.equal(outsideView, outside);
  }
  for (const phase of ['find', 'blast', 'aid', 'revive', 'loss', 'done'] as const) {
    f.run.rescue = { phase, age: 1 };
    check(false);
  }
  f.run.rescue = null;
  check(false);
  for (const phase of ['lift', 'carry', 'lower'] as const) {
    f.run.rescue = { phase, age: 1 };
    check(true);
    f.wrist = { active: true } as NonNullable<Frame['wrist']>;
    check(true);
    delete f.wrist;
  }
  f.run.step = 'breach';
  check(false);
});

test('the lens leaves the eyes on the lift, comes back into them for the blast, and never jumps between', () => {
  const f = sample('lift', 0);
  const { p, rescue } = f.run;
  Object.assign(p, { x: 0.39, z: 428.4, yaw: -0.4, pitch: -0.3 });
  const camera = new CarryCamera();
  const see = () => camera.view(rescueCamera(f.run, false) ?? p, f);
  assert.ok(distance(see(), p) < 1e-9);
  let last = see();
  const ages: [CarryPhase, number][] = [
    ['lift', liftSeconds],
    ['carry', 1],
    ['lower', lowerSeconds],
  ];
  for (const [phase, seconds] of ages) {
    for (let age = 0; age < seconds; age += tick) {
      Object.assign(rescue!, { phase, age });
      if (phase === 'lift') Object.assign(p, { x: 1.2, z: 427.45, yaw: 0, pitch: 0 });
      if (phase === 'lower') Object.assign(p, { x: -1.75, z: 430 });
      f.run.t += tick;
      const lens = see();
      if (phase === 'lift' && age === 0) {
        last = lens;
        continue;
      }
      if (phase === 'lower' && age === 0) last = lens;
      assert.ok(distance(lens, last) < 0.3, `${phase} ${age} moved ${distance(lens, last)}`);
      assert.ok(Math.abs(angle(lens.yaw - last.yaw)) < 0.12, `${phase} ${age} turned`);
      if (phase !== 'lift' || age > 0.3) assert.ok(camera.outside, `${phase} ${age} is outside`);
      last = lens;
    }
  }
  f.run.rescue = { phase: 'blast', age: 0 };
  const blast = rescueCamera(f.run, false)!;
  assert.equal(camera.view(blast, f), blast);
  assert.ok(distance(last, blast) < 0.05 && Math.abs(angle(last.yaw - blast.yaw)) < 0.02);
});

test('reduced motion cuts to the lens behind the pair and back', () => {
  for (const phase of ['lift', 'lower'] as const) {
    const f = sample(phase, phase === 'lift' ? 0 : lowerSeconds);
    f.prefs.steady = true;
    const eye = { ...f.run.p, x: -2 };
    assert.ok(distance(new CarryCamera().view(eye, f, open), eye) > 3);
  }
});

test('the lens follows a complete turn from straight behind in the open, and moves neither the pilot nor the clock', () => {
  const f = sample();
  const eye = f.run.p;
  const camera = new CarryCamera();
  const phase = { ...f.run.rescue };
  for (let turn = 0; turn < 8; turn++) {
    eye.yaw = (turn * Math.PI) / 4;
    const before = { ...eye };
    const c = camera.view(eye, f, open);
    const behind = (c.z - eye.z) * Math.cos(eye.yaw) - (c.x - eye.x) * Math.sin(eye.yaw);
    assert.ok(behind > 3.9 && Math.abs(angle(c.yaw - eye.yaw)) < 1e-9);
    assert.deepEqual(eye, before);
    f.run.t += 0.125;
  }
  assert.deepEqual(f.run.rescue, phase);
});

test('backed against any wall or corner of the bay, the lens swings aside and keeps the two of them in view', () => {
  for (let x = -2.7; x <= 2.7; x += 0.54) {
    for (let z = 426.55; z <= 431.75; z += 0.52) {
      // The wake chair stands here.
      if (Math.abs(x) < 0.86 && z > 430) continue;
      for (let turn = 0; turn < 16; turn++) {
        for (const pitch of [-0.7, 0, 0.6]) {
          const f = sample();
          Object.assign(f.run.p, { x, z, pitch, yaw: (turn * Math.PI) / 8 });
          const camera = new CarryCamera();
          const lens = camera.view(f.run.p, f);
          assert.ok(distance(lens, f.run.p) > 1.35, `${x} ${z} ${turn} ${pitch}`);
          assert.ok(camera.outside);
          assert.ok(Math.abs(lens.x) < 2.91 && lens.z > 426.5 && lens.z < 435.11 && lens.y > 0.14, 'inside the bay');
        }
      }
    }
  }
});

test('turning on the spot against a wall never closes the lens on the pair or throws it across the room', () => {
  for (const [x, z] of [
    [-2.7, 426.55],
    [2.7, 429],
    [0, 426.55],
    [2.7, 431.75],
    [-2.7, 430.9],
  ] as const) {
    for (const rate of [-Math.PI, Math.PI, 5]) {
      const f = sample();
      Object.assign(f.run.p, { x, z });
      const camera = new CarryCamera();
      let last = camera.view(f.run.p, f);
      for (let i = 0; i < 240; i++) {
        f.run.t += tick;
        f.run.p.yaw = angle(f.run.p.yaw + rate * tick);
        const lens = camera.view(f.run.p, f);
        assert.ok(camera.outside, `${x} ${z} at ${i}`);
        assert.ok(distance(lens, last) < 1.2, `${x} ${z} moved ${distance(lens, last)}`);
        last = lens;
      }
    }
  }
});

test('field pickup and set-down follow their own ground height', () => {
  const p = { x: 21, y: 5.61, z: -7, pitch: 0, yaw: 1 };
  const target = { x: 20, z: -8 };
  for (const phase of ['lift', 'lower'] as const) {
    const pivot = carryPivot(p, { phase, age: 1 }, target, 4);
    assert.deepEqual([pivot.x, pivot.y, pivot.z], [target.x, 5.61, target.z]);
  }
  assert.equal(carryPivot(p, { phase: 'carry', age: 1 }, target, 4), p);
});

test('only the playable bridge receives the commander lens, with the carry and field cameras kept separate', () => {
  const frame = sample();
  frame.run.rescue = null;
  const eye = frame.run.p;
  const deckCamera = { x: 0.54, y: 2.05, z: -3.07, yaw: 0, pitch: -0.22, fov: 1.095 };
  frame.deckCamera = deckCamera;
  assert.equal(missionView(eye, frame), eye);
  frame.run.step = 'orbit';
  assert.equal(missionView(eye, frame), deckCamera);
  assert.equal(outsideView, false);
  frame.field = {} as NonNullable<Frame['field']>;
  assert.equal(missionView(eye, frame), eye);
  delete frame.field;
  delete frame.deckCamera;
  assert.equal(missionView(eye, frame), eye);
});
