import assert from 'node:assert/strict';
import { createHash } from 'node:crypto';
import { test } from 'node:test';
import type { FieldG, G, Picture, Point } from '../render/g.ts';
import { distance } from './land.ts';
import { paving, roadStyle, trailMarkers } from './lanes.ts';
import type { Operation } from './layout.ts';
import { firsts, provinces, type Province } from './provinces.ts';
import { generateRegion } from './regions.ts';
import { paintAhead, paintStrip, roadPainting, stripWidth, stripHeight, type RoadStyle } from './roadWear.ts';

const op = generateRegion(provinces[0], 7314, 'Archipelago');

const inland = generateRegion(provinces[0], 7314, 'Timberline');

test('every seed carries all service surfaces and bridge links retain their deck', () => {
  const trunks = [
    [op, 'Causeway'],
    [inland, 'Freight'],
  ] as const;
  for (const [land, trunk] of trunks)
    for (const province of provinces)
      for (const seed of [1, 7314, 991723, 0xffa2bb0]) {
        const region = { ...land, province, seed };
        const assigned = region.roads.map((r, i) => roadStyle(region, r, i));
        for (const kind of ['Twin track', 'Gravel', 'Broken asphalt', trunk] as const)
          assert.ok(assigned.includes(kind));
        region.roads.forEach((r, i) =>
          assert.equal(
            assigned[i] === 'Causeway',
            r.line.some((s) => s.bridge),
          ),
        );
        const returnTrip = { ...region, itinerary: region.itinerary.toReversed() };
        assert.deepEqual(
          returnTrip.roads.map((r, i) => roadStyle(returnTrip, r, i)),
          assigned,
        );
      }
});

function paint(world: Province, style: RoadStyle) {
  const pixels = new Uint8ClampedArray(stripWidth * stripHeight * 4);
  paintStrip(world, style, pixels);
  return pixels;
}
test('grain and wear are baked once with opaque texels, broad tire ruts and planet-specific sediment', () => {
  const dirt = paint(provinces[0], 'Twin track');
  assert.deepEqual(dirt, paint(provinces[0], 'Twin track'));
  assert.notDeepEqual(dirt, paint(provinces[1], 'Twin track'));
  assert.notDeepEqual(dirt, paint(provinces[0], 'Gravel'));
  const green = (x: number) => {
    let value = 0;
    for (let y = 0; y < stripHeight; y++) value += dirt[4 * (y * stripWidth + x) + 1]!;
    return value / stripHeight;
  };
  assert.ok(green(64) > green(39) + 17);
  assert.ok(green(64) > green(89) + 17);
  for (let i = 3; i < dirt.length; i += 4) assert.equal(dirt[i], 255);
});

test('each road surface looks as it did', () => {
  // A new mark needs a stated reason, as the ground's own do.
  const looks = (['Freight', 'Broken asphalt', 'Gravel', 'Twin track', 'Causeway'] as const).map(
    (style, i) => style + ' ' + createHash('sha256').update(paint(firsts[i]!, style)).digest('hex').slice(0, 16),
  );
  assert.deepEqual(looks, [
    'Freight 6e5ad2b2e7faec04',
    'Broken asphalt 3c25a4a3f9a6c34b',
    'Gravel 1ed7394a96fecd6b',
    'Twin track 273c5a203f90fce3',
    'Causeway 087614f608c6b10e',
  ]);
});

test('a land’s roads are painted one surface at a time, and those of the last two planets are kept', () => {
  let painted = 0;
  globalThis.OffscreenCanvas = class {
    constructor() {
      painted++;
    }
    readonly getContext = () => ({
      createImageData: (width: number, height: number) => ({ data: new Uint8ClampedArray(width * height * 4) }),
      putImageData: () => undefined,
    });
  } as unknown as typeof OffscreenCanvas;
  const styles = new Set(op.roads.map((road, i) => roadStyle(op, road, i)));
  for (let n = 1; n <= styles.size; n++) {
    assert.ok(paintAhead(op));
    assert.equal(painted, n);
  }
  assert.equal(paintAhead(op), false);
  // Drawing the roads then finds every surface made.
  const g = new Proxy({}, { get: () => () => undefined }) as FieldG;
  op.roads.forEach((road, i) => paving(g, road, op.seed, i, op));
  assert.equal(painted, styles.size);
  const [near, next] = [roadPainting(provinces[0], 'Gravel'), roadPainting(provinces[1], 'Gravel')];
  assert.equal(roadPainting(provinces[0], 'Gravel'), near);
  roadPainting(provinces[2], 'Gravel');
  assert.equal(roadPainting(provinces[0], 'Gravel'), near, 'one gone back to is kept');
  assert.notEqual(roadPainting(provinces[1], 'Gravel'), next);
});

