import { test } from 'node:test';
import assert from 'node:assert/strict';
import { approach, basis, diff, dot, kestrel, type V } from './raumPath.ts';
import { position, shortest } from './raumData.ts';
import { missionTransfer, Passage } from './passage.ts';

test('the camera stops above the bridge while the launch continues through the channel', () => {
  const stop = approach(47);
  let previous = 0;
  for (let tick = 47 * 60; tick < 52.5 * 60; tick++) {
    const view = approach(tick / 60);
    assert.deepEqual(view.eye, stop.eye);
    assert.deepEqual(view.right, stop.right);
    assert.deepEqual(view.front, stop.front);
    assert.equal(view.fov, stop.fov);
    assert.ok(view.shuttle);
    const offset = diff(view.shuttle.slice(0, 3) as V, view.eye);
    const depth = dot(offset, view.front);
    assert.ok(depth > previous);
    assert.ok(Math.abs(dot(offset, view.up)) < depth * Math.tan(view.fov * 0.5));
    previous = depth;
  }
  // At the earlier scan the craft is still distinct against the buildings.
  assert.ok(previous > 1260 && previous < 1290);
  const lastClear = approach(51);
  const offsetLast = diff(lastClear.shuttle!.slice(0, 3) as V, lastClear.eye);
  assert.ok(dot(offsetLast, lastClear.front) > 1080);
});
test('the approach keeps a level orthonormal view in reduced motion and the flight stays in frame', () => {
  for (const steady of [false, true])
    for (let tick = 0; tick < 52.5 * 60; tick++) {
      const view = approach(tick / 60, steady);
      for (const axis of [view.front, view.right, view.up]) assert.ok(Math.abs(dot(axis, axis) - 1) < 1e-9);
      assert.ok(Math.abs(dot(view.up, view.front)) < 1e-9);
      if (steady) assert.equal(Math.abs(view.right[1]), 0);
      if (view.shuttle) {
        const offset = diff(view.shuttle.slice(0, 3) as V, view.eye);
        const half = dot(offset, view.front) * Math.tan(view.fov * 0.5);
        assert.ok(Math.abs(dot(offset, view.up)) < half * 0.78);
        assert.ok(Math.abs(dot(offset, view.right)) < (half * 16) / 9);
      }
    }
});
test('traffic uses the short rotation over north', () => {
  assert.ok(Math.abs(shortest(Math.PI - 0.01, -Math.PI + 0.01, 0.5) - Math.PI) < 1e-7);
});
test('a cold destination holds the covered frame, changes only once and blocks duplicate requests', () => {
  const passage = new Passage();
  let count = 0;
  assert.equal(passage.sample(1), -1);
  assert.ok(passage.begin(1, () => count++));
  assert.ok(!passage.begin(2, () => count++));
  assert.equal(passage.sample(2.5, false), 1.5);
  assert.equal(passage.sample(23.5, false), 1.5);
  assert.equal(count, 0);
  assert.equal(passage.sample(23.5), 1.5);
  assert.equal(count, 1);
  assert.ok(!passage.begin(24, () => count++));
  assert.equal(passage.sample(25.5), -1);
  assert.ok(passage.begin(26, () => count++));
  assert.equal(passage.sample(30), -1);
  assert.equal(count, 2);
});

test('the room swaps at full cover and releases the view before Venn finishes the first line', () => {
  assert.equal(missionTransfer('extract', 2), -1);
  assert.equal(missionTransfer('transit', 0), 0);
  assert.equal(missionTransfer('transit', 2.35), missionTransfer('meeting', 0));
  assert.equal(missionTransfer('meeting', 0), 1.5);
  assert.equal(missionTransfer('meeting', 1.2), -1);
  assert.equal(missionTransfer('orbit', 0), 1.5);
  assert.equal(missionTransfer('orbit', 0.9), -1);
  assert.equal(missionTransfer('orbit', 0.1, true), -1);
  assert.equal(missionTransfer('meeting', 0, true), 1.5);
  assert.equal(missionTransfer('title', 0), -1);
});

