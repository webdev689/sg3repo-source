import assert from 'node:assert/strict';
import { test } from 'node:test';
import { outcrop } from './bedrock.ts';
import { histories } from './geology.ts';
import { formations } from './geography.ts';
import { landscape, noise, step } from './land.ts';
import { band, grainBand } from './terrainBands.ts';
import { provinces, type Province } from './provinces.ts';

test('all the landable planets have distinct relief even on one seed and one formation', () => {
  const seed = 86219;
  const n = noise(seed);
  const section = (world: Province) => {
    const y = outcrop(world, seed, 'Timberline', 1, n);
    const { rock, x, z, spacing, dip, moisture } = y.bedding;
    assert.equal(rock, histories[world.id]!.rock);
    assert.ok(Math.abs(Math.hypot(x, z) - 1) < 1e-12);
    assert.ok(spacing > 2 && spacing < 9 && dip > 0 && dip < 1 && moisture > 0 && moisture <= 1);
    const line = [];
    for (let x = -860; x <= 860; x += 20) line.push(Math.round(y(x, 194) * 100));
    return line.join('/');
  };
  assert.deepEqual(Object.keys(histories).sort(), provinces.map((p) => p.id).sort());
  const first = provinces.map(section);
  assert.equal(new Set(first).size, provinces.length);
  assert.deepEqual(provinces.map(section), first);
});

test('the terrain family, planet and seed determine the rock before there is a road or order', () => {
  const seed = 4128609;
  const world = provinces[1];
  const signatures = new Set<string>();
  for (const shape of formations) {
    const y = outcrop(world, seed, shape, 1, noise(seed));
    let deep = Infinity,
      high = -Infinity;
    const samples = [];
    for (let z = -1088; z <= 1088; z += 32)
      for (let x = -1088; x <= 1088; x += 32) {
        const h = y(x, z);
        assert.ok(Number.isFinite(h) && h <= 327.67 && h >= -327.68);
        deep = Math.min(deep, h);
        high = Math.max(high, h);
        samples.push(Math.round(h));
      }
    if (['Rift canyon', 'Lava branches', 'Sea cliffs', 'Archipelago'].includes(shape)) assert.ok(deep < 0, shape);
    else assert.ok(deep > 0, shape);
    assert.ok(high > 35, shape);
    signatures.add(samples.join('/'));
  }
  assert.equal(signatures.size, formations.length);
});

test('scanlines agree bit for bit with individual roots and street samples, including across the origin', () => {
  const { n, grain } = landscape(77812);
  const count = 129,
    extent = ((count - 1) * step) / 2,
    grains = grainBand(n, count),
    strips = band(n, count, 9, 131, 1, 0),
    habitats = band(n, count, 131, 982);
  for (const z of [-512, -250, -36, -17, -12, -4, 0, 4, 8, 12, 16, 20, 25, 176, -12, -12]) {
    const row = grains(z),
      strip = strips(z),
      habitat = habitats(z);
    for (let i = 0; i < count; i++) {
      const x = i * step - extent;
      assert.equal(row[i], grain(x, z));
      assert.equal(strip[i], n(i, z, 9, 131));
      assert.equal(habitat[i], n(x, z, 131, 982));
    }
  }
});
