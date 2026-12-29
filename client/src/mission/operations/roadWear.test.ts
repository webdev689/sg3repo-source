import assert from 'node:assert/strict';
import { createHash } from 'node:crypto';
import { test } from 'node:test';
import { rutProfiles, setSurfacePass } from '../render/roadFilm.ts';
import type { FieldG, Picture, Point } from '../render/g.ts';
import { distance, step } from './land.ts';
import { isHighway, roadWidth } from './highways.ts';
import { roadEnds } from './junctions.ts';
import { paving, roadStyle, trailMarkers } from './lanes.ts';
import type { Operation } from './layout.ts';
import { firsts, provinces, type Province } from './provinces.ts';
import { generateRegion } from './regions.ts';
import { proud, roadBed, surface } from './roadBed.ts';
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
        for (const kind of ['Twin track', 'Gravel', 'Broken asphalt', 'Highway', trunk] as const)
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
  // Local roads have no yellow centre or hazard stripes. Only highways have a broken divider.
  const looks = (['Freight', 'Broken asphalt', 'Gravel', 'Twin track', 'Causeway', 'Highway'] as const).map(
    (style, i) => {
      const pixels = paint(firsts[i]!, style);
      if (style === 'Highway' || style === 'Freight') {
        const marked = (x: number) => {
          let count = 0;
          for (let y = 185; y < stripHeight - 185; y++) {
            const k = (y * stripWidth + x) * 4;
            const red = pixels[k]!,
              blue = pixels[k + 2]!;
            if (red > 136 && blue > 136 && Math.abs(red - blue) < 12) count++;
            if (red > 160) assert.ok(red - blue < 65, 'no gold lane paint');
          }
          return count;
        };
        const divider = marked(63) + marked(64);
        if (style === 'Highway') {
          assert.ok(divider > 400 && divider < 1100, 'a worn, broken divider');
          assert.ok(marked(16) > 1000 && marked(111) > 1000, 'both shoulders marked');
        } else assert.ok(divider < 20, 'local asphalt has a bare centre');
      }
      return style + ' ' + createHash('sha256').update(pixels).digest('hex').slice(0, 16);
    },
  );
  assert.deepEqual(looks, [
    'Freight 5b377e23a2c439ef',
    'Broken asphalt 5b3f8a9f24c324bc',
    'Gravel 0d4193c046178907',
    'Twin track bf6b5e080d83f0f0',
    'Causeway df1de900a6534721',
    'Highway 79303c63540a0cb7',
  ]);
  setSurfacePass(false);
  try {
    const original = (['Freight', 'Broken asphalt', 'Gravel', 'Twin track', 'Causeway', 'Highway'] as const).map(
      (style, i) => style + ' ' + createHash('sha256').update(paint(firsts[i]!, style)).digest('hex').slice(0, 16),
    );
    assert.deepEqual(original, [
      'Freight ba026bf8dceb5da3',
      'Broken asphalt a86759b7e40f3ff3',
      'Gravel a103ea420c53723b',
      'Twin track 22b12767a00cf2a1',
      'Causeway df1de900a6534721',
      'Highway 7853366b5f6b2938',
    ]);
  } finally {
    setSurfacePass(true);
  }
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
  assert.deepEqual(rutProfiles.get(near), [3, 0.34, 0.34]);
  setSurfacePass(false);
  try {
    const earlier = roadPainting(provinces[0], 'Gravel');
    assert.notEqual(earlier, near);
    assert.equal(rutProfiles.has(earlier), false);
  } finally {
    setSurfacePass(true);
  }
});

