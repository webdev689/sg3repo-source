// Clip real static geometry, including bevels, signs, wires and trim, against
// the camera volume along the whole walk. First and last planes are inclusive.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import type { G, Point } from '../render/g.ts';
import { rod, box, face } from '../render/geometry.ts';
import { runs, section, type Stop } from '../passages.ts';
import type { Run } from '../run.ts';
import { torn, tornRoof } from './tornRoof.ts';
import { compartments } from './compartments.ts';
import { ducts } from './ducts.ts';
import { faultLights } from './ductScars.ts';
import { turbine } from './turbine.ts';
import { walkLife } from './walk.ts';

globalThis.OffscreenCanvas = class {
  // Only the static sign texture may request this paint surface.
  readonly getContext = (kind: string) => {
    assert.equal(kind, '2d');
    return { fillRect() {}, fillText() {} };
  };
} as unknown as typeof OffscreenCanvas;

type Plane = (p: Point) => number;
function planes(a: Stop, b: Stop): Plane[] {
  const coord = (v: 'x' | 'r' | 'y', p: Point) => a[v] + ((b[v] - a[v]) * (p[2] - a.z)) / (b.z - a.z);
  // A player stays 34 cm from the side. Test with 8 cm additional clearance for
  // the near plane. Cover the full range of slide, jump, boost and standing eyes.
  return [
    (p) => a.z - p[2],
    (p) => p[2] - b.z,
    (p) => p[1] - coord('y', p) - 0.97,
    (p) => coord('y', p) + 3.31 - p[1],
    (p) => coord('x', p) + coord('r', p) - 0.26 - p[0],
    (p) => p[0] - coord('x', p) + coord('r', p) - 0.26,
  ];
}
function overlap(poly: Point[], planes: Plane[]) {
  for (const gap of planes) {
    if (poly.every((p) => gap(p) < 0)) return false;
    if (poly.every((p) => gap(p) >= 0)) continue;
    const next: Point[] = [];
    let prev = poly[poly.length - 1]!;
    for (const p of poly) {
      const left = gap(prev),
        right = gap(p);
      if (left < 0 !== right < 0) {
        const f = left / (left - right);
        next.push([prev[0] + (p[0] - prev[0]) * f, prev[1] + (p[1] - prev[1]) * f, prev[2] + (p[2] - prev[2]) * f]);
      }
      if (right >= 0) next.push(p);
      prev = p;
    }
    poly = next;
  }
  return poly.length > 0;
}

test('no solid face enters the pilot camera between any two cross sections', () => {
  const slices = runs.flatMap((run) => run.slice(1).map((b, i) => ({ a: run[i]!, b, planes: planes(run[i]!, b) })));
  const buffer: number[] = [],
    cache = new Set<string>(),
    hits = new Map<string, string>();
  const decks: Point[][] = [];
  let count = 0;
  // Tells whether anything in the buffer enters the camera's volume, empties it, and counts its triangles.
  const clear = (key: string, still: boolean) => {
    assert.equal(buffer.length % 24, 0);
    assert.ok(buffer.every(Number.isFinite), key);
    const point = (i: number): Point => [buffer[i]!, buffer[i + 1]!, buffer[i + 2]!];
    for (let i = 0; i < buffer.length; i += 24) {
      const ps = [point(i), point(i + 8), point(i + 16)];
      const lo = Math.min(...ps.map((p) => p[2])),
        hi = Math.max(...ps.map((p) => p[2]));
      const slice = section((lo + hi) / 2);
      if (still && slice && ps.every((p) => Math.abs((section(p[2])?.y ?? -100) - p[1]) < 0.00001)) decks.push(ps);
      // Water and grit fall through it. Nothing longer than a hand does.
      if (!still && ps.every((p, k) => Math.hypot(...p.map((v, j) => v - ps[(k + 1) % 3]![j]!)) < 0.09)) continue;
      for (const range of slices)
        if (hi >= range.b.z && lo <= range.a.z && overlap(ps, range.planes))
          hits.set(key, JSON.stringify(ps.map((p) => p.map((x) => x.toFixed(3)))));
    }
    const triangles = buffer.length / 24;
    buffer.length = 0;
    return triangles;
  };
  const g: G = {
    cast() {},
    contact() {},
    cam: { x: 0, y: 0, z: 0, yaw: 0, pitch: 0 },
    begin() {},
    end() {},
    light() {},
    dirty() {},
    glow() {},
    model() {},
    sprite() {},
    project() {
      throw Error('unexpected projection');
    },
    cache(key, draw) {
      if (cache.has(key)) return;
      cache.add(key);
      buffer.length = 0;
      draw();
      count += clear(key, true);
    },
    quad: (p, q, r, s, c) => face(buffer, p, q, r, s, c),
    tri: (p, q, r, c) => face(buffer, p, q, r, null, c),
    rod: (...args) => rod(buffer, ...args),
    box: (...args) => box(buffer, ...args),
    tile: (_, p, q, r, s) => face(buffer, p, q, r, s, 0),
  };
  for (const { a, b } of slices) {
    g.cam.z = (a.z + b.z) * 0.5;
    ducts(g, 0, true);
  }
  buffer.length = 0;
  let moving = 0;
  for (let id = 0; id < runs.length; id++)
    for (const { a, b } of slices)
      for (const t of [0.4, 2.3, 4.05, 7.7, 13.1]) {
        g.cam.z = (a.z + b.z) * 0.5;
        walkLife(g, id, t, -100, false);
        moving += clear(`moving ${id} at ${t}`, false);
      }
  assert.ok(moving > 0);
  assert.deepEqual([...hits], []);
  assert.equal(cache.size, slices.length);
  assert.ok(count > 0);
  const cross = (p: Point, q: Point, x: number, z: number) => (q[0] - p[0]) * (z - p[2]) - (q[2] - p[2]) * (x - p[0]);
  let samples = 0;
  for (const { a, b } of slices) {
    const deck = decks.filter((plate) => plate.some((p) => p[2] >= b.z && p[2] <= a.z));
    for (let j = 0; j <= Math.round((a.z - b.z) * 10); j++) {
      const stop = section(a.z - j / 10)!;
      for (const k of [-1, -0.45, 0, 0.45, 1]) {
        const x = stop.x + (stop.r - 0.34) * k;
        assert.ok(
          deck.some((plate) => {
            const side = plate.map((p, i) => cross(p, plate[(i + 1) % 3]!, x, stop.z));
            return side.every((v) => v >= -1e-7) || side.every((v) => v <= 1e-7);
          }),
          'missing deck at ' + x + ', ' + stop.z,
        );
        samples++;
      }
    }
  }
  console.log(count + ' static triangles, ' + samples + ' deck probes, ' + cache.size + ' sections');
});