// Collect the live mesh without a GPU. The two texture regions are identified by
// their UV crop. Each left/right pair at a seam must be shared with the next panel.
function mesh(region: Operation) {
  let triangles = 0;
  const pads: { a: Point; b: Point; c: Point; d: Point; uv: readonly number[]; kind: RoadStyle }[] = [];
  const g: Pick<FieldG, 'ground' | 'tile' | 'tri' | 'quad' | 'rod' | 'box' | 'sprite'> = {
    tile(img, a, b, c, d, uv) {
      triangles += 2;
      if (uv && uv[0] === 0 && uv[2] === 1)
        pads.push({ a, b, c, d, uv, kind: (img as Picture & { kind: RoadStyle }).kind });
    },
    tri() {
      triangles++;
    },
    ground() {
      triangles++;
    },
    quad() {
      triangles += 2;
    },
    rod(_a, _b, _r, _c, n = 8) {
      triangles += 4 * n;
    },
    box() {
      triangles += 12;
    },
    sprite() {
      triangles += 2;
    },
  };
  const widths = new Map<RoadStyle, number[]>();
  region.roads.forEach((road, j) => {
    const expected = roadStyle(region, road, j);
    const from = pads.length;
    paving(g as FieldG, road, region.seed, j, region, (_, kind) => ({ kind }) as Picture & { kind: RoadStyle });
    const pieces = pads.slice(from);
    assert.equal(pieces.length, road.line.length - 1 - (road.minor ? 5 : 0));
    pieces.forEach(({ a, b, c, d, kind, uv }, i) => {
      const edge = road.minor ? 3.5 : 5;
      const s = road.line[i]!;
      assert.equal(kind, expected);
      const w = Math.hypot(a[0] - b[0], a[2] - b[2]);
      assert.ok(w >= 4 && w <= edge * 2 + 0.0001);
      assert.ok(Math.abs(a[1] - s.y - 0.06) < 0.025);
      if (s.bridge || i === 0) assert.ok(Math.abs(w - edge * 2) < 0.001);
      if (!widths.has(kind)) widths.set(kind, []);
      widths.get(kind)!.push(w);
      assert.ok(uv.every((v) => v >= 0 && v <= 1));
      assert.ok(Math.abs(uv[3]! - uv[1]!) > 0.003, 'mirrored texture cannot stall across a panel');
      if (i + 1 === pieces.length) return;
      const next = pieces[i + 1]!;
      assert.deepEqual(d, next.a);
      assert.deepEqual(c, next.b);
      assert.equal(uv[3], next.uv[1]);
    });
  });
  return { widths, triangles };
}

test('the live road renderer joins curved panels, narrows loose verges and preserves full bridge clearance', () => {
  const { widths, triangles } = mesh(op);
  const twin = widths.get('Twin track')!;
  assert.ok(Math.min(...twin) < 5.4);
  const run = op.roads.reduce((m, r) => m + r.length, 0);
  assert.ok(triangles < run * 15, `drawn ${triangles} road triangles over ${Math.round(run)} metres`);
  assert.ok(op.roads.every((r) => r.length >= distance(r.line[0]!, r.line.at(-1)!) - 1e-6));
});

test('the Timberline loop and island network both retain rough alternatives beside their trunk roads', () => {
  for (const [world, shape] of [
    [provinces[0], 'Timberline'],
    [provinces[3], 'Archipelago'],
  ] as const) {
    const region = generateRegion(world, 7314, shape);
    const { widths, triangles } = mesh(region);
    for (const style of ['Broken asphalt', 'Gravel', 'Twin track'] as const) assert.ok(widths.has(style));
    assert.ok(widths.has(shape === 'Timberline' ? 'Freight' : 'Causeway'));
    const run = region.roads.reduce((sum, road) => sum + road.length, 0);
    assert.ok(triangles < 15 * run);
  }
});

test('a winding footpath remains a uniform distance above each underlying triangle', () => {
  const terrain = generateRegion(provinces[1], 1041);
  let faces = 0;
  const g: Pick<G, 'tri' | 'box'> = {
    box() {},
    tri(a, b, c) {
      faces++;
      const gap = (p: Point) => p[1] - terrain.height(p[0], p[2]);
      const mid: Point = [(a[0] + b[0] + c[0]) / 3, (a[1] + b[1] + c[1]) / 3, (a[2] + b[2] + c[2]) / 3];
      const lift = gap(mid);
      assert.ok(lift > 0.02 && lift < 0.05);
      for (const p of [a, b, c]) assert.ok(Math.abs(gap(p) - lift) < 1e-6, 'trail crossed terrain crease');
    },
  };
  trailMarkers(g as G, terrain);
  assert.ok(faces > 500);
});

test('a bridge panel has a single continuous wall on either side and piers meet the actual bed', () => {
  const line = Array.from({ length: 61 }, (_, i) => ({ x: 0, y: 65, z: 4 * i, bridge: i > 10 && i < 50 }));
  const road = { from: 0, to: 1, length: 240, minor: false, line };
  const island = { ...op, roads: [road], height: () => -11 };
  let walls = 0,
    shafts = 0;
  const g: Pick<FieldG, 'ground' | 'tri' | 'quad' | 'tile' | 'box' | 'sprite' | 'rod'> = {
    tile() {},
    sprite() {},
    tri() {},
    ground() {},
    rod() {},
    box(_x, y, _z, w, h, d) {
      if (w !== 1.28 || d !== 1.42) return;
      shafts++;
      assert.ok(y - h * 0.5 < -11);
    },
    quad(a, b, c, d) {
      const points = [a, b, c, d];
      if (!points.every((p) => Math.abs(p[0]) >= 5 && Math.abs(p[0]) <= 5.36 && p[2] >= 40 && p[2] <= 200)) return;
      if (!points.some((p) => p[1] < 64.4) || !points.some((p) => p[1] >= 65)) return;
      walls++;
      assert.ok(Math.abs(Math.max(...points.map((p) => p[1])) - 65.06) < 1e-10);
    },
  };
  paving(g as FieldG, road, 7314, 0, island, () => ({}) as Picture);
  assert.equal(walls, 2 * 40);
  assert.ok(shafts >= 4);
});
