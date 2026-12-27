import { test } from 'node:test';
import assert from 'node:assert/strict';
import type { G, Point } from '../render/g.ts';
import { groundMark } from './groundMark.ts';
import { sample } from './land.ts';
import { plotDetail, snowShed } from './districts.ts';
import { provinces } from './provinces.ts';
import { generateRegion } from './regions.ts';

test('access tracks conform to the actual terrain triangles at arbitrary angles', () => {
  const field = Float32Array.from({ length: 25 }, (_, i) => 5 + Math.sin(i * 8.7) * 4);
  const height = (x: number, z: number) => sample(field, x, z, 5);
  for (const angle of [0, 0.38, Math.PI / 4, 1.21, Math.PI / 2, 2.53]) {
    const c = Math.cos(angle),
      s = Math.sin(angle);
    const mark = (u: number, w: number): Point => [u * c - w * s, 0, u * s + w * c];
    let total = 0;
    const g: Pick<G, 'tri'> = {
      tri(a, b, d) {
        const x = (a[0] + b[0] + d[0]) / 3,
          z = (a[2] + b[2] + d[2]) / 3,
          y = (a[1] + b[1] + d[1]) / 3;
        assert.ok(Math.abs(height(x, z) + 0.052 - y) < 1e-6);
        const area = Math.abs((b[0] - a[0]) * (d[2] - a[2]) - (b[2] - a[2]) * (d[0] - a[0])) / 2;
        assert.ok(area > 1e-9);
        total += area;
      },
    };
    groundMark(g, height, [mark(-0.75, -5), mark(0.75, -5), mark(0.75, 5), mark(-0.75, 5)], 0x35413f);
    assert.ok(Math.abs(total - 15) < 1e-6);
  }
});

test('a village lays only its wheel tracks over the ground, whatever the climate', () => {
  for (const climate of ['rain', 'dust'] as const) {
    const region = generateRegion(
        provinces.find((p) => p.climate === climate)!,
        1041,
      ),
      laid = new Set<number>();
    const tri: G['tri'] = ([x, y, z], _b, _c, color) => {
      if (Math.abs(region.height(x, z) + 0.052 - y) < 1e-3) laid.add(color as number);
    };
    const g = new Proxy({} as G, { get: (_, name) => (name === 'tri' ? tri : () => {}) });
    plotDetail(
      g,
      region,
      region.landmarks.find((h) => h.kind === 'village')!,
    );
    assert.deepEqual([...laid].sort(), [0x544b3f, 0x624e3a], climate);
  }
});

test('the mountain tunnel stripe replaces its share of the lining and port gaps are sealed', () => {
  const rows = Array.from({ length: 6 }, (_, i) => ({ x: 0, y: 3, z: -4 * i, bridge: false }));
  const faces: [number, number][] = [];
  let ends = 0;
  const g: Pick<G, 'quad' | 'tri' | 'rod'> = {
    quad(...args) {
      const [a, b, c, d] = args;
      if ([a, b, c, d].every((p) => p[2] === a[2])) ends++;
      if ([a, b, c, d].every((p) => p[0] === 8) && Math.min(a[2], b[2], c[2], d[2]) === -4)
        faces.push([Math.min(a[1], b[1], c[1], d[1]), Math.max(a[1], b[1], c[1], d[1])]);
    },
    tri() {},
    rod() {},
  };
  snowShed(g as G, rows);
  faces.sort((a, b) => a[0] - b[0]);
  assert.deepEqual(faces, [
    [1, 3.88],
    [3.88, 4.28],
    [4.28, 10],
  ]);
  assert.equal(ends, 8);
});
