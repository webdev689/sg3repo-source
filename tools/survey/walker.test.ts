import assert from 'node:assert/strict';
import { test } from 'node:test';
import { deckOver } from '../../client/src/mission/operations/decks.ts';
import type { Site } from '../../client/src/mission/operations/layout.ts';
import { EYE_FOV } from '../../client/src/mission/render/geometry.ts';
import { stride } from './hands.ts';
import { placeWalker, walkingStart, walkEye } from './walker.ts';

const eye = { x: 0, y: 3.61, z: 0, yaw: 0, pitch: 1.2, fov: 0.83 };
const open = () => false;
const ground = { grade: () => 2, blocked: open };
const noDeck = () => undefined;
const close = (a: number, b: number) => assert.ok(Math.abs(a - b) < 1e-8, a + ' vs ' + b);

test('walking follows yaw without climbing the gaze, speeding up diagonally or losing the slow end of the stick', () => {
  for (const pitch of [-1.28, 0, 1.26]) {
    const cam = { ...eye, yaw: Math.PI / 2, pitch };
    const forward = stride(cam, 1, 0, 1, false),
      half = stride(cam, 1, 0, 0.5, false),
      diagonal = stride(cam, 1, 1, 1, true);
    close(forward.x, 3.95);
    close(forward.z, 0);
    close(half.x, 3.95 / 2);
    close(Math.hypot(diagonal.x, diagonal.z), 6.25);
    assert.equal(diagonal.y, eye.y);
    assert.equal(diagonal.pitch, pitch);
    assert.equal(diagonal.yaw, cam.yaw);
    close(stride(cam, 1, 0, -1, true).x, -3.95);
    close(stride(cam, 1, 1, 0, true).z, 3.95);
  }
});

test('a long frame slides along a narrow wall and follows changes to both the wall and the ground', () => {
  let wall = true;
  const field = { grade: (x: number) => 2 - 0.09 * x, blocked: (x: number) => wall && x >= 1 && x <= 1.2 };
  const target = { ...eye, x: 4, z: 3, yaw: 1.7, pitch: -0.1 },
    stopped = walkEye(field, open, eye, target);
  assert.ok(stopped.x < 1 && stopped.x > 0.8);
  close(stopped.z, 3);
  close(stopped.y, field.grade(stopped.x) + 1.61);
  assert.equal(stopped.fov, EYE_FOV);
  assert.equal(stopped.yaw, target.yaw);
  assert.equal(stopped.pitch, target.pitch);
  wall = false;
  const through = walkEye(field, open, stopped, target);
  close(through.x, 4);
  close(through.y, 2 - 0.36 + 1.61);
});

test('mountainsides, knee-deep water and abrupt drops have distinct limits', () => {
  const to = { ...eye, x: 9 };
  const hill = walkEye(ground, (x) => x > 3, eye, to);
  assert.ok(hill.x <= 3 && hill.x > 2.8);
  const sea = walkEye({ ...ground, grade: (x) => 2 - x }, open, eye, to);
  assert.ok(sea.x <= 2.5 && sea.x > 2.3);
  const cliff = walkEye({ ...ground, grade: (x) => (x > 4 ? 1 : 2) }, open, eye, to);
  assert.ok(cliff.x <= 4 && cliff.x > 3.8);
});

test('the same crossing supports a walker above and another below, without a jump at the edge', () => {
  const deck = deckOver([{ x: 5, y: 9.8, z: 0, w: 8, h: 0.4, d: 5, yaw: 0 }]),
    valley = { ...ground, grade: (x: number) => (x <= 1.5 || x >= 8.5 ? 10 : 2) };
  const on = walkEye(valley, () => false, { ...eye, y: 11.61 }, { ...eye, x: 5 }, deck);
  close(on.x, 5);
  close(on.y, 11.61);
  const over = walkEye(valley, open, on, { ...eye, x: 12 }, deck);
  close(over.x, 12);
  close(over.y, 11.61);
  const side = walkEye(valley, open, on, { ...on, z: 6 }, deck);
  assert.ok(side.z <= 2.5 && side.z > 2.3);
  const under = walkEye(valley, open, { ...eye, x: 5, z: -4 }, { ...eye, x: 5, z: 4 }, deck);
  close(under.z, 4);
  close(under.y, 3.61);
});

const insertion: Site = { x: 80, y: 2, z: 0, id: 1, angle: 0, kind: 'drop', priority: 'Insertion' };
const region = {
  radius: 100,
  height: ground.grade,
  itinerary: [insertion],
  roads: [
    {
      from: 0,
      to: 1,
      minor: true,
      length: 20,
      line: [60, 65, 70, 75, 80].map((x) => ({ x, y: 2, z: 0, bridge: false })),
    },
  ],
};

test('a flight ends on the nearest clear footing with the same heading, or on the access road from open sea', () => {
  const high = { ...eye, y: 490, yaw: 0.72, pitch: -0.21 };
  const here = placeWalker(region, ground, open, noDeck, high);
  assert.deepEqual(here, { ...high, y: 2 + 1.61, fov: EYE_FOV });
  const near = placeWalker(region, { ...ground, blocked: (x) => x < 1.5 }, (x, z) => x > 1.5 && z < 0, noDeck, high);
  assert.ok(near.x >= 1.5 && near.z >= 0 && Math.hypot(near.x, near.z) <= 2);
  const far = placeWalker(region, { grade: (x) => (x >= 60 ? 2 : -12), blocked: open }, open, noDeck, {
    ...high,
    x: -2500,
  });
  const start = walkingStart(region);
  close(far.x, start.x);
  close(far.y, 3.61);
  close(far.yaw, high.yaw);
  close(far.pitch, high.pitch);
  close(start.yaw, -Math.PI / 2);
});

test('landing over a steep flooded channel uses the bridge, and a blocked insertion road still finds footing', () => {
  const channel = { ...ground, grade: () => -10 };
  const deck = deckOver([{ x: 0, y: 6, z: 0, w: 8, h: 0.4, d: 5, yaw: 0 }]);
  const above = placeWalker(region, channel, () => true, deck, { ...eye, y: 100 });
  close(above.x, 0);
  close(above.z, 0);
  close(above.y, 6.2 + 1.61);
  const pier = placeWalker(region, { ...ground, blocked: (x) => x < 79 }, open, noDeck, {
    ...eye,
    x: Number.NaN,
    z: Infinity,
  });
  close(pier.x, 80);
  close(pier.z, 0);
  close(pier.y, 3.61);
});