// The height map is linear on either side of each x+z diagonal. The lowest clearance
// must occur at a corner of one of the two meshes, or where two edges cross in plan.
function clearsLand(region: Operation, a: Point, b: Point, c: Point) {
  const area = (p: Point, q: Point, x: number, z: number) => (q[0] - p[0]) * (z - p[2]) - (q[2] - p[2]) * (x - p[0]);
  const full = area(a, b, c[0], c[2]);
  assert.ok(full > 1e-7, 'paving has positive area and consistent winding');
  function above(x: number, y: number, z: number) {
    const margin = y - region.height(x, z);
    if (!(margin > 0)) assert.fail('road inside terrain by ' + -margin + ' m at ' + [x, z].join(', '));
  }
  const edge = (p: Point, q: Point) => {
    above(...p);
    for (const [u, v] of [
      [p[0], q[0]],
      [p[2], q[2]],
      [p[0] + p[2], q[0] + q[2]],
    ] as const) {
      for (let n = Math.ceil(Math.min(u, v) / step) * step; n < Math.max(u, v); n += step) {
        const t = (n - u) / (v - u);
        above(p[0] + t * (q[0] - p[0]), p[1] + t * (q[1] - p[1]), p[2] + t * (q[2] - p[2]));
      }
    }
  };
  edge(a, b);
  edge(b, c);
  edge(c, a);
  const first = (k: 0 | 2) => Math.ceil(Math.min(a[k], b[k], c[k]) / step) * step;
  for (let x = first(0); x < Math.max(a[0], b[0], c[0]); x += step)
    for (let z = first(2); z < Math.max(a[2], b[2], c[2]); z += step) {
      const u = area(b, c, x, z) / full,
        v = area(c, a, x, z) / full;
      if (u >= 0 && v >= 0 && u + v <= 1) above(x, u * a[1] + v * b[1] + (1 - u - v) * c[1], z);
    }
}

// Collect the live mesh without a GPU. The texture regions are identified by
// their UV crop. Each left/right pair at a seam must be shared with the next panel.
function mesh(region: Operation) {
  let triangles = 0;
  const pads: { a: Point; b: Point; c: Point; d: Point; uv: readonly number[]; kind: RoadStyle }[] = [];
  const g: Pick<FieldG, 'ground' | 'tile' | 'tri' | 'quad' | 'rod' | 'box' | 'sprite'> = {
    tile(img, a, b, c, d, uv) {
      triangles += 2;
      const panel = uv && uv[0] === 0 && uv[2] === 1;
      const join = uv && (uv[0] === 0.02 || uv[0] === 0.39);
      // Only the berm tiles intentionally sink under terrain.
      if (panel || join) {
        clearsLand(region, a, b, c);
        clearsLand(region, a, c, d);
      }
      if (panel) pads.push({ a, b, c, d, uv, kind: (img as Picture & { kind: RoadStyle }).kind });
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
    if (road.street) return;
    const local = roadStyle(region, road, j);
    const highway = isHighway(region, road);
    const { start, last } = roadEnds(region, road);
    const from = pads.length;
    paving(g as FieldG, road, region.seed, j, region, (_, kind) => ({ kind }) as Picture & { kind: RoadStyle });
    const pieces = pads.slice(from);
    assert.equal(pieces.length, last - start);
    pieces.forEach(({ a, b, c, d, kind, uv }, i) => {
      const edge = roadWidth(region, road);
      const s = road.line[start + i]!;
      const span = s.bridge || road.line[start + i + 1]!.bridge;
      assert.equal(kind, highway && !span ? 'Highway' : local);
      const w = Math.hypot(a[0] - b[0], a[2] - b[2]);
      assert.ok(w >= 4 && w <= edge * 2 + 0.0001);
      assert.ok(Math.abs(a[1] - roadBed(region, road)[start + i]!.y - surface) < 1e-8);
      if (span) assert.ok(Math.abs(w - 10) < 0.001);
      else if (i === 0) assert.ok(Math.abs(w - edge * 2) < 0.001);
      if (!widths.has(kind)) widths.set(kind, []);
      widths.get(kind)!.push(w);
      assert.ok(uv.every((v) => v >= 0 && v <= 1));
      assert.ok(Math.abs(uv[3]! - uv[1]!) > 0.003, 'mirrored texture cannot stall across a panel');
      if (i + 1 === pieces.length) return;
      const next = pieces[i + 1]!;
      assert.deepEqual(d, next.a);
      assert.deepEqual(c, next.b);
      if (kind === next.kind) assert.equal(uv[3], next.uv[1]);
      else {
        assert.ok(uv[3] === 1 || uv[3] === 0, 'paint fades to common grain at both bridge abutments');
        assert.equal(next.uv[1], 0);
      }
    });
  });
  return { widths, triangles };
}

