import assert from 'node:assert/strict';
import { test } from 'node:test';
import { outcrop } from './bedrock.ts';
import { histories } from './geology.ts';
import { formations } from './geography.ts';
import { noise } from './land.ts';
import { provinces, type Province } from './provinces.ts';

test('all the landable planets have distinct relief even on one seed and one formation', () => {
  const seed = 86219;
  const n = noise(seed);
  const section = (world: Province) => {
    const y = outcrop(world, seed, 'Timberline', 1, n);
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
