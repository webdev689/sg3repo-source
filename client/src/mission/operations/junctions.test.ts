import assert from 'node:assert/strict';
import { test } from 'node:test';
import type { FieldG, Picture, Point } from '../render/g.ts';
import { settle } from './cityPlace.ts';
import { gateway } from './cityStreets.ts';
import { colony } from './colony.ts';
import { gateRoads } from './junctions.ts';
import { paving } from './lanes.ts';
import type { Operation, Road } from './layout.ts';
import { provinces } from './provinces.ts';
import { proud } from './roadBed.ts';
import { siteKit } from './siteKit.ts';

/** The ground that the rules keep under a road of the survey, and how high the road is drawn on it. */
const ground = -0.22,
  paved = ground + proud;
const level = (y: number, at: number) => Math.abs(y - at) < 1e-9;
const field = (roads: Road[]) =>
  ({ seed: 3141, roads, province: provinces[0], height: (_x: number, _z: number) => ground }) as Operation;

function render(roads: Road[], handlers: Partial<FieldG>, op = field(roads)) {
  const g = new Proxy(handlers, { get: (target, key: keyof FieldG) => target[key] ?? (() => undefined) });
  roads.forEach((road, i) => {
    if (!road.street) paving(g as FieldG, road, op.seed, i, op, () => ({}) as Picture);
  });
  return g as FieldG;
}

function branch(degrees: number, i: number): Road {
  const angle = (degrees * Math.PI) / 180;
  const line = Array.from({ length: 32 }, (_, k) => ({
    x: 4 * k * Math.cos(angle),
    z: 4 * k * Math.sin(angle),
    y: 0,
    bridge: false,
  }));
  const reverse = i === 1;
  return {
    line: reverse ? line.reverse() : line,
    length: 124,
    from: reverse ? i + 1 : 0,
    to: reverse ? 0 : i + 1,
    minor: i > 2,
  };
}

test('mixed forks, turns and driveways form one mesh all the way to the foot of the bank', () => {
  for (const degrees of [
    [0, 180],
    [50, 92],
    [0, 42, 179],
    [3, 91, 178, 271],
    [-169, -122, 34, 94, 145],
  ]) {
    const edges = new Map<string, number>();
    let flat = 0;
    const edge = (a: Point, b: Point) => {
      // The buried foot and the far boundary of the test roads are the only open edges.
      if ((a[1] < ground && b[1] < ground) || Math.hypot(a[0], a[2]) > 50 || Math.hypot(b[0], b[2]) > 50) return;
      const key = [a.join(), b.join()].sort().join('|');
      edges.set(key, (edges.get(key) ?? 0) + 1);
    };
    function face(a: Point, b: Point, c: Point) {
      const winding = (b[0] - a[0]) * (c[2] - a[2]) - (b[2] - a[2]) * (c[0] - a[0]);
      assert.ok(Math.abs(winding) > 1e-7);
      if ([a, b, c].every((p) => level(p[1], paved))) {
        flat++;
        assert.ok(winding > 0, 'no folded pavement');
      }
      edge(a, b);
      edge(b, c);
      edge(c, a);
    }
    render(degrees.map(branch), {
      tile(_, a, b, c, d) {
        face(a, b, c);
        face(a, c, d);
      },
      ground: face,
    });
    assert.ok(edges.size > degrees.length * 50 && flat > degrees.length * 50);
    for (const [edge, count] of edges) assert.equal(count, 2, 'unpaired or overlapping edge ' + edge);
  }
});

test('a highway tapers onto a ten metre bridge, then reopens gradually', () => {
  const road = branch(21, 0);
  road.line.forEach((p, i) => {
    p.bridge = i >= 10 && i <= 20;
  });
  const widths: number[] = [];
  render([road], {
    tile(_, a, b, _c, _d, uv) {
      if (uv?.[0] === 0 && uv[2] === 1) widths.push(Math.hypot(b[0] - a[0], b[2] - a[2]));
    },
  });
  assert.equal(widths.length, 31);
  assert.ok(widths[0]! > 12.49 && widths.at(-1)! > 12);
  assert.ok(widths.slice(9, 22).every((w) => Math.abs(w - 10) < 1e-7));
  for (let i = 1; i < widths.length; i++) assert.ok(Math.abs(widths[i]! - widths[i - 1]!) < 1);
});

test('the road ends exactly on the two outer corners of each city gate apron', () => {
  const site = settle({ x: -21, y: 0, z: 37 }, 0.57, 7329, 1);
  const roads: Road[] = site.streets.map(({ from, to, line }) => ({
    from,
    to,
    minor: false,
    length: 100,
    street: true,
    line: line.map((v) => ({ ...v, y: 0, bridge: false })),
  }));
  for (let i = 0; i < 4; i++) {
    const gate = site.corners[i]!,
      inner = site.corners[i + 4]!;
    const direction = Math.atan2(gate.z - inner.z, gate.x - inner.x);
    const road = branch((direction * 180) / Math.PI, 0);
    const line = road.line.reverse().map((v) => ({ ...v, x: gate.x + v.x, z: gate.z + v.z }));
    roads.push({ ...road, from: 8 + i, to: i, line });
  }
  const apron: Point[] = [],
    road: Point[] = [];
  const op = field(roads);
  const g = render(
    roads,
    {
      tile(_, _a, _b, c, d, uv) {
        if (uv?.[0] === 0 && uv[2] === 1 && uv[3] === 1) road.push(c, d);
      },
      quad(a, b, c, d) {
        if (a[1] === b[1] && a[1] > 0 && level(c[1], paved) && level(d[1], paved)) apron.push(c, d);
      },
    },
    op,
  );
  gateway(colony(siteKit(g, site.x, site.y, site.z, site.angle, site.seed), 'crystal'), site.plan, gateRoads(op, site));
  assert.equal(road.length, 8);
  assert.equal(apron.length, 8);
  for (const [x, y, z] of road) assert.ok(apron.some(([u, v, w]) => Math.hypot(u - x, v - y, w - z) < 1e-7));
});
