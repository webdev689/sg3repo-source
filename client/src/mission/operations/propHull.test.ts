import assert from 'node:assert/strict';
import { test } from 'node:test';
import { convexHull } from './propHull.ts';
import { Stands } from './structures.ts';

const flat = () => new Stands({ height: () => 0 });

function occupied({ found }: Stands, x: number, y: number, z: number) {
  return found.some((s) => {
    const c = Math.cos(s.yaw),
      t = Math.sin(s.yaw),
      dx = x - s.x,
      dz = z - s.z;
    return Math.abs(dx * c - dz * t) <= s.w / 2 && Math.abs(dx * t + dz * c) <= s.d / 2 && Math.abs(y - s.y) <= s.h / 2;
  });
}

test('a pitched panel keeps its visible edges, including on rotated and mirrored pads', () => {
  const pitch = 0.55,
    half = 0.3 * Math.cos(pitch) + 0.5 * Math.sin(pitch);
  for (const yaw of [0, 0.6, -1.2, 2.5]) {
    const pad = flat();
    pad.pen.box(10, 1, 20, 8, 1, 0.6, 1, yaw, pitch);
    assert.equal(pad.found.length, 1);
    const hit = (u: number, v: number) =>
      occupied(pad, 10 + u * Math.cos(yaw) + v * Math.sin(yaw), 1, 20 - u * Math.sin(yaw) + v * Math.cos(yaw));
    for (const side of [-1, 1]) {
      assert.ok(hit(3.95 * side, half - 0.01));
      assert.ok(!hit(3.95 * side, half + 0.01));
      assert.ok(!hit(4.05 * side, 0));
    }
  }
});

test('round foundations keep a solid core and leave their square corners clear', () => {
  const pad = flat();
  pad.pen.rod([10, -0.45, 20], [10, 0.78, 20], 3.81, 1, 10);
  for (let i = 0; i < 64; i++) {
    const angle = (i * Math.PI) / 32;
    for (const radius of [0, 1, 2.5, 3.75]) {
      assert.ok(occupied(pad, 10 + radius * Math.cos(angle), 0.6, 20 + radius * Math.sin(angle)));
    }
    assert.ok(!occupied(pad, 10 + 3.82 * Math.cos(angle), 0.6, 20 + 3.82 * Math.sin(angle)));
  }
});

test('a pipe across a yard follows its axis and stops at its ends', () => {
  const pad = flat();
  pad.pen.rod([-3, 1, -4], [3, 1, 4], 0.4, 1, 8);
  assert.equal(pad.found.length, 1);
  for (const side of [-1, 1]) {
    const hit = (along: number, across: number) =>
      occupied(pad, along * 0.6 - across * 0.8, 1, along * 0.8 + across * 0.6);
    assert.ok(hit(4.9 * side, 0.39));
    assert.ok(!hit(4.9 * side, 0.41));
    assert.ok(!hit(5.05 * side, 0));
  }
});

test('only the low section of a slanted sheet reaches a soldier, and suspended iron stays overhead', () => {
  const pad = flat();
  pad.pen.quad([-4, 0, -3], [4, 0, -3], [4, 4, 3], [-4, 4, 3], 1);
  assert.ok(occupied(pad, 0, 1, -1.5));
  assert.ok(!occupied(pad, 0, 1, 1.5));
  assert.ok(!occupied(pad, 0, 3, -1.5));
  pad.pen.rod([0, 8, -4], [0, 9, 4], 0.6, 1, 8);
  assert.equal(pad.found.length, 1);
  assert.equal(pad.tops.length, 1);
});

test('triangles keep their middle but shed the empty corners of a surrounding rectangle', () => {
  const pad = flat();
  pad.pen.tri([0, 1, -4], [8, 1, 0], [0, 1, 4], 1);
  assert.ok(occupied(pad, 3, 1, 0));
  assert.ok(!occupied(pad, 7, 1, 3));
});

test('duplicate, collinear and reversed vertices give the same outline', () => {
  const points = [
    [2, 2],
    [0, 2],
    [2, 0],
    [0, 0],
    [1, 1],
    [0, 0],
    [2, 1],
  ] as const;
  assert.deepEqual(convexHull(points), [
    [0, 0],
    [2, 0],
    [2, 2],
    [0, 2],
  ]);
  assert.deepEqual(convexHull(points), convexHull([...points].reverse()));
  assert.deepEqual(
    convexHull([
      [2, 0],
      [1, 0],
      [0, 0],
      [0, 0],
    ]),
    [
      [0, 0],
      [2, 0],
    ],
  );
  assert.deepEqual(
    convexHull([
      [2, 3],
      [2, 3],
    ]),
    [[2, 3]],
  );
  assert.deepEqual(convexHull([]), []);
});
