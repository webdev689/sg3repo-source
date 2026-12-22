import assert from 'node:assert/strict';
import { test } from 'node:test';
import { height, roadZ, xs, zs } from './ground.ts';
import { excavate } from './apron.ts';
import type { G, Picture } from '../render/g.ts';

test('the full playable apron edge and every convoy tyre meet the flat terrain', () => {
  for (let x = -48; x <= 48; x++) for (let z = -145; z <= -85; z++) assert.equal(height(x, z), 0);
  for (let x = -146; x <= 146; x++) for (let z = roadZ - 4; z <= roadZ + 4; z++) assert.equal(height(x, z) + 0, 0);
  assert.ok(xs[0]! < -820 && xs.at(-1)! > 820 && zs[0]! < -920 && zs.at(-1)! > 800);
});

test('feet and foundations interpolate the matching terrain triangle on both sides of the diagonal', () => {
  for (let i = 1; i < xs.length; i += 6)
    for (let j = 1; j < zs.length; j += 6) {
      const x = xs[i - 1]!,
        z = zs[j - 1]!,
        u = xs[i]!,
        v = zs[j]!;
      const diagonal = (height(x, v) + height(u, z)) * 0.5;
      for (const [a, b] of [
        [x, z],
        [u, v],
      ] as const) {
        const midpoint = height(0.5 * a + 0.25 * (x + u), 0.5 * b + 0.25 * (z + v));
        assert.ok(Math.abs(midpoint - (height(a, b) + diagonal) * 0.5) < 1e-9);
      }
    }
});

test('an impact straddling four cells cuts the physical depth without rescaling the peat or remeshing the basin', () => {
  let tiles = 0,
    area = 0,
    low = 1;
  const g: Pick<G, 'cache' | 'tile'> = {
    cache: (_key, draw) => draw(),
    tile(_texture, a, b, c, d, uv) {
      tiles++;
      assert.ok(uv);
      area += (b[0] - a[0]) * (d[2] - a[2]);
      for (const [p, u, v] of [
        [a, 0, 1],
        [b, 2, 1],
        [c, 2, 3],
        [d, 0, 3],
      ] as const) {
        assert.ok(Math.abs(uv[u] * 96 - 48 - p[0]) < 1e-8 && Math.abs(uv[v] * 60 - 145 - p[2]) < 1e-8);
        low = Math.min(low, p[1]);
      }
    },
  };
  const crater = { x: 12, z: -125, radius: 2, depth: 0.36 };
  excavate(
    g as G,
    {} as Picture,
    [crater],
    (x, z) => 0.36 * Math.max(0, 1 - ((x - 12) ** 2 + (z + 125) ** 2) / 4) ** 2,
  );
  assert.equal(tiles, 24 * 15 + 4 * (12 * 12 - 1));
  assert.ok(Math.abs(area - 96 * 60) < 1e-7);
  assert.equal(low, 0.001 - crater.depth);
});
