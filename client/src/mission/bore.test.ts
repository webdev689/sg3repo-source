import { test } from 'node:test';
import assert from 'node:assert/strict';
import type { MissionState } from '../rules/mission.ts';
import { boreLook, firedLook } from './bore.ts';

const kick = { yaw: 0.025, pitch: 0.045, shotYaw: 0.18, shotPitch: -0.09, power: 0.75 };
const p = { yaw: 0.2, pitch: -0.11 } as MissionState['p'];

test('look input stays raw while the projected bore responds to counter-steering', () => {
  const input = Object.freeze({ yaw: -kick.yaw, pitch: -kick.pitch });
  assert.deepEqual(boreLook(input, kick), { yaw: 0, pitch: 0 });
  assert.deepEqual(boreLook(input, kick), { yaw: 0, pitch: 0 });
  assert.deepEqual(boreLook(input, undefined), input);
  assert.deepEqual(boreLook(p, kick), { yaw: p.yaw + kick.yaw, pitch: p.pitch + kick.pitch });
});

test('the range scores the fired ray, before kick and subsequent look movement', () => {
  assert.deepEqual(firedLook({ p, kick }), { yaw: kick.shotYaw, pitch: kick.shotPitch });
  assert.notDeepEqual(firedLook({ p, kick }), boreLook(p, kick));
  assert.deepEqual(firedLook({ p }), p);
});

test('the raised weapon obeys the same elevation bounds and yaw wrapping as the room', () => {
  const high = boreLook({ yaw: Math.PI - 0.01, pitch: 1.25 }, kick);
  assert.equal(high.pitch, 1.26);
  assert.ok(Math.abs(high.yaw - (0.015 - Math.PI)) < 1e-12);
});