test('Iron Vow exits bow first, with Raum behind the viewer until the camera swings around', () => {
  const planet: V = [Math.sin(2.958) * Math.cos(0.076), -Math.sin(0.076), -Math.cos(2.958) * Math.cos(0.076)];
  const start = approach(2.65);
  assert.ok(start.hull);
  const axis = basis(start.hull[3], start.hull[4], start.hull[5])[0];
  assert.ok(dot(axis, start.front) > 0.997);
  assert.ok(dot(planet, start.front) < -0.95);
  assert.equal(approach(2.07).hull, null);
  const end = approach(11.64);
  assert.ok(end.hull);
  assert.ok(dot(planet, end.front) > 0.94);
  assert.ok(dot(start.front, end.front) < -0.85);
  assert.deepEqual(start.hull.slice(3), end.hull.slice(3));
  assert.ok(dot(planet, end.right) > 0);
  assert.ok(dot(diff(end.hull.slice(0, 3) as V, end.eye), end.right) < 0);
  for (let frame = 159; frame < 720; frame++) {
    const cam = approach(frame / 60);
    assert.ok(cam.hull);
    const centre = diff(cam.hull.slice(0, 3) as V, cam.eye);
    assert.ok(dot(centre, cam.front) > 235);
    const old = approach((frame - 1) / 60);
    assert.ok(dot(old.front, cam.front) > 0.9998);
  }
});

test('the heat shield, fins and swept wings clear the cinematic matte across landscape screens', () => {
  // Extreme points of the Kestrel mesh in local space. Match the renderer's
  // vertical expansion on tablets and the letterbox in the lens pass.
  const points: V[] = [
    [0, -1.2, -15.4],
    [0, 3.1, -8],
  ];
  for (const side of [-1, 1]) {
    points.push([12.24 * side, -1.67, 12.62], [6 * side, -2, 13.8], [8 * side, 6.41, 12.6]);
  }
  for (const steady of [false, true]) {
    for (let tick = 12 * 30; tick < 52.5 * 30; tick++) {
      const view = approach(tick / 30, steady);
      assert.ok(view.shuttle);
      for (const point of points) {
        const offset = diff(position(view.shuttle, point), view.eye);
        const half = dot(offset, view.front) * Math.tan(view.fov * 0.5);
        for (const aspect of [4 / 3, 16 / 9, 844 / 390, 2.4]) {
          const height = half * Math.max(1, 16 / 9 / aspect);
          assert.ok(Math.abs(dot(offset, view.right)) < height * aspect * 0.92);
          assert.ok(Math.abs(dot(offset, view.up)) < height * Math.min(1, aspect / 2.27) * 0.96);
        }
      }
    }
  }
});

test('entry sweeps from broadside to chase as the vehicle slows and follows its nose through the turns', () => {
  const forward = (t: number) => {
    const ship = kestrel(t);
    return basis(ship[3], ship[4], ship[5])[2];
  };
  const back = (t: number) => dot(approach(t).front, forward(t));
  assert.ok(Math.abs(back(21)) < 0.25);
  assert.ok(back(28) < -0.97);
  assert.ok(kestrel(28)[5] < -0.45 && kestrel(36)[5] > 0.5 && kestrel(41)[5] < -0.2);
  const stride = 1 / 60;
  let previous = approach(21);
  for (let tick = 21 * 60 + 1; tick < 52.5 * 60; tick++) {
    const t = tick * stride;
    const current = approach(t);
    assert.ok(dot(previous.front, current.front) > 0.99995);
    const ship = kestrel(t);
    assert.deepEqual(current.shuttle, ship);
    const before = kestrel(t - stride);
    const travel: V = [ship[0] - before[0], ship[1] - before[1], ship[2] - before[2]];
    const distance = Math.hypot(...travel);
    assert.ok(dot(forward(t), travel) < -0.992 * distance);
    assert.ok(travel[2] < 0);
    if (t < 22) assert.ok(distance / stride > 800);
    if (t > 37) assert.ok(distance / stride < 222);
    previous = current;
  }
});
