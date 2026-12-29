import assert from 'node:assert/strict';
import { test } from 'node:test';
import { constant, one } from '../../../../shared/rustForTests.ts';
import type { VehicleState } from '../../rules/vehicles.ts';
import { bank, compose, move, tilt, turn } from '../field/pantherRig.ts';
import type { Point } from '../render/g.ts';
import { basis, project } from '../render/geometry.ts';
import { COLUMN, pictureOf, wheelLean, wheelPoses, wheelTurn } from './cabin.ts';
import { cockpitView, GRIP_CELL, PAN, pantherSeat, SEATS } from './pantherSeat.ts';

const car = { x: 1.22, y: 4.88, z: -20, yaw: 3, pitch: 0.23, roll: -0.16 } as VehicleState;
const body = compose(turn(car.yaw), compose(tilt(car.pitch), bank(car.roll)));
const base: Point = [car.x, car.y, car.z];
const look = { yaw: car.yaw, pitch: -0.235 };
const close = (a: Point, b: Point) => assert.ok(a.every((n, i) => Math.abs(n - b[i]!) < 1e-7));

test('the driver and three riders sit in their own chairs, facing the actual road on a slope', () => {
  const eyes = new Set<string>();
  for (const [chair, hips] of SEATS) {
    const cam = pantherSeat(car, look, chair);
    const at: Point = [cam.x, cam.y, cam.z];
    const [x, y, z] = move(body, hips, base);
    assert.ok(Math.hypot(at[0] - x, at[1] - y, at[2] - z) < 0.9 && at[1] - y > 0.6);
    assert.equal(cam.sheltered, true);
    eyes.add(JSON.stringify(at));
    const side = pantherSeat(car, { ...look, yaw: car.yaw - 2 * Math.PI + 1.13 }, chair);
    close(at, [side.x, side.y, side.z]);
    close(basis(cam).R, body[0]);
    close(basis(side).R, move(body, turn(1.13)[0]));
    close(basis(pantherSeat(car, look, chair, true)).F, body[2]);
  }
  assert.equal(eyes.size, 4);
});

test('all 49 driving hand frames are projected onto the physical rim through steering and head movement', () => {
  const texture = { width: GRIP_CELL.w * 7, height: GRIP_CELL.h * 7 } as OffscreenCanvas;
  const { poses, seat, pitch } = wheelPoses(texture);
  assert.equal(poses.length, 49);
  const film = compose(body, tilt(pitch));
  const origin = move(body, seat, base);
  const anchor = move(body, COLUMN, base);
  const sheetCam = cockpitView(car, look, true);
  for (let step = -24; step <= 24; step++) {
    const steer = step / 24;
    const rim = compose(body, compose(wheelTurn(steer), wheelLean()));
    const frame = pictureOf(0, 0, steer, 0);
    const { vertices } = poses[frame]!;
    assert.equal(Math.floor(vertices[6]! * 7), frame % 7);
    assert.equal(Math.floor(vertices[7]! * 7), Math.floor(frame / 7));
    for (const side of [-1, 1]) {
      const point = move(rim, [side * 0.215 * Math.cos(0.279), 0.215 * Math.sin(0.279), 0], anchor);
      const stamp = project(sheetCam, basis(sheetCam), ...point, 192, 108);
      const u = (stamp.x + 192 * (frame % 7)) / texture.width,
        v = (stamp.y + GRIP_CELL.h * Math.floor(frame / 7)) / texture.height;
      if (v > vertices[23]!) continue;
      const x = vertices[0]! + ((vertices[8]! - vertices[0]!) * (u - vertices[6]!)) / (vertices[14]! - vertices[6]!);
      const y = vertices[1]! + ((vertices[17]! - vertices[1]!) * (v - vertices[7]!)) / (vertices[23]! - vertices[7]!);
      const shadow = move(film, [x, y, vertices[2]!], origin);
      for (const [w, h, yaw] of [
        [800, 360, 0.26],
        [1024, 768, 0.34],
        [1440, 810, -0.2],
        [2560, 1080, -0.35],
      ] as const) {
        const cam = pantherSeat(car, { ...look, yaw: car.yaw + yaw }, 'wheel');
        const p = project(cam, basis(cam), ...point, w, h),
          q = project(cam, basis(cam), ...shadow, w, h);
        assert.ok(Math.hypot(p.x - q.x, p.y - q.y) < 0.01);
      }
    }
  }
});

test('the arm sheet ends below the frame at maximum downward gaze, even when looking through the side glass', () => {
  const texture = { width: GRIP_CELL.w * 7, height: GRIP_CELL.h * 7 } as OffscreenCanvas;
  const { poses, seat, pitch } = wheelPoses(texture);
  const plane = compose(body, tilt(pitch));
  const origin = move(body, seat, base);
  for (const aspect of [1, 4 / 3, 16 / 9, 2.35]) {
    for (const turn of [-1.56, -1, -0.6, 0, 0.6, 1, 1.56]) {
      const cam = pantherSeat(car, { yaw: car.yaw + turn, pitch: -1.14 }, 'wheel', false, aspect);
      for (const i of [16, 40]) {
        const v = poses[24]!.vertices;
        const point = move(plane, [v[i]!, v[i + 1]!, v[i + 2]!], origin);
        const at = project(cam, basis(cam), ...point, aspect * 540, 540);
        assert.ok(at.depth <= 0 || at.y > 540);
      }
    }
  }
});

test('a full turn through the rear window never jumps between side windows', () => {
  for (const [chair] of SEATS) {
    const behind = (delta: number) => pantherSeat(car, { ...look, yaw: car.yaw + Math.PI + delta }, chair);
    const from = behind(-1e-8),
      to = behind(1e-8);
    close(basis(from).F, basis(to).F);
    close([from.x, from.y, from.z], [to.x, to.y, to.z]);
  }
});

test('room tilt drives every seat continuously, from both side windows across the windscreen', () => {
  assert.deepEqual(constant('vehicle/seats.rs', 'LIFTS'), [-PAN.high, -PAN.low]);
  assert.equal(one('vehicle/seats.rs', 'LIFT'), -PAN.rest);
  const level = { ...car, pitch: 0, roll: 0 };
  for (const [chair] of SEATS) {
    for (const side of [-1.56, -0.83, 0, 0.83, 1.56]) {
      const head = (pitch: number) => pantherSeat(level, { yaw: car.yaw + side, pitch }, chair);
      const flat = head(PAN.rest).pitch;
      const delta = 1e-6;
      const left = (flat - head(PAN.rest - delta).pitch) / delta;
      const right = (head(PAN.rest + delta).pitch - flat) / delta;
      assert.ok(Math.abs(left - right) < 1e-4 && left > 0.1);
      let before = head(PAN.low).pitch;
      for (let i = 1; i <= 256; i++) {
        const cam = head(PAN.low + (i * (PAN.high - PAN.low)) / 256);
        assert.ok(cam.pitch > before && cam.fov! > 0.8);
        before = cam.pitch;
      }
      assert.ok(head(PAN.low).pitch < flat - 0.1);
      assert.ok(head(PAN.high).pitch > flat + 0.19);
    }
  }
});
