import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { test } from 'node:test';
import { gunzipSync } from 'node:zlib';
import { factions } from '../../../../shared/crew/portrait.ts';
import type { CapitalHull, Point } from '../../gpu/capitalHulls.ts';
import { ART } from '../../platform/art.ts';
import { liveryOf, liveryCode } from '../../platform/liveries.ts';
import { commandHull } from './commandHull.ts';
import { type Group, shown, VERTEX_BYTES } from './frame.ts';

const vertices = (hull: CapitalHull) => [...new Set(hull.faces.flatMap(({ a, b, c }) => [a, b, c]))];

test('the Keel keeps its bow, stern, bridge, belly and two pairs of lamps as it recedes', () => {
  const near = commandHull(0);
  const far = commandHull(0, true);
  assert.ok(near.faces.length <= 220 && far.faces.length <= 80);
  assert.deepEqual(near.engines, far.engines);
  assert.equal(near.engines.length, 4);
  const throats = near.faces.filter((face) => face.drive);
  assert.equal(throats.length, 8);
  assert.ok(throats.every(({ a, b, c, lit }) => lit && a[0] === b[0] && a[0] === c[0] && a[0] < -15));
  assert.ok(
    near.faces.some((face) => face.lit && !face.drive),
    'the cabin lights stay on after engine cutout',
  );
  assert.ok(
    far.faces.every((face) => !face.drive),
    'distant collars have no luminous plate',
  );
  for (const {
    at: [x, y, z],
    radius,
  } of near.engines) {
    assert.ok(x < -15 && z !== 0 && radius > 0);
    assert.ok(near.engines.some((other) => other.at[1] === y && other.at[2] === -z && other.radius === radius));
  }
  for (const hull of [near, far]) {
    const points = vertices(hull);
    const xs = points.map((p) => p[0]);
    assert.equal(Math.max(...xs), 16);
    assert.equal(Math.min(...xs), -16);
    for (const axis of [1, 2] as const) {
      const values = points.map((p) => p[axis]);
      assert.ok(Math.abs(Math.max(...values) + Math.min(...values)) < 1e-6);
    }
    assert.ok(
      points.some(([x, y]) => x < 0 && y > 5),
      'raised bridge aft',
    );
    assert.ok(
      points.some(([x, y]) => x > 0 && y < -5),
      'extended bay forward',
    );
    for (const { a, b, c } of hull.faces) {
      const [x, y, z] = [b[0] - a[0], b[1] - a[1], b[2] - a[2]];
      const [u, v, w] = [c[0] - a[0], c[1] - a[1], c[2] - a[2]];
      assert.ok(Math.hypot(y * w - z * v, z * u - x * w, x * v - y * u) > 1e-6);
    }
  }
});

