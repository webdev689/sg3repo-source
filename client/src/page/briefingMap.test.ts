import assert from 'node:assert/strict';
import { test } from 'node:test';
import type { BriefMap } from '../platform/briefing.ts';
import { nearMark, onMap, paintMap } from './briefingMap.ts';

const map: BriefMap = {
  kind: 'open',
  level: 2,
  picture: {} as ImageBitmap,
  west: -500,
  north: -500,
  metres: 1000,
  middle: { x: 0, z: 0 },
  reach: 494,
  gates: [],
  posts: [],
  camps: [],
  exit: { x: 0, z: -460 },
  arrival: 60,
  jobs: [{ task: 'machine', name: 'Mill', x: 0, z: 462 }],
};

test('overlapping Company marks resolve to the closest landing, and a tied mark can be withdrawn', () => {
  const one = { mate: 0, name: 'One', x: 0, z: 0, yours: false };
  const two = { mate: 1, name: 'Two', x: 16, z: 0, yours: true };
  assert.equal(nearMark([one, two], two, map.reach), two);
  assert.equal(nearMark([one, two], { x: 8, z: 0 }, map.reach), two);
  assert.equal(nearMark([one, two], { x: 60, z: 0 }, map.reach), undefined);
});

test('the landing and Company pins fit at both rims and leave extraction and the job visible', () => {
  for (const [size, dense] of [
    [430, 2],
    [476, 1],
    [1032, 2],
  ] as const) {
    const k = dense * Math.max(0.78, size / dense / 560);
    const { across, down } = onMap(map, size);
    for (const z of [-484, 484]) {
      const drop = { x: 0, z, asked: { x: 0, z }, moved: 0 };
      const marks = ['Alpha', 'Beta', 'Gamma'].map((name, mate) => ({ name, mate, x: 0, z, yours: false }));
      const landing: { x: number; y: number; radius: number }[] = [];
      const pen = new Proxy(
        {
          canvas: { width: size },
          measureText: () => ({ width: 36 * k }),
          arc(x: number, y: number, radius: number) {
            if (Math.abs(radius - 8.5 * k * 1.2) < 1e-6) landing.push({ x, y, radius: 12.6 * k });
          },
        },
        { get: (target, key): unknown => Reflect.get(target, key) ?? (() => undefined) },
      ) as unknown as CanvasRenderingContext2D;
      const pins = paintMap(pen, { map, drop, marks }, size, dense);
      assert.ok(landing[0]);
      const labels = [landing[0], ...pins.map((pin) => pin.head)];
      assert.equal(labels.length, 4);
      const goal = z < 0 ? map.exit : map.jobs[0]!;
      for (const [i, { x, y, radius }] of labels.entries()) {
        assert.ok(Math.min(x, y, size - x, size - y) >= radius);
        assert.ok(Math.hypot(x - across(goal.x), y - down(goal.z)) >= radius + (z < 0 ? 8 : 12) * k);
        for (const other of labels.slice(0, i))
          assert.ok(Math.hypot(x - other.x, y - other.y) >= radius + other.radius);
      }
    }
  }
});