test('a conductor arcs once, expires at rest and stays quiet on a return trip', () => {
  let count = 0;
  const g = {
    cam: { z: 346 },
    rod() {
      count++;
    },
    light() {},
    glow() {},
  };
  const draw = (t: number, z: number, farthest: number, steady = false) => {
    g.cam.z = z;
    count = 0;
    faultLights(g as unknown as G, t, steady, farthest);
    return count;
  };
  assert.equal(draw(0, 346, 346), 0);
  assert.ok(draw(0.17, 344.94, 344.94) > 0);
  assert.equal(draw(0.6, 344.94, 344.94), 0);
  assert.equal(draw(2, 331, 331), 0);
  assert.equal(draw(5, 345, 331), 0);
  assert.equal(draw(12, 185, 185), 0);
  assert.equal(draw(13.4, 176.8, 176.8, true), 0);
});

test('a room lights the frame only near itself, so each fault light keeps its own cabinet', () => {
  const lit: number[] = [];
  const g = {
    cam: { z: 0 },
    light: (_x: number, _y: number, z: number) => lit.push(z),
    cache() {},
    box() {},
    quad() {},
    tri() {},
    glow() {},
  };
  const run = { t: 0, walls: [384, 143, 9].map((z) => ({ x: section(z)!.x, z })) } as unknown as Run;
  const rooms = (z: number) => {
    g.cam.z = z;
    lit.length = 0;
    turbine(g as unknown as G, 0, 0, true);
    tornRoof(g as unknown as G, 0, true);
    compartments(g as unknown as G, run, true);
    return lit.length;
  };
  for (const z of [417, 372, 345, 319, 265, 215, 177, 156, 129, 102, 54, 29, -30]) assert.equal(rooms(z), 0, `${z}`);
  for (const z of [385.46, 196.5, 144.6, 8.9]) assert.equal(rooms(z), 1, `${z}`);
});

test('the roof is torn open exactly where the room has no crown', () => {
  const rust = readFileSync(new URL('../../../../crates/mission/src/passages.rs', import.meta.url), 'utf8');
  const [north, south] = rust
    .match(/pub const TORN: \[f64; 2\] = \[([^,]+), ([^\]]+)\];/)!
    .slice(1)
    .map(Number) as [number, number];
  assert.ok(north < south);
  assert.deepEqual([north - 0.01, north, (north + south) / 2, south, south + 0.01].map(torn), [
    false,
    true,
    true,
    true,
    false,
  ]);
});
