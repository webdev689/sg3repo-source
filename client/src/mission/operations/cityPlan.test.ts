import assert from 'node:assert/strict';
import { test } from 'node:test';
import { cityParts } from './cityParts.ts';
import { cityGround, footprint, inside, middle, planCity, spanX, spanZ, type City, type Rect } from './cityPlan.ts';

const sizeFor = (i: number) => (i % 3 === 2 ? 1.22 : 1);
const cities = [7242, 1106, 5, 90, 31337, 8].map((seed, i) => planCity(seed, sizeFor(i)));
const lots = (city: City) => city.blocks.flatMap((b) => b.buildings);
const overlap = (a: Rect, b: Rect) =>
  Math.min(a.x1, b.x1) - Math.max(a.x0, b.x0) > 0.01 && Math.min(a.z1, b.z1) - Math.max(a.z0, b.z0) > 0.01;

test('streets, blocks and the cutting pave the whole city once', () => {
  for (const city of cities) {
    const { inner, streets, blocks, cut } = city;
    const deck = (x: number, z: number) => cut.bridges.some((b) => inside(b, x, z));
    let gaps = 0,
      twice = 0,
      all = 0;
    for (let x = -inner.x + 0.7; x < inner.x; x += 1.9)
      for (let z = -inner.z + 0.7; z < inner.z; z += 1.9) {
        const open = blocks.filter((r) => inside(r, x, z)).length + (inside(cut, x, z) && !deck(x, z) ? 1 : 0);
        const road = streets.some((r) => inside(r, x, z));
        if (!open && !road) gaps++;
        if (open > 1 || (open && road && !inside(cut, x, z))) twice++;
        all++;
      }
    assert.ok(all > 20_000);
    assert.equal(gaps, 0, `gaps in ${city.seed}`);
    assert.equal(twice, 0, `overlaps in ${city.seed}`);
  }
});

test('every building stands on its own lot, faces a street or an alley, and keeps the plaza and the roads clear', () => {
  for (const city of cities) {
    const all = lots(city);
    assert.ok(all.length > 90, String(all.length));
    assert.equal(new Set(all.map((b) => b.id)).size, all.length);
    for (const block of city.blocks)
      for (const [i, b] of block.buildings.entries()) {
        const f = footprint(b);
        assert.ok(
          f.x0 >= block.x0 && f.x1 <= block.x1 && f.z0 >= block.z0 && f.z1 <= block.z1,
          `${city.seed} lot ${b.id}`,
        );
        assert.ok(b.open[0]! > 0, `${city.seed} lot ${b.id} has no way in`);
        for (const other of block.buildings.slice(i + 1))
          assert.ok(!overlap(f, footprint(other)), `${b.id} on ${other.id}`);
        for (const alley of block.alleys) assert.ok(!overlap(f, alley), `${b.id} in an alley`);
      }
  }
});

test('each city has its five wards, one spire, its landmarks, a scar and a tapering skyline', () => {
  for (const city of cities) {
    const all = lots(city);
    assert.deepEqual([...new Set(city.blocks.map((b) => b.ward))].sort(), [
      'exchange',
      'freight',
      'housing',
      'industry',
      'market',
    ]);
    for (const form of ['spire', 'hall', 'plant', 'park', 'crater'] as const)
      assert.equal(all.filter((b) => b.form === form).length, 1, `${city.seed} ${form}`);
    const tall = (near: boolean) => {
      const some = all.filter((b) => Math.hypot(b.x - city.centre.x, b.z - city.centre.z) < 90 === near);
      return some.reduce((n, b) => n + b.floors, 0) / some.length;
    };
    assert.ok(tall(true) > tall(false) * 1.4, String(city.seed));
    assert.equal(Math.max(...all.map((b) => b.floors)), all.find((b) => b.form === 'spire')!.floors);
  }
});

