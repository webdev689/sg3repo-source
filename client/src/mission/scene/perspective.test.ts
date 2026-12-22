import assert from 'node:assert/strict';
import { test } from 'node:test';
import type { Camera } from '../render/g.ts';
import { type Frame, outsideView, setFrame } from './frame.ts';
import { releaseWeight, takeWeight } from '../recovery.ts';
import { carryCamera } from './rescueCamera.ts';
import { carryPivot, FollowCamera, missionView } from './perspective.ts';
import { REF_SCREEN } from './screen.ts';

function sample(thirdPerson = true) {
  const p = { x: 1.2, y: 1.61, z: 427.45, yaw: 0, pitch: 0 };
  return {
    run: { step: 'search', p, aim: 0, t: 42, walls: [], cover: [], ramps: [], craters: [], gun: null },
    thirdPerson,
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

test('first-person sight correction never moves the shoulder or its collision probe', () => {
  const frame = sample(true);
  const anchor = frame.run.p;
  const eye = { ...anchor, pitch: 0.03, yaw: -0.02, shoulder: anchor };
  const normal = missionView(anchor, sample(true));
  assert.deepEqual(missionView(eye, frame), normal);
  assert.equal(outsideView, true);
  assert.equal(missionView(eye, sample(false)), eye);
  assert.equal(outsideView, false);
});

test('switches use simulation time, allow reversal and change neither movement nor aim', () => {
  const f = sample(false);
  const camera = new FollowCamera();
  const eye = f.run.p;
  const copy = { ...eye };
  const view = () => camera.view(eye, f, open);
  assert.equal(view(), eye);
  f.thirdPerson = true;
  assert.equal(view(), eye);
  f.run.t += 0.145;
  const partial = view();
  assert.ok(distance(eye, partial) > 1 && distance(eye, partial) < 3.3);
  assert.deepEqual(view(), partial);
  f.thirdPerson = false;
  f.run.t += 0.055;
  assert.ok(distance(eye, view()) < distance(eye, partial));
  f.run.t += 0.15;
  assert.equal(view(), eye);
  f.thirdPerson = true;
  f.prefs.steady = true;
  assert.ok(distance(eye, view()) > 3.5);
  assert.deepEqual(eye, copy);
});

test('right shoulder zoom keeps the hip sight, even when partially compressed by a wall', () => {
  const f = sample();
  const camera = new FollowCamera();
  const eye = f.run.p;
  f.run.gun = 'Crimson';
  const view = (amount = 1) =>
    camera.view(
      eye,
      f,
      () => amount,
      () => [eye.x, eye.y, eye.z - 8],
    );
  const hip = view();
  f.run.aim = 1;
  f.run.t += 0.2;
  const sight = view();
  const wall = view(0.7);
  assert.ok(hip.fov! > sight.fov! && distance(hip, eye) > distance(sight, eye));
  for (const c of [hip, sight, wall]) {
    assert.ok(c.x > eye.x && c.z > eye.z && c.y > eye.y);
    assert.ok(Math.abs(c.x + Math.tan(c.yaw) * (c.z - eye.z + 8) - eye.x) < 1e-6);
  }
  assert.ok(distance(wall, eye) < distance(sight, eye));
});

test('obstruction shortens the camera immediately and restores it gradually without changing the selection', () => {
  const f = sample();
  const camera = new FollowCamera();
  const eye = f.run.p;
  const view = (amount: number) => camera.view(eye, f, () => amount);
  const full = view(1);
  assert.equal(view(0.15), eye);
  f.run.t += 0.1;
  assert.equal(view(0.3), eye);
  f.run.t += 0.05;
  const recovering = view(1);
  assert.ok(distance(recovering, eye) > 1.2 && distance(recovering, eye) < 1.6);
  f.run.t += 0.3;
  assert.deepEqual(view(1), full);
  assert.equal(f.thirdPerson, true);
});

test('films, the wrist, death and the blast borrow the lens but never overwrite the session preference', () => {
  const f = sample();
  const eye = f.run.p;
  function check(expected: boolean) {
    setFrame(f);
    assert.equal(missionView(eye, f) !== eye, expected);
    assert.equal(outsideView, expected);
    assert.equal(f.thirdPerson, true);
  }
  check(true);
  f.run.step = 'wake';
  check(false);
  f.run.step = 'search';
  f.run.rescue = { phase: 'blast', age: 1 };
  check(false);
  f.run.rescue = { phase: 'carry', age: 0.4 };
  check(true);
  f.wrist = { active: true } as NonNullable<Frame['wrist']>;
  check(false);
  delete f.wrist;
  check(true);
  f.run.dead = 1;
  check(false);
  f.run.dead = 0;
  check(true);
  const first = sample(false);
  setFrame(first);
  assert.equal(missionView(first.run.p, first), first.run.p);
  assert.equal(outsideView, false);
});

test('load follows a complete turn and shares its switch timing with the normal player view', () => {
  const f = sample();
  const eye = f.run.p;
  const camera = new FollowCamera();
  f.run.rescue = { phase: 'carry', age: 0.9 };
  const phase = { ...f.run.rescue };
  for (let turn = 0; turn < 8; turn++) {
    eye.yaw = (turn * Math.PI) / 4;
    const c = camera.view(eye, f, open);
    const behind = (c.z - eye.z) * Math.cos(eye.yaw) - (c.x - eye.x) * Math.sin(eye.yaw);
    assert.ok(behind > 3.9 && c.yaw === eye.yaw);
    f.run.t += 0.125;
  }
  assert.deepEqual(f.run.rescue, phase);
});

test('field pickup and set-down follow their own ground height in both views', () => {
  const p = { x: 21, y: 5.61, z: -7, pitch: 0, yaw: 1 };
  const floor = 4;
  for (const phase of ['lift', 'lower'] as const) {
    const action = { phase, age: phase === 'lift' ? takeWeight : releaseWeight };
    const target = { x: 20, z: -8 };
    const eye = carryCamera(p, action, target, false, floor);
    assert.ok(Math.abs(eye.y - 5.08) < 1e-6);
    assert.ok(Math.abs(eye.z - (target.z + 0.91)) < 1e-6);
    assert.ok(Math.abs(eye.x - (target.x + (phase === 'lift' ? 0 : 0.22))) < 1e-6);
    const pivot = carryPivot(p, eye, action, target, floor);
    assert.deepEqual([pivot.x, pivot.y, pivot.z], [target.x, 5.61, target.z]);
  }
});

test('reduced motion keeps the wall hysteresis, so a door jamb cannot cut between views each tick', () => {
  const f = sample();
  f.prefs.steady = true;
  const camera = new FollowCamera();
  const eye = f.run.p;
  const length = distance(camera.view(eye, f, open), eye);
  for (const room of [1, 1.1, 1, 1.1, 1, 1.1]) {
    f.run.t += 1 / 60;
    assert.equal(
      camera.view(eye, f, () => room / length),
      eye,
    );
  }
});

test('a sight depth that jumps at an edge eases the lens instead of swinging it against the turn', () => {
  const f = sample();
  f.run.gun = 'Crimson';
  const eye = f.run.p;
  const at = (depth: number) => () => [eye.x, eye.y, eye.z - depth] as [number, number, number];
  const settled = (depth: number) => new FollowCamera().view(eye, f, open, at(depth)).yaw;
  const camera = new FollowCamera();
  const far = camera.view(eye, f, open, at(60)).yaw;
  const near = settled(4);
  f.run.t += 1 / 60;
  const next = camera.view(eye, f, open, at(4)).yaw;
  assert.ok(Math.abs(next - far) < 0.4 * Math.abs(near - far));
  for (let i = 0; i < 30; i++) {
    f.run.t += 1 / 60;
    camera.view(eye, f, open, at(4));
  }
  f.run.t += 1 / 60;
  assert.ok(Math.abs(camera.view(eye, f, open, at(4)).yaw - near) < 1e-3);
});
