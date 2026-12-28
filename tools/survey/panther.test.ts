import assert from 'node:assert/strict';
import { test } from 'node:test';
import { bank, compose, move, tilt, turn } from '../../client/src/mission/field/pantherRig.ts';
import { basis } from '../../client/src/mission/render/geometry.ts';
import type { VehicleState } from '../../client/src/rules/vehicles.ts';
import { cockpitView } from './panther.ts';

test("a driver's seat follows the Panther's slope and bank, and looking about never moves the seat", () => {
  const car = { x: 21, y: 14, z: -48, yaw: 1.85, pitch: 0.18, roll: -0.23 } as VehicleState;
  const straight = cockpitView(car, { yaw: car.yaw, pitch: -0.12 });
  const turned = cockpitView(car, { yaw: car.yaw + 1.15, pitch: -0.32 });
  assert.deepEqual([straight.x, straight.y, straight.z], [turned.x, turned.y, turned.z]);
  const body = compose(turn(car.yaw), compose(tilt(car.pitch), bank(car.roll)));
  const { F, R, U } = basis(straight);
  for (const [actual, expected] of [
    [F, move(body, [0, 0, -1])],
    [R, body[0]],
    [U, body[1]],
  ] as const)
    actual.forEach((v, i) => assert.ok(Math.abs(v - expected[i]!) < 1e-7));
});

import { grips } from './wheelHands.ts';
import { wheelTurn } from '../../client/src/mission/vehicles/cabin.ts';
test('at each lock position the rim stays in its measured plane and the palms turn with it', () => {
  const car = { x: 21, y: 14, z: -48, yaw: 1.85, pitch: 0.18, roll: -0.23, steer: 0 } as VehicleState;
  const view = cockpitView(car, { yaw: car.yaw, pitch: -0.215 });
  const palm = (steer: number) => grips(view, { ...car, steer }, 768, 432);
  let last = Infinity;
  for (let i = -24; i <= 24; i++) {
    const steer = i / 24;
    const [x, y, z] = move(wheelTurn(steer), [0.225, 0, 0]);
    assert.ok(Math.abs(Math.hypot(x, y, z) - 0.225) < 1e-8);
    assert.ok(Math.abs(y * Math.sin(0.42) + z * Math.cos(0.42)) < 1e-7);
    const hands = palm(steer);
    assert.ok(hands.every((p) => p.depth > 0.3 && Number.isFinite(p.x + p.y)));
    assert.ok(hands[0]!.y < last || i === -24);
    last = hands[0]!.y;
  }
  const [l, r] = palm(0);
  assert.ok(Math.abs(l!.x + r!.x - 768) < 1e-6);
  assert.ok(Math.abs(l!.y - r!.y) < 1e-6);
});
