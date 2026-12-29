import { test } from 'node:test';
import assert from 'node:assert/strict';
import type { G, Point } from '../render/g.ts';
import { groundMark } from './groundMark.ts';
import { sample } from './land.ts';
import { plotDetail, snowShed } from './districts.ts';
import { provinces } from './provinces.ts';
import { generateRegion, type Region } from './regions.ts';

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
        assert.ok(Math.abs(height(x, z) + 0.008 - y) < 1e-6);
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
      if (Math.abs(region.height(x, z) + 0.008 - y) < 1e-3) laid.add(color as number);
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

test('haul roads meet the through pavement with a continuous flared apron on the graded land', () => {
  // The through road is a minor one, 3.5 m to its edge, across the way in at 118 m.
  const access = { x: 0, z: 118, y: 8.26, bridge: false };
  const op = {
    province: provinces[0],
    height: (x: number, z: number) => 0.1 * x + 0.07 * z,
    roads: [{ from: 0, to: 1, minor: true, length: 0, line: [access] }],
    roadDistance: (_x: number, z: number) => Math.abs(z - 118),
  } as unknown as Region;
  for (const kind of ['mine', 'power'] as const) {
    const faces: Point[][] = [];
    const tri: G['tri'] = (a, b, c) => {
      if (Math.abs(a[1] - op.height(a[0], a[2]) - 0.004) < 0.0001) faces.push([a, b, c]);
    };
    const g = new Proxy({} as G, { get: (_, name) => (name === 'tri' ? tri : () => {}) });
    plotDetail(g, op, {
      x: 0,
      y: 0,
      z: 0,
      kind,
      seed: 15,
      angle: 0,
      radius: 42,
      access,
    });
    const points = faces.flat();
    assert.equal(Math.max(...points.map((p) => p[2])), 114.5);
    assert.equal(Math.min(...points.map((p) => p[2])), 34);
    assert.ok(Math.max(...points.filter((p) => p[2] === 114.5).map((p) => p[0])) > 5.4);
    for (const [a, b, c] of faces as [Point, Point, Point][])
      assert.ok([a, b, c].every(([x, y, z]) => Math.abs(y - op.height(x, z) - 0.004) < 1e-6));
    // A section through the haul lane at every metre must cover all 8 m.
    for (let z = 34.5; z < 114; z++) {
      let width = 0;
      for (const face of faces) {
        const hits: number[] = [];
        face.forEach(([x, , v], i) => {
          const [u, , w] = face[(i + 1) % 3]!;
          if (v < z !== w < z) hits.push(x + ((u - x) * (z - v)) / (w - v));
        });
        if (hits.length === 2) width += Math.abs(hits[1]! - hits[0]!);
      }
      assert.ok(width > 8.1 && width < 12.5);
    }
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
