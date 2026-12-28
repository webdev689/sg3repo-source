import assert from 'node:assert/strict';
import { test } from 'node:test';
import type { G, Point } from '../render/g.ts';
import { biomes, habitatAt } from './biomes.ts';
import { apron, settle } from './cityPlace.ts';
import type { Operation } from './layout.ts';
import { provinces } from './provinces.ts';
import { weatherRock } from './rockRelief.ts';
import { shelter, sheltered, shelterStone } from './shelters.ts';
import { strain, talus } from './strata.ts';
import type { Stand } from './structures.ts';

test('all 31 worlds change habitat with altitude, drainage and aspect, retaining individual soil responses', () => {
  const codes = new Set<string>();
  const names = new Set<string>();
  assert.deepEqual(Object.keys(biomes).sort(), provinces.map((p) => p.id).sort());
  for (const province of provinces) {
    const op = { province } as Operation;
    const shore = habitatAt(op, 0, 3, 0.05, 0.02, 0.84, 0.65);
    const bench = habitatAt(op, 0, 28, 0.1, 0.15, 0.27, 0.52);
    const crest = habitatAt(op, 0, 105, 0.6, -0.7, 0.11, 0.18);
    const shade = habitatAt(op, 0, 28, -0.1, -0.15, 0.27, 0.52);
    assert.ok(
      bench.sun > shade.sun && shore.wet > bench.wet && bench.soil > crest.soil && shore.fertile > crest.fertile,
      province.id,
    );
    assert.ok(shade.wet > bench.wet);
    for (const { name, wet, soil, sun, fertile, flora } of [shore, bench, crest]) {
      names.add(name);
      assert.ok([wet, soil, sun, fertile].every((n) => n >= 0 && n <= 1));
      assert.ok(flora >= 0.3 && flora <= 1.5);
    }
    const lift = strain(province, 345, 1, 0);
    const ridge = Array.from({ length: 100 }, (_, i) => lift(0, i * 12 - 600, 0.7, 95, 0.56));
    assert.ok(Math.max(...ridge) > 1 && Math.min(...ridge) < -0.3);
    assert.equal(lift(24, 18, 0.8, 3, 0.5), 0);
    codes.add([shore.flora, bench.flora, crest.flora, Math.max(...ridge)].join());
  }
  assert.equal(names.size, 93);
  assert.equal(codes.size, 31);
});

test('an unstable face sheds towards its foot in a fan and preserves sediment volume, roads and channel beds', () => {
  const n = 19,
    k = 9 * n + 9;
  const original = new Float32Array(n * n).fill(40);
  original[k + 1] = 22;
  original[k + n + 1] = 27;
  original[k - n + 1] = 28;
  const surface = original.slice(),
    lanes = new Float32Array(n * n).fill(128),
    occupied = new Uint8Array(n * n),
    flow = new Uint16Array((n + 32) ** 2);
  const first = talus(provinces[1], surface, n, lanes, occupied, flow);
  assert.ok(first[k]! < 0 && first[k + 1]! > 0 && first[k + n + 1]! > 0 && first[k - n + 1]! > 0);
  assert.ok(Math.abs(surface.reduce((a, b) => a + b, 0) - original.reduce((a, b) => a + b, 0)) < 0.0001);
  assert.deepEqual(talus(provinces[1], original.slice(), n, lanes, occupied, flow), first);
  lanes[k + 1] = 8;
  occupied[k + n + 1] = 1;
  flow[(9 + 16 - 1) * (n + 32) + 9 + 16 + 1] = 34 << 8;
  const intact = original.slice();
  talus(provinces[1], intact, n, lanes, occupied, flow);
  assert.deepEqual(intact, original);
});

test('rock weathering stops across the full rotated city apron, even where no vegetation was cleared', () => {
  const city = settle({ x: 8, z: -5, y: 40 }, 0.31, 111, 1);
  const n = 257,
    m = n + 32;
  const heights = new Float32Array(n * n).fill(40);
  const flow = new Uint16Array(m * m).fill(52 << 8);
  const { lift } = weatherRock(
    provinces[9],
    345,
    heights,
    new Float32Array(n * n).fill(128),
    new Uint8Array(n * n),
    [],
    { key: '', bed: new Float32Array(m * m), soil: new Float32Array(m * m), flow, catchment: new Uint8Array(m * m) },
    512,
    city,
  );
  let checked = 0;
  for (let j = 0; j < n; j++)
    for (let i = 0; i < n; i++) {
      const gap = city.gap(i * 4 - 512, j * 4 - 512);
      if (gap < 12 || gap > apron) continue;
      assert.equal(heights[j * n + i], 40);
      assert.equal(lift[j * n + i], 0);
      checked++;
    }
  assert.ok(checked > 100);
  assert.ok(heights.some((h) => h !== 40));
});

test('eroded cavities keep an open centre under a solid cap, with matching near and far contacts', () => {
  const n = 65,
    wear = new Uint8Array(n * n);
  const forms = new Set<string>();
  for (let seed = 0; seed < 1000 && forms.size < 3; seed++) {
    const grade = 0.17 + (0.19 * (seed % 4)) / 3;
    const op = {
      seed,
      province: provinces[7],
      height: (_x: number, z: number) => 60 + z * grade,
      roadDistance: () => 60,
      sites: [],
      heights: new Float32Array(n * n),
      detail: { deposit: new Int8Array(n * n) },
    } as unknown as Operation;
    const arch = shelter(op, wear, 0, 0, 128, 3);
    if (!arch || forms.has(arch.shape)) continue;
    assert.equal(shelter(op, wear, 0, 0, 128, 3), arch);
    assert.ok(sheltered(arch, arch.x, arch.z));
    forms.add(arch.shape);
    function inspect(far: boolean) {
      const boxes: Stand[] = [];
      const points: Point[] = [];
      const joint = new Set<Point>();
      const underside = new Set<Point>();
      const roofLevel = arch!.y + arch!.rise;
      const g = {
        quad(a: Point, b: Point, c: Point, d: Point) {
          points.push(a, b, c, d);
          if (a[1] === roofLevel) joint.add(a);
        },
        tri(a: Point, b: Point, c: Point) {
          points.push(a, b, c);
          if (a[1] === roofLevel && b[1] === roofLevel) underside.add(a);
        },
      } as unknown as G;
      shelterStone(op, arch!, g, far, (r) => boxes.push(r));
      assert.ok(points.length > 50 && points.every((p) => p.every(Number.isFinite)));
      assert.equal(joint.size, far ? 10 : 20);
      assert.ok(
        [...joint].every((p) => underside.has(p)),
        'the ceiling meets every edge of the lip',
      );
      return boxes;
    }
    const boxes = inspect(false);
    assert.deepEqual(boxes, inspect(true));
    const roof = boxes.find((b) => b.ceiling)!;
    assert.ok(roof.y - roof.h / 2 > arch.y + 3);
    assert.ok(
      boxes
        .filter((b) => !b.ceiling)
        .every((b) => Math.abs(b.x - arch.x) > b.w / 2 || Math.abs(b.z - arch.z) > b.d / 2),
    );
  }
  assert.equal(forms.size, 3);
});
