import assert from 'node:assert/strict';
import { test } from 'node:test';
import { FLOATS } from '../render/geometry.ts';
import { planCity } from './cityPlan.ts';
import { colony } from './colony.ts';
import type { Level } from './facades.ts';
import { ramparts, wallParts } from './ramparts.ts';
import { siteKit } from './siteKit.ts';
import { capture } from './meshForTests.ts';

const plan = planCity(7242),
  chain = wallParts(plan);
const south = plan.gates[0],
  breach = chain.findIndex((p) => !p.fixed),
  bay = chain[breach]!;

function draw(hp: (id: string) => number, seed = 38, angle = 0, level: Level = 0) {
  let mirror = 1;
  const data = capture((g) => {
    const kit = siteKit(g, 0, 0, 0, angle, seed);
    mirror = kit.mirror;
    ramparts(colony(kit, 'spore'), chain, hp, 0, chain.length, level);
  });
  return { data, mirror };
}

test('the wall closes on itself through four gates, whatever the size of the city', () => {
  for (const [seed, scale] of [
    [7242, 1],
    [5, 1.22],
    [90, 1],
  ] as const) {
    const city = planCity(seed, scale),
      parts = wallParts(city);
    assert.equal(parts.length, new Set(parts.map((p) => p.id)).size);
    const run = parts.filter((p) => !p.id.endsWith('-bridge'));
    const end = (p: (typeof run)[0], s: number) =>
      [p.x + (s * Math.cos(p.yaw) * p.w) / 2, p.z + (s * Math.sin(p.yaw) * p.w) / 2] as const;
    for (const [i, p] of run.entries()) {
      const next = run[(i + 1) % run.length]!,
        [x, z] = end(p, 1),
        [u, v] = end(next, -1);
      // Only a gate's own opening parts one piece from the next.
      const open = p.id.endsWith('-left') ? 12 : 0;
      assert.ok(Math.abs(Math.hypot(u - x, v - z) - open) < 1e-6, p.id + ' to ' + next.id);
    }
    const bays = parts.filter((p) => !p.fixed);
    assert.ok(bays.length > 60 && bays.every((p) => p.w > 6 && p.w < 13));
    assert.equal(parts.filter((p) => p.id.endsWith('-bridge') && p.y - p.h / 2 >= 8.2).length, 4);
  }
});

test('gate and breach remove all obstacles for both orientations of the same colony', () => {
  const orientations = new Set<number>();
  for (const [s, angle] of [
    [38, 0.76],
    [15897, -1.7],
    [1879, 2.1],
    [0, 0],
  ] as const) {
    const { data, mirror } = draw((id) => (id === bay.id ? 0 : 4), s, angle);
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
        assert.ok(Math.abs(x) < plan.half.x + 8 && Math.abs(z) < plan.half.z + 8);
        x0 = Math.min(x, x0);
        x1 = Math.max(x, x1);
        y0 = Math.min(y0, data[j + 1]!);
        z1 = Math.max(z1, z);
      }
      if (z1 < south.z - 6 || Math.abs(x0 - south.x) > 40) continue;
      assert.ok(x0 >= south.x + 5.9999 || x1 <= south.x - 5.9999 || y0 >= 8.1999, 'blocked gate');
      assert.ok(x0 >= bay.x + bay.w / 2 - 0.4 || x1 <= bay.x - bay.w / 2 + 0.4, 'unsupported trim across breach');
    }
  }
  assert.equal(orientations.size, 2);
});

test('weathering on every remaining bay survives consecutive hits without consuming a different random stream', () => {
  let after: number[] | undefined;
  const shapes = new Set<number>();
  for (const hp of [4, 3, 2, 1, 0]) {
    const { data } = draw((id) => (id === bay.id ? hp : 4));
    assert.ok(data.every(Number.isFinite));
    const tail = data.slice(-12000 * 3 * FLOATS);
    if (after) assert.deepEqual(tail, after);
    after = tail;
    shapes.add(data.length);
  }
  assert.ok(shapes.size >= 4);
  const size = (level: Level, hp: number) => draw(() => hp, 38, 0, level).data.length / (3 * FLOATS);
  assert.ok(size(0, 1) / chain.length < 440, 'damaged wall mesh budget');
  assert.ok(size(1, 4) < size(0, 4) * 0.5 && size(2, 4) < size(1, 4) * 0.7, 'further off costs less');
});
