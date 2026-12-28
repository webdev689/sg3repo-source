import assert from 'node:assert/strict';
import { test } from 'node:test';
import { highway, isHighway, roadWidth } from './highways.ts';
import type { Road } from './layout.ts';

test('the through road crosses its junctions in either direction and stops at city streets and spurs', () => {
  const points = [
    [-640, 0],
    [0, 0],
    [460, 5],
    [765, 7],
    [520, 340],
    [1200, 0],
    [1760, 0],
  ];
  function link(from: number, to: number, minor = false, street = false): Road {
    const line = [from, to].map((id) => ({ x: points[id]![0]!, z: points[id]![1]!, y: 12, bridge: false }));
    return {
      from,
      to,
      line,
      minor,
      ...(street ? { street: true as const } : {}),
      length: Math.hypot(line[0]!.x - line[1]!.x, line[0]!.z - line[1]!.z),
    };
  }
  const op = { roads: [link(0, 1), link(2, 1), link(2, 3), link(2, 4), link(3, 5, true), link(5, 6, false, true)] };
  const marks = structuredClone(op.roads);
  const route = highway(op);
  assert.equal(highway({ ...op }), route);
  assert.deepEqual(
    op.roads.map((r) => isHighway(op, r)),
    [true, true, true, false, false, false],
  );
  assert.deepEqual(
    op.roads.map((r) => roadWidth(op, r)),
    [6.25, 6.25, 6.25, 5, 3.5, 5],
  );
  assert.equal(route.line.length, 4);
  assert.ok(route.legs.some((l) => l.reverse));
  assert.deepEqual(op.roads, marks);
  assert.equal(highway({ roads: [op.roads[4]!] }).length, 0);
});
