import assert from 'node:assert/strict';
import { test } from 'node:test';
import { colony } from './colony.ts';
import { siteKit } from './siteKit.ts';
import { ramparts, wallParts } from './ramparts.ts';
import { box, rod, face, FLOATS } from '../render/geometry.ts';
import type { G } from '../render/g.ts';

function draw(hp: (id: string) => number, seed = 38, angle = 0) {
  const data: number[] = [];
  const g: Pick<G, 'box' | 'quad' | 'tri' | 'rod'> = {
    box: (...args) => box(data, ...args),
    rod: (...args) => rod(data, ...args),
    quad: (...args) => face(data, ...args),
    tri: (a, b, c, t) => face(data, a, b, c, null, t),
  };
  const kit = siteKit(g as G, 0, 0, 0, angle, seed);
  ramparts(colony(kit, 'briar'), hp);
  return { data, mirror: kit.mirror };
}

test('thirty-six independent wall bays and four fixed bastions return to the jamb opposite the starting one', () => {
  const parts = wallParts();
  assert.equal(parts.length, new Set(parts.map((p) => p.id)).size);
  const bays = parts.filter((p) => !p.fixed);
  assert.equal(bays.length, 36);
  const called: string[] = [];
  draw((id) => {
    called.push(id);
    return 4;
  });
  assert.deepEqual(
    called,
    bays.map((p) => p.id),
  );
  let x = 13,
    z = 51;
  for (const p of parts.filter((p) => !p.id.startsWith('wall-gate-'))) {
    const dx = Math.cos(p.yaw) * p.w * 0.5,
      dz = Math.sin(p.yaw) * p.w * 0.5;
    assert.ok(Math.hypot(p.x - dx - x, p.z - dz - z) < 1e-7, p.id);
    x = p.x + dx;
    z = p.z + dz;
  }
  assert.ok(Math.hypot(x + 13, z - 51) < 1e-7);
  const gate = parts.find((p) => p.id === 'wall-gate-bridge')!;
  assert.ok(gate.fixed && gate.w === 12 && gate.y - gate.h / 2 >= 8.2);
});

test('gate and breach remove all obstacles for both orientations of the same colony', () => {
  const orientations = new Set<number>();
  for (const [s, angle] of [
    [38, 0.76],
    [15897, -1.7],
    [1879, 2.1],
    [0, 0],
  ] as const) {
    const { data, mirror } = draw((id) => (id === 'wall-front-0' ? 0 : 4), s, angle);
    orientations.add(mirror);
    const cos = Math.cos(angle),
      sin = Math.sin(angle);
    // Check all triangles, including long rails that could span the lane with neither end in it.
    for (let i = 0; i < data.length; i += FLOATS * 3) {
      let x0 = Infinity,
        x1 = -Infinity,
        y0 = Infinity,
        z1 = -Infinity;
      for (let j = i; j < i + 3 * FLOATS; j += FLOATS) {
        const x = mirror * (data[j]! * cos + data[j + 2]! * sin);
        const z = -data[j]! * sin + data[j + 2]! * cos;
        assert.ok(Math.hypot(x, z) < 72);
        x0 = Math.min(x, x0);
        x1 = Math.max(x, x1);
        y0 = Math.min(y0, data[j + 1]!);
        z1 = Math.max(z1, z);
      }
      if (z1 < 40) continue;
      assert.ok(x0 >= 5.9999 || x1 <= -5.9999 || y0 >= 8.1999, 'blocked gate');
      assert.ok(x0 >= 22.99 || x1 <= 13.3, 'unsupported trim across breach');
    }
  }
  assert.equal(orientations.size, 2);
});

test('weathering on every remaining bay survives consecutive hits without consuming a different random stream', () => {
  let after: number[] | undefined;
  const shapes = new Set<number>();
  for (const hp of [4, 3, 2, 1, 0]) {
    const { data } = draw((id) => (id === 'wall-front-0' ? hp : 4));
    assert.ok(data.every(Number.isFinite));
    const tail = data.slice(-12000 * 3 * FLOATS);
    if (after) assert.deepEqual(tail, after);
    after = tail;
    shapes.add(data.length);
  }
  assert.ok(shapes.size >= 4);
  const { data } = draw(() => 1);
  assert.ok(data.length / (3 * FLOATS) < 19000, 'damaged wall mesh budget');
});