test('the live road renderer joins curved panels, narrows loose verges and preserves full bridge clearance', () => {
  const { widths, triangles } = mesh(op);
  const freeway = widths.get('Highway')!;
  assert.ok(Math.max(...freeway) >= 12.499 && Math.min(...freeway) >= 9.999);
  const twin = widths.get('Twin track')!;
  assert.ok(Math.min(...twin) < 5.4);
  const run = op.roads.reduce((m, r) => m + r.length, 0);
  assert.ok(triangles < run * 15, `drawn ${triangles} road triangles over ${Math.round(run)} metres`);
  assert.ok(op.roads.every((r) => r.length >= distance(r.line[0]!, r.line.at(-1)!) - 1e-6));
});

test('the Timberline loop and island network both retain rough alternatives beside their trunk roads', () => {
  for (const region of [inland, generateRegion(provinces[3], 7314, 'Archipelago')]) {
    const { widths, triangles } = mesh(region);
    for (const style of ['Broken asphalt', 'Gravel', 'Twin track', 'Highway'] as const) assert.ok(widths.has(style));
    assert.ok(widths.has(region.shape === 'Timberline' ? 'Freight' : 'Causeway'));
    const run = region.roads.reduce((sum, road) => sum + road.length, 0);
    assert.ok(triangles < 15 * run);
  }
});

test('a footpath is worn into the ground and marked by posts, with nothing laid over the ground', () => {
  const terrain = generateRegion(provinces[1], 1041);
  let posts = 0;
  const g = {
    box: () => void posts++,
    tri: () => assert.fail('a flat strip lies on the ground'),
  };
  trailMarkers(g, terrain);
  assert.ok(posts > 0);
});

test('a bridge panel has a single continuous wall on either side and piers meet the actual bed', () => {
  const line = Array.from({ length: 61 }, (_, i) => ({ x: 0, y: 65, z: 4 * i, bridge: i > 10 && i < 50 }));
  const road = { from: 0, to: 1, length: 240, minor: false, line };
  // The land either side is 0.22 m under the road's line, as the survey grades it, and the channel's bed far below.
  const island = { ...op, roads: [road], height: (_x: number, z: number) => (z > 40 && z < 200 ? -11 : 64.78) };
  let walls = 0,
    shafts = 0;
  const g: Pick<FieldG, 'ground' | 'tri' | 'quad' | 'tile' | 'box' | 'sprite' | 'rod'> = {
    tile() {},
    sprite() {},
    tri() {},
    ground() {},
    rod() {},
    box(_x, y, z, w, h, d) {
      if (w !== 1.28 || d !== 1.42 || z <= 40 || z >= 200) return;
      shafts++;
      assert.ok(y - h * 0.5 < -11);
    },
    quad(a, b, c, d) {
      const points = [a, b, c, d];
      if (!points.every((p) => Math.abs(p[0]) >= 5 && Math.abs(p[0]) <= 5.36 && p[2] >= 40 && p[2] <= 200)) return;
      if (!points.some((p) => p[1] < 64.1) || !points.some((p) => p[1] >= 64.7)) return;
      walls++;
      // The rules' deck is 0.27 m under the line.
      const top = Math.max(...points.map((p) => p[1])) - proud;
      assert.ok(top > 64.73 - 1e-9 && top < 64.78 + 1e-9);
    },
  };
  paving(g as FieldG, road, 7314, 0, island, () => ({}) as Picture);
  assert.equal(walls, 2 * 40);
  assert.ok(shafts >= 4);
});
