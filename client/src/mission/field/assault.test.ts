import assert from 'node:assert/strict';
import { test } from 'node:test';
import { pantherClock, pantherLine, passSpan, siegeSpan } from '../../platform/panthers.ts';
import type { G, Model, Picture, Point } from '../render/g.ts';
import { roadBearing } from '../scene/guidance.ts';
import { assault, mountPanther } from './assault.ts';
import { approach, assaultPose, hubs, onRoute, tyreRadius, wheel } from './pantherDrive.ts';
import { decodePanther, move, type Axes, type PantherRig } from './pantherRig.ts';
import { strikePoint } from './strike.ts';
import { treadMarks, surface } from './pantherTracks.ts';
import { height } from './ground.ts';

test('the road turn is tangent, the brakes bring each axle to rest, and no hull enters the yard or clips a neighbour', () => {
  const dt = 1 / 60;
  for (let frame = 0; frame <= 23 * 60; frame++) {
    const time = frame * dt;
    const vehicles = pantherLine.map((l) => approach(l, time));
    for (const [i, lane] of pantherLine.entries()) {
      const p = vehicles[i]!;
      const q = approach(lane, time + dt);
      for (const i of hubs.keys()) {
        const a = wheel(p, i),
          b = wheel(q, i);
        const dx = b.x - a.x,
          dz = b.z - a.z;
        // Only the turning portion of a frame contributes to the change of heading.
        const arc = q.u * q.path.length;
        const weight = p.straight > 0 ? arc / (p.straight + arc) : 1;
        const yaw = p.yaw + a.steer + (b.steer + q.yaw - p.yaw - a.steer) * 0.5 * weight;
        assert.ok(Math.abs(a.travel - b.travel - Math.hypot(dx, dz)) < 0.00015, 'wheel speed agrees with hub distance');
        assert.ok(Math.abs(Math.sin(yaw) * dz + Math.cos(yaw) * dx) < 0.00035, 'no sideways scrub');
      }
      if (Math.abs(p.x) <= 143) {
        assert.ok(p.z + 3.13 < -142, 'clear of the fence');
        assert.ok(Math.abs(height(p.x, p.z)) < 0.01);
      }
      for (const other of vehicles.slice(i + 1)) assert.ok(Math.hypot(p.x - other.x, p.z - other.z) > 6.25);
    }
  }
  for (const lane of pantherLine) {
    const before = approach(lane, lane.stop - 1);
    const at = approach(lane, lane.stop);
    assert.ok(before.braking > 0.8 && before.moving > 0);
    assert.equal(at.moving, 0);
    assert.equal(at.x, lane.x);
    assert.equal(at.z, lane.z);
    assert.equal(at.remaining, 0);
  }
});

test('three front plates stop in sequence and each turret covers the ring before the first shot', () => {
  for (const [i, lane] of pantherLine.entries()) {
    const onRoad = assaultPose(lane, lane.start);
    assert.equal(Math.abs(onRoad.gunYaw), 0);
    if (i) assert.ok(lane.stop > pantherLine[i - 1]!.stop);
    const armed = assaultPose(lane, siegeSpan);
    const yaw = armed.yaw + armed.gunYaw;
    assert.ok(-Math.cos(yaw) > 0.95);
    assert.ok(Math.abs(armed.x + (Math.sin(yaw) * (armed.z + 101)) / Math.cos(yaw)) < 0.001);
    assert.ok(armed.gunPitch < 0);
    assert.deepEqual(approach(lane, lane.stop + 1), approach(lane, siegeSpan));
  }
});

test('the pass uses the reserved round for each hull on either track and never replays during transfer', () => {
  assert.equal(pantherClock('pad', 19), -1);
  assert.equal(pantherClock('siege', 23), pantherClock('strafe', 0));
  assert.equal(pantherClock('strafe', passSpan), pantherClock('extract', 0));
  assert.equal(pantherClock('extract', 180), pantherClock('transit', 0.45));
  assert.equal(pantherClock('meeting', 0), -1);
  for (const lane of pantherLine) {
    const expected = [lane.x, 0.12, lane.z];
    const track = Array<[number, number] | null>(60).fill(null);
    track[lane.slot] = [lane.x, lane.z];
    for (const route of [[], track]) {
      assert.deepEqual(
        strikePoint(route, lane.slot % 2 ? -1 : 1, Math.floor(lane.slot / 2), () => 0),
        expected,
      );
    }
    const at = pantherClock('strafe', lane.hit);
    assert.ok(assaultPose(lane, at - 1 / 60).age < 0);
    assert.equal(assaultPose(lane, at).age, 0);
    assert.ok(assaultPose(lane, pantherClock('extract', 0)).age > 4);
  }
});

test('the temporary road bearing wraps cleanly without taking control of the camera', () => {
  const view = (yaw: number, t = 16) => roadBearing(t, { x: 0, z: -101, yaw });
  assert.equal(view(0, 15), null);
  assert.ok(view(0)! < 0); // The lead is still west of the ring.
  assert.equal(view(0, 20), 0);
  assert.ok(view(1.04)! < 0);
  assert.ok(Math.abs(view(1.04 - 2 * Math.PI)! - view(1.04)!) < 1e-12);
  assert.ok(view(-2)! > 0);
  assert.equal(view(1, 21), null);
});

