import assert from 'node:assert/strict';
import { test } from 'node:test';
import type { G, Picture, Point } from '../render/g.ts';
import { deckLevel, deckPatch } from './incline.ts';
import { courses } from './courses.ts';

const ramps = [-1, 1].flatMap((s) => [
  { x0: 13 * s - 1, x1: 13 * s + 1, y0: 1, y1: 1, z0: -31, z1: -16 },
  { x0: 11 * s - 1, x1: 11 * s + 1, y0: s < 0 ? 1 : 0, y1: s < 0 ? 0 : 1, z0: -31, z1: -16 },
  { x0: 15 * s - 1, x1: 15 * s + 1, y0: s < 0 ? 0 : 1, y1: s < 0 ? 1 : 0, z0: -31, z1: -16 },
]);

test('deck sampling respects both directions of travel, the landing and bay boundaries', () => {
  for (const s of [-1, 1]) {
    assert.equal(deckLevel(ramps, 10 * s, -24), 0);
    assert.equal(deckLevel(ramps, 10.5 * s, -24), 0.25);
    assert.equal(deckLevel(ramps, 12 * s, -24), 1);
    assert.equal(deckLevel(ramps, 13 * s, -24), 1);
    assert.equal(deckLevel(ramps, 14 * s, -24), 1);
    assert.equal(deckLevel(ramps, 15.5 * s, -24), 0.25);
    assert.equal(deckLevel(ramps, 16 * s, -24), 0);
    assert.equal(deckLevel(ramps, 13 * s, -40), 0);
  }
});

test('a single stamp crossing a whole bank has continuous UVs and never floats across its crown', () => {
  const edges: number[][] = [];
  const g = {
    tile(_image: Picture, p: Point, q: Point, r: Point, s: Point, uv: readonly number[]) {
      assert.equal(p[1], q[1]);
      assert.equal(r[1], s[1]);
      edges.push([p[0], p[1], s[0], s[1], ...uv]);
    },
  } as unknown as G;
  deckPatch(g, ramps, {} as Picture, 9, 17, -22, -26, 0.025);
  assert.deepEqual(edges, [
    [9, 0.025, 10, 0.025, 0, 0, 1, 0.125],
    [10, 0.025, 12, 1.025, 0, 0.125, 1, 0.375],
    [12, 1.025, 14, 1.025, 0, 0.375, 1, 0.625],
    [14, 1.025, 16, 0.025, 0, 0.625, 1, 0.875],
    [16, 0.025, 17, 0.025, 0, 0.875, 1, 1],
  ]);
});

test('all service lines give a boot clearance past the standing salvage panels', () => {
  for (const path of courses) {
    for (let i = 1; i < path.length; i++) {
      const [x, z] = path[i - 1]!,
        [u, v] = path[i]!;
      const center = z < -32 ? -40 : -24;
      assert.ok(x === u || z === v);
      const dx = Math.max(0, Math.min(Math.abs(x), Math.abs(u)) - 10, 10 - Math.max(Math.abs(x), Math.abs(u)));
      const dz = Math.max(0, Math.min(z, v) - center, center - Math.max(z, v));
      assert.ok(dx > 0.34 + 0.23 || dz > 1.92 + 0.23);
    }
  }
});