test('the gates sit in their own walls with an open avenue behind each', () => {
  for (const city of cities) {
    const solid = cityParts(city);
    for (const g of city.gates) {
      const [dx, dz] = [-Math.sin(g.yaw), Math.cos(g.yaw)].map((v) => Math.round(v)) as [number, number];
      assert.equal(Math.abs(dx ? g.x : g.z), dx ? city.half.x : city.half.z);
      // A Panther's width, from outside the gate to the first corner past the wall road.
      for (let t = 30; t > -40; t -= 0.5) {
        const x = g.x + dx * t,
          z = g.z + dz * t;
        for (const p of solid) {
          if (p.y - p.h / 2 > 4.2) continue;
          const c = Math.cos(p.yaw),
            s = Math.sin(p.yaw);
          const u = (x - p.x) * c + (z - p.z) * s,
            v = (z - p.z) * c - (x - p.x) * s;
          assert.ok(
            Math.hypot(Math.max(0, Math.abs(u) - p.w / 2), Math.max(0, Math.abs(v) - p.d / 2)) > 1.9,
            `${g.name} blocked by ${p.id}`,
          );
        }
      }
    }
  }
});

test('the freight cutting is walked beneath its bridges, over them and down both ramps without a step', () => {
  for (const city of cities) {
    const { cut, inner } = city,
      { x } = middle(cut);
    assert.ok(cut.bridges.length >= 3 && spanZ(cut) > inner.z);
    for (const b of cut.bridges) {
      const { z } = middle(b);
      assert.equal(cityGround(city, x, z), 0);
      assert.equal(cityGround(city, x, z, -cut.depth), -cut.depth);
    }
    assert.equal(cut.ramps.length, 2);
    for (const r of cut.ramps) {
      const at = (z: number) => cityGround(city, middle(r).x, z);
      for (let z = r.z0 + 0.1; z < r.z1 - 0.6; z += 0.5) assert.ok(Math.abs(at(z + 0.5) - at(z)) < 0.12);
      assert.deepEqual(
        [r.from, r.to].sort((a, b) => a - b).map((v) => Math.round(v * 10) / 10),
        [-cut.depth, 0],
      );
      assert.ok(spanX(r) >= 4);
    }
  }
});

test('a seed always lays out the same city, and the next seed another', () => {
  assert.deepEqual(planCity(7242), planCity(7242));
  assert.notDeepEqual(planCity(7242).streets, planCity(7243).streets);
  assert.ok(planCity(5, 1.22).half.x > planCity(5).half.x);
});

test('every solid has a name of its own, a size and a place inside the walls or on the belt before a gate', () => {
  for (const [index, city] of cities.entries()) {
    const parts = cityParts(city);
    assert.equal(new Set(parts.map((p) => p.id)).size, parts.length);
    // Keep the ordinary city budget. Even the enlarged plan needs space for the surrounding region.
    const budget = sizeFor(index) === 1 ? 28_000 : 36_000;
    assert.ok(parts.length + city.rails.length * 4 < budget, String(parts.length));
    const sizes = new Map<string, number>();
    for (const p of parts) {
      if (p.built) {
        const count = (sizes.get(p.built.of) ?? 0) + 1;
        assert.ok(count <= 2048, p.built.of);
        sizes.set(p.built.of, count);
      }
      assert.ok(p.w > 0 && p.h > 0 && p.d > 0, p.id);
      // Only what the cutting is made of goes down below the street.
      assert.ok(p.y - p.h / 2 >= -0.001 || /^(cutting|parapet)-/.test(p.id), p.id);
      const edge = p.id.startsWith('post-') ? 25 : p.id.startsWith('checkpoint-') ? 17 : 4;
      assert.ok(Math.abs(p.x) <= city.half.x + edge && Math.abs(p.z) <= city.half.z + edge, p.id);
    }
    const docks = lots(city).filter((b) => b.dock && b.damage < 3);
    assert.ok(docks.length > 0);
    assert.equal(parts.filter((p) => p.id.startsWith('shutter-')).length, docks.length);
  }
});
