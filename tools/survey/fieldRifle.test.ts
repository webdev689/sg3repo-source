import assert from 'node:assert/strict';
import { test } from 'node:test';
import { canShoot, surveyHands } from './fieldRifle.ts';
import { pose } from '../../client/src/mission/arms/pose.ts';
import { EYE_FOV } from '../../client/src/mission/render/geometry.ts';

const eye = { x: 0, y: 1.7, z: 0, yaw: 0.03, pitch: -0.1 };
const ask = { epoch: 9, fieldTime: 1, steady: false, walk: true, gun: true, aim: false };
const shot = { kind: 'shot' as const, aim: [0.5, 0.5] as [number, number] };
const move = {
  driving: false,
  bob: Math.PI,
  walk: 1,
  sprint: true,
  travel: {
    kind: 'ground' as const,
    height: 0,
    tick: 20,
    armed: true,
    impact: 0,
    crouch: 0,
    low: false,
    ledge: 0,
    charge: 0,
  },
};

test('the Sentry fires on the impact frame, recoils after it and settles without moving the player', () => {
  const hands = surveyHands();
  const hit = hands({ ...ask, hit: shot }, eye)!;
  assert.equal(hit.state.action, 'fire');
  assert.equal(hit.state.age, 0);
  assert.equal(hit.eye.pitch, eye.pitch);
  assert.ok(hands({ ...ask, fieldTime: 1.06 }, eye)!.eye.pitch > eye.pitch);
  assert.equal(hands({ ...ask, fieldTime: 1.08, steady: true }, eye)!.eye.pitch, eye.pitch);
  const idle = hands({ ...ask, fieldTime: 2 }, eye)!;
  assert.equal(idle.state.action, 'idle');
  assert.equal(idle.eye.pitch, eye.pitch);
  assert.equal(idle.eye.fov, EYE_FOV);
});

test('the same traveller supplies the step, sprint, sight, stow and vehicle transitions', () => {
  const hands = surveyHands();
  const sprint = hands(ask, eye, move)!;
  assert.equal(sprint.state.sprint, true);
  assert.equal(sprint.state.stepPhase, 0.5);
  const aim = hands({ ...ask, aim: true }, eye, move)!;
  assert.equal(aim.state.sprint, false);
  assert.equal(aim.eye.fov, EYE_FOV - 0.35);
  const ledge = hands({ ...ask, aim: true }, eye, { ...move, travel: { ...move.travel, kind: 'climb' } })!;
  assert.equal(ledge.state.aim, 0);
  assert.equal(pose(ledge.state), null);
  hands({ ...ask, hit: shot }, eye);
  assert.equal(hands(ask, eye, { ...move, driving: true }), undefined);
  assert.equal(hands({ ...ask, fieldTime: 1.06 }, eye)!.state.action, 'idle');
  assert.equal(hands({ ...ask, gun: false }, eye), undefined);
  assert.equal(hands({ ...ask, walk: false }, eye), undefined);
});

test('a blocked trigger produces neither recoil nor a hit, then releases on landing', () => {
  const hands = surveyHands();
  for (const kind of ['climb', 'mantle'] as const) {
    const lifting = { ...move, travel: { ...move.travel, kind } };
    assert.equal(canShoot(lifting), false);
    assert.equal(hands({ ...ask, hit: shot }, eye, lifting)?.state.action, 'idle');
  }
  assert.equal(canShoot({ ...move, driving: true }), false);
  assert.equal(canShoot(move), true);
  assert.equal(hands({ ...ask, hit: shot }, eye, move)?.state.action, 'fire');
  assert.equal(canShoot(), true);
});
