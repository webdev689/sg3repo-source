import assert from 'node:assert/strict';
import { test } from 'node:test';
import { landing } from './landings.ts';
import { generateRegion } from './regions.ts';
import { structures } from './structures.ts';
import { horizon, seaGate } from './horizon.ts';
import { BANK } from './fieldDamage.ts';
import { channelTile, stageOf, streams } from './runoff.ts';
import type { Point, Soil } from '../render/g.ts';
import { step } from './land.ts';

test('a wet district drains downhill, changes width through a storm and leaves roads dry', () => {
  const { province, seed, shape } = landing('juniper/sower-fen')!;
  const op = generateRegion(province, seed, shape);
  const data = streams(op);
  assert.equal(data.byTile.length, 256);
  const sections = data.byTile.flat();
  assert.ok(sections.length > 30);
  for (const s of sections) {
    assert.ok(s.drop >= 0);
    assert.ok(op.roadDistance(s.x, s.z) >= 10);
    if (!s.pipe) assert.ok(op.roadDistance(s.x1, s.z1) >= 10);
  }
  let stage = 0;
  const through = [0.2, 0.59, 0.51, 0.88, 0.8, 0.71, 0.38].map((a) => (stage = stageOf(data, a, stage)));
  assert.deepEqual(through, [0, 1, 1, 2, 2, 1, 0]);
  assert.equal(stageOf({ ...data, humid: false }, 0.95, 0), 0);
  const tile = data.byTile.findIndex((a) => a.some((c) => !c.pipe));
  function area(level: number) {
    let sum = 0;
    const g = {
      quad(a: Point, b: Point, c: Point) {
        sum += Math.abs((b[0] - a[0]) * (c[2] - a[2]) - (b[2] - a[2]) * (c[0] - a[0]));
        assert.ok(Number.isFinite(a[1] + b[1] + c[1]));
      },
      ground(a: Point, b: Point, c: Point, m: Soil) {
        assert.ok(m.slope < -0.4 && m.slope >= -1);
        assert.ok((b[2] - a[2]) * (c[0] - a[0]) > (c[2] - a[2]) * (b[0] - a[0]));
        this.quad(a, b, c);
      },
      rod() {},
      tri() {},
      box() {},
    };
    channelTile(g, op, data, tile, level, op.height);
    return sum;
  }
  assert.ok(area(2) > area(0));
  // A hole past the reach of a section's own questions leaves it be, as `FieldWear.streamKey` has it.
  const still = { quad() {}, ground() {}, rod() {}, tri() {}, box() {} };
  let furthest = 0;
  for (const s of sections)
    channelTile(still, op, { ...data, byTile: [[s]] }, 0, 2, (x, z) => {
      const [dx, dz] = [
        [x, s.x, s.x1],
        [z, s.z, s.z1],
      ].map(([v, a, b]) => Math.max(Math.min(a!, b!) - v!, v! - Math.max(a!, b!), 0));
      furthest = Math.max(furthest, dx!, dz!);
      return op.height(x, z);
    });
  assert.ok(furthest > 1 && furthest <= BANK, `${furthest} m`);
  const sources = new Set(sections.map((s) => s.x + ',' + s.z));
  const sinks = new Set(sections.map((s) => s.x1 + ',' + s.z1));
  for (const s of sections) {
    assert.equal(s.head, !sinks.has(s.x + ',' + s.z));
    assert.equal(s.tail, !s.outlet && !sources.has(s.x1 + ',' + s.z1));
  }
  const isolated = sections.find((s) => s.head && s.tail && !s.pipe && s.drop < 1);
  assert.ok(isolated);
  const widths: number[] = [];
  let odd = true;
  channelTile(
    {
      quad() {},
      ground(a: Point, b: Point, c: Point) {
        widths.push(odd ? Math.hypot(a[0] - b[0], a[2] - b[2]) : Math.hypot(c[0] - b[0], c[2] - b[2]));
        odd = !odd;
      },
      rod() {},
      tri() {},
      box() {},
    },
    op,
    { ...data, byTile: [[isolated]] },
    0,
    0,
    op.height,
  );
  const widest = Math.max(...widths);
  assert.ok(widest > 0 && widths[2]! < widest * 0.1 && widths.at(-3)! < widest * 0.1);
  const upstream = sections.find((s) => s.leave && s.drop < 1 && (s.x1 % 128 === 0 || s.z1 % 128 === 0));
  assert.ok(upstream);
  const downstream = sections.find((s) => s.enter === upstream.leave);
  assert.ok(downstream);
  const trace = (s: typeof upstream, stage: number) => {
    const rows: Point[][] = [];
    channelTile(
      {
        ground(a: Point, b: Point, c: Point) {
          rows.push([a, b, c]);
        },
        quad() {},
        rod() {},
        tri() {},
        box() {},
      },
      op,
      { ...data, byTile: [[s]] },
      0,
      stage,
      op.height,
    );
    return rows;
  };
  for (const level of [0, 1, 2]) {
    const before = trace(upstream, level).slice(-8);
    const after = trace(downstream, level).slice(0, 8);
    for (let k = 0; k < 8; k += 2) {
      assert.deepEqual(before[k + 1]![2], after[k]![0]);
      assert.deepEqual(before[k + 1]![1], after[k]![1]);
    }
  }
});

test('the mesh meets the grid at every edge and matches two metre contact samples', () => {
  const { province, seed, shape } = landing('spar/iron-walk')!;
  const op = generateRegion(province, seed, shape);
  const n = op.radius / 2 + 1;
  let checked = 0;
  for (const [k, cm] of op.detail!.lift.entries()) {
    if (!cm) continue;
    const x = (k % n) * step - op.radius,
      z = Math.floor(k / n) * step - op.radius;
    assert.equal(op.height(x, z), op.heights[k]!);
    assert.equal(op.height(x + 2, z + 2), (op.heights[k + 1]! + op.heights[k + n]!) / 2 + cm * 0.01);
    assert.equal(op.height(x + 2, z), (op.heights[k]! + op.heights[k + 1]!) / 2);
    assert.ok(op.lanes[k]! >= 14 && !op.reserved[k]);
    checked++;
  }
  assert.ok(checked > 10000);
});

test('Breakwater keeps its sea gate on the drowned shelf, clear of working roads', () => {
  const { province, seed, shape } = landing('nacre/breakwater')!;
  const op = generateRegion(province, seed, shape);
  const loc = horizon(op);
  assert.ok(loc.width > 0 && op.height(loc.x, loc.z) < -2);
  assert.ok(op.roadDistance(loc.x, loc.z) > 99);
  let count = 0;
  const g = {
    quad(a: Point, b: Point, c: Point, d: Point) {
      count++;
      assert.ok([a, b, c, d].flat().every(Number.isFinite));
    },
    tri() {},
    rod() {},
  };
  seaGate(g, op);
  assert.ok(count >= 100 && count < 2300);
  const [arch] = structures(op).filter(({ of }) => of === 'arch');
  assert.ok(
    arch!.tops.some(({ high }) => high > loc.y * 0.8),
    'an aircraft clears it',
  );
});