test('each foundry flies a cached Keel in its Yard colours at both distances', () => {
  for (const [index, name] of factions.entries()) {
    const { palette, paint, stripe } = liveryOf(index);
    assert.equal(palette, name.toLowerCase());
    for (const far of [false, true]) {
      const hull = commandHull(index, far);
      assert.equal(hull, commandHull(index, far));
      assert.deepEqual(vertices(hull), vertices(commandHull(0, far)));
      const colours = new Set(hull.faces.map((f) => f.color));
      for (const colour of colours) assert.match(colour, /^#[0-9a-f]{6}$/i);
      assert.ok(colours.has(paint) && colours.has(stripe));
    }
  }
  for (const bad of [-1, 0.5, factions.length]) assert.throws(() => commandHull(bad), RangeError);
});

test('open mounting edges stay inside the hull when the fittings disappear at distance', () => {
  for (const far of [false, true]) {
    const { faces } = commandHull(0, far);
    // The two lit window strips sit just above the plating. All other open edges are
    // mounting flanges on the bridge, cargo bay or drive bells and must meet the steel.
    const edges = new Map<string, Point[]>();
    for (const { a, b, c, lit } of faces) {
      for (const [start, end] of [
        [a, b],
        [b, c],
        [c, a],
      ] as const) {
        const key = [String(start), String(end)].sort().join('/');
        if (edges.has(key)) edges.delete(key);
        else edges.set(key, lit ? [] : [start, end]);
      }
    }
    const flange = new Set([...edges.values()].flat());
    assert.ok(flange.size > 0);
    for (const corner of flange) {
      const [x, y, z] = corner;
      const covered = faces.some(({ a, b, c }) => {
        if (a === corner || b === corner || c === corner) return false;
        // Look straight up or down from this mount to a second face covering it in plan.
        const det = (b[0] - a[0]) * (c[2] - a[2]) - (c[0] - a[0]) * (b[2] - a[2]);
        if (Math.abs(det) < 1e-8) return false;
        const u = ((x - a[0]) * (c[2] - a[2]) - (z - a[2]) * (c[0] - a[0])) / det;
        const v = ((z - a[2]) * (b[0] - a[0]) - (x - a[0]) * (b[2] - a[2])) / det;
        if (u < -1e-6 || v < -1e-6 || u + v > 1.000001) return false;
        const height = a[1] + u * (b[1] - a[1]) + v * (c[1] - a[1]);
        return Math.sign(y) * (height - y) >= -1e-6;
      });
      assert.ok(covered, `open edge at ${corner.join(', ')} in the ${far ? 'far' : 'near'} hull`);
    }
  }
});

const stage = process.env.STARGRIM_REFERENCE;
if (stage)
  test('every near corner and all four light rims match the fitted Keel in the Yard', () => {
    const read = (key: 'mission/keel/hull' | 'mission/keel/hull-parts') => readFileSync(join(stage, ART[key][0]));
    const { groups } = JSON.parse(read('mission/keel/hull-parts').toString()) as { groups: Group[] };
    const data = gunzipSync(read('mission/keel/hull'));
    const source: Point[] = [];
    for (const group of groups) {
      if (!shown(group, { drives: 1, bridge: 1, bays: 1 })) continue;
      for (let i = 0; i < group.count; i++) {
        const offset = (group.first + i) * VERTEX_BYTES;
        source.push([data.readFloatLE(offset), data.readFloatLE(offset + 4), data.readFloatLE(offset + 8)]);
      }
    }
    // Restore the Yard's metres and axes. The retained coordinates are rounded to 0.1 mm.
    const metres = (8.1984 + 8.555) / 32;
    function original([x, y, z]: Point) {
      const u = (16 - x) * metres - 8.555,
        v = y * metres + 0.4835,
        w = -z * metres;
      assert.ok(
        source.some((p) => Math.abs(p[0] - u) < 0.0001 && Math.abs(p[1] - v) < 0.0001 && Math.abs(p[2] - w) < 0.0001),
        `missing corner at ${u}, ${v}, ${w}`,
      );
    }
    const ship = commandHull(0);
    vertices(ship).forEach(original);
    for (const {
      at: [x, y, z],
      radius,
    } of ship.engines) {
      const inset = radius * Math.tan(Math.PI / 12);
      for (const sign of [-1, 1]) original([x, y + sign * radius, z + sign * inset]);
    }
  });
else test('the tests of the staged art', { skip: 'needs STARGRIM_REFERENCE' });

test('distant Union escorts keep the registered paint on both hulls without repainting the patrol', () => {
  for (const far of [false, true]) {
    const patrol = commandHull(1, far);
    const painted = commandHull(1, far, liveryCode(7, 2));
    const colors = new Set(painted.faces.map((face) => face.color));
    assert.ok(colors.has(liveryOf(7).paint) && colors.has(liveryOf(7).stripe));
    assert.deepEqual(vertices(painted), vertices(patrol));
    assert.equal(commandHull(1, far, liveryCode(7, 0)), painted);
    assert.equal(commandHull(1, far, -1), patrol);
    assert.equal(commandHull(1, far), patrol);
  }
});
