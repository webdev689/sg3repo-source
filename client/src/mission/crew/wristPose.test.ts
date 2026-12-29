import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { test } from 'node:test';
import { validateRig, type Rig, type Vec } from './native.ts';
import { consolePose, projector, wristClock, wristPose } from './wristPose.ts';

test('the lift reverses without moving the cuff and the resting wrist emits no light', () => {
  for (let i = 0; i <= 100; i++) {
    const raising = wristClock(i / 100, 0);
    const lowering = wristClock(i / 100, 0, -1, true);
    assert.ok(Math.abs(raising.lift - lowering.lift) < 1e-9);
    assert.equal(lowering.reach, 0);
  }
  for (const closing of [false, true]) {
    const { light, lift, touch } = wristClock(0, 0, -1, closing);
    assert.deepEqual([light, lift, touch], [0, 0, 0]);
  }
});

test('row 14 and deliberate selections both press, then release without interrupting the scan', () => {
  const start = wristClock(5 / 6, 0);
  assert.deepEqual([start.frame, start.press, start.touch], [14, 1, 1]);
  for (let i = 0; i <= 24; i++) {
    const time = i * 0.09;
    for (const tap of [-1, 0.12, 0.32]) {
      const { frame, lift, light, touch, press } = wristClock(1, time, tap);
      assert.deepEqual([frame, lift, light], [11 + (i % 12), 1, 1]);
      assert.deepEqual([touch, press], tap === 0.12 ? [1, 1] : [0.82, 0]);
    }
  }
});

const stage = process.env.STARGRIM_REFERENCE;
if (stage) {
  const rig = validateRig(JSON.parse(readFileSync(join(stage, 'derived', 'commander', 'rig.json'), 'utf8')) as Rig);
  const length = (a: Vec, b: Vec) => Math.hypot(a[0] - b[0], a[1] - b[1], a[2] - b[2]);
  test('the planted console reach moves both hands from rest without jumping or stretching the forearms', () => {
    for (const [heading, rest] of rig.bones.idle[0]!.entries()) {
      const original = structuredClone(rest);
      for (const height of [32.5, 34]) {
        let prev = consolePose(rest, heading, 0, height);
        assert.equal(prev, rest);
        for (let i = 1; i <= 240; i++) {
          const pose = consolePose(rest, heading, i / 100, height);
          for (const [j, arm] of pose.limbs.entries()) {
            assert.ok(length(arm.hand, prev.limbs[j]!.hand) < 1);
            assert.ok(Math.abs(length(arm.E, arm.P) - 8.7) < 1e-9);
            assert.ok(Math.abs(length(arm.P, arm.hand) - 4.15) < 1e-9);
            assert.equal(arm.foot, rest.limbs[j]!.foot);
          }
          prev = pose;
        }
        const press = consolePose(rest, heading, 0.67, height);
        assert.ok(press.limbs[0].hand[2] > 19, 'reach the keys');
        assert.deepEqual(prev.limbs[1], press.limbs[1], 'brace against the console between taps');
      }
      assert.deepEqual(rest, original);
    }
  });

  test('all eight Commander views keep rigid links and a fixed projector throughout a tap', () => {
    for (const [heading, rest] of rig.bones.idle[0]!.entries()) {
      const original = structuredClone(rest);
      const locked = wristPose(rest, wristClock(1, 0), heading);
      const lens = projector(locked, heading);
      if (heading === 1) assert.deepEqual(lens, [59, 30]);
      for (let i = 0; i <= 30; i++) {
        const pose = wristPose(rest, wristClock(1, 1, i / 100), heading);
        assert.deepEqual(projector(pose, heading), lens);
        assert.deepEqual(pose.limbs[1], locked.limbs[1]);
        for (const arm of pose.limbs) {
          assert.ok(Math.abs(length(arm.shoulder, arm.E) - 8.45) < 1e-9);
          assert.ok(Math.abs(length(arm.E, arm.P) - 8.7) < 1e-9);
          assert.ok(Math.abs(length(arm.P, arm.hand) - 4.15) < 1e-9);
        }
      }
      assert.equal(wristPose(rest, wristClock(0, 0, -1, true), heading), rest);
      assert.deepEqual(rest, original);
    }
  });
} else test('the tests of the staged art', { skip: 'needs STARGRIM_REFERENCE' });