test('the model loader separates seven pivot groups, refuses bad indices and shares one texture across all vehicles', () => {
  const picture = {} as Picture;
  const data = new ArrayBuffer(36 + 14 + 7 * 6);
  const v = new DataView(data);
  v.setUint32(0, 0x504e3133);
  v.setUint32(4, 1, true);
  for (let j = 0; j < 7; j++) v.setUint32(8 + j * 4, 3, true);
  v.setInt16(36, -11200, true);
  const rig = decodePanther(data, picture);
  assert.equal(Object.keys(rig).length, 7);
  for (const part of Object.values(rig)) {
    assert.equal(part.texture, picture);
    assert.equal(part.vertices.length, 24);
    assert.ok(Math.abs(part.vertices[0]! + 1.12) < 0.0001);
  }
  v.setUint16(50, 1, true);
  assert.throws(() => decodePanther(data, picture), /index/);
  assert.throws(() => decodePanther(data.slice(0, 48), picture), /Panther/);
});

test('the parked formation resubmits poses only, with no duplicate hull or gun on the first pass frame', () => {
  const rig = Object.fromEntries(
    ['hull', 'turret', 'barrel', 'fl', 'fr', 'rl', 'rr'].map((k) => [k, {}]),
  ) as PantherRig;
  const instances = new Map<Model, Point[]>();
  const g = {
    model(m: Model, _x: Point, _y: Point, _z: Point, p: Point) {
      const rows = instances.get(m) ?? [];
      rows.push(p);
      instances.set(m, rows);
    },
    quad() {},
    glow() {},
  } as unknown as G;
  assault(g, rig, 0, false, 170);
  assert.equal(instances.size, 0);
  assault(g, rig, siegeSpan, false, 193);
  assert.equal(instances.size, 7);
  for (const rows of instances.values()) assert.equal(rows.length, 3);
  assert.deepEqual(
    instances.get(rig.hull)?.map(([x, , z]) => [x, z]),
    [
      [0, -147],
      [-10, -149],
      [10, -149],
    ],
  );
});

test('marks end under the rear tyres at fractional frames and rebuild on a cold load', () => {
  for (const [index, lane] of pantherLine.entries()) {
    const marks = (remaining: number) => {
      const rows: Point[][] = [];
      const g = {
        quad(a: Point, b: Point, c: Point, d: Point) {
          rows.push([a, b, c, d]);
        },
      } as unknown as G;
      treadMarks(g, index, remaining);
      return rows;
    };
    assert.deepEqual(marks(15), []);
    const stopped = marks(0);
    for (const remaining of [14.29, 9.7, 7.2, 0.018, 0]) {
      const rows = marks(remaining);
      const path = onRoute(lane, remaining);
      for (const k of [0, 1]) {
        const [, , a, b] = rows[(rows.length * (k + 1)) / 2 - 1]!;
        const { x, z } = wheel(path, 2 + k);
        assert.ok(Math.hypot((a![0] + b![0]) / 2 - x, (a![2] + b![2]) / 2 - z) < 1e-8);
      }
      for (const row of rows)
        for (const [x, y, z] of row) {
          assert.ok(z < -142 && y > height(x, z));
          assert.ok(y > surface(z) && y < surface(z) + 0.01);
        }
    }
    assert.deepEqual(marks(0), stopped);
  }
});

test('Fletcher never separates a hub from its mount and the three damaged vehicles persist through extraction', () => {
  const rig = Object.fromEntries(
    ['hull', 'turret', 'barrel', ...hubs.map(([name]) => name)].map((k) => [k, {}]),
  ) as PantherRig;
  function capture(clock: number) {
    const parts = new Map<Model, { axes: Axes; pos: Point }[]>();
    const g = {
      model(m: Model, x: Point, y: Point, z: Point, pos: Point) {
        const rows = parts.get(m) ?? [];
        rows.push({ axes: [x, y, z], pos });
        parts.set(m, rows);
      },
      quad() {},
    } as unknown as G;
    for (const lane of pantherLine) mountPanther(g, rig, lane, assaultPose(lane, clock));
    return parts;
  }
  for (let i = 0; i < 180; i++) {
    const clock = siegeSpan + 1.51 + i / 120;
    const parts = capture(clock);
    for (const [id, u, w] of hubs) {
      for (const idx of pantherLine.keys()) {
        const part = parts.get(rig[id])![idx]!;
        const body = parts.get(rig.hull)![idx]!;
        const centre = move(part.axes, [u, tyreRadius, w], part.pos);
        const joint = move(body.axes, [u, tyreRadius, w], body.pos);
        assert.ok(centre[1] >= tyreRadius - 0.156);
        assert.ok(joint[1] - centre[1] < 0.092);
        assert.ok(centre[1] - joint[1] < 0.124);
        assert.ok(Math.hypot(centre[0] - joint[0], centre[2] - joint[2]) < 0.2);
      }
    }
  }
  const final = capture(pantherClock('extract', 0));
  const barrels = final.get(rig.barrel)!;
  assert.ok(barrels[0]!.axes[2][1] < -0.3 && barrels[2]!.axes[2][1] > 0.005);
  assert.deepEqual(capture(pantherClock('transit', 0.6)), final);
});
