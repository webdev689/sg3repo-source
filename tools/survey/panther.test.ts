import assert from 'node:assert/strict';
import { test } from 'node:test';
import { bank, compose, move, tilt, turn } from '../../client/src/mission/field/pantherRig.ts';
import { basis } from '../../client/src/mission/render/geometry.ts';
import type { VehicleState } from '../../client/src/rules/vehicles.ts';
import { cockpitView, wheelPoses } from './panther.ts';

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

test('all 49 wheel positions stay on one sheet and turning the head leaves the grip at the column', () => {
  const layer = { width: 1344, height: 756 } as OffscreenCanvas;
  const grip = wheelPoses(layer);
  assert.equal(grip.poses.length, 49);
  for (const [index, pose] of grip.poses.entries()) {
    assert.equal(pose.texture, layer);
    assert.equal(pose.vertices.length, 48);
    for (let i = 0; i < 48; i += 8) {
      assert.equal(Math.floor(pose.vertices[i + 6]! * 7), index % 7);
      assert.ok(Math.abs(pose.vertices[i + 7]! * 7 - (Math.floor(index / 7) + 0.7)) < 0.31);
    }
  }
  const car = { x: 0, y: 0, z: 0, yaw: 0, pitch: 0, roll: 0 } as VehicleState;
  const front = cockpitView(car, { yaw: 0, pitch: -0.235 }, true);
  const side = cockpitView(car, { yaw: 1, pitch: -0.235 }, true);
  assert.deepEqual([front.x, front.y, front.z], grip.seat);
  assert.deepEqual([side.x, side.y, side.z], grip.seat);
  assert.ok(Math.abs(front.pitch - grip.pitch) < 1e-7);
  assert.ok(Math.abs(side.yaw - 1) < 1e-7);
  assert.throws(() => wheelPoses({ width: 0, height: 0 } as OffscreenCanvas), /Incomplete/);
});
