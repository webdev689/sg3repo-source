import assert from 'node:assert/strict';
import { test } from 'node:test';
import { shopDesk, shopDoor, shopWidth } from './marketPlan.ts';
import { freightLock, streetCase } from './marketService.ts';
import { counters, marketFor } from '../platform/market.ts';
import { clearMarket } from './courtArcades.ts';
import { courtObstructed, courtSight } from './courtSight.ts';
import { DistrictMesh } from './districtMesh.ts';
import { marketFront } from './marketFronts.ts';
import { furnishCounter } from './marketStalls.ts';
import { pressHead } from './pawnWorks.ts';
import { resident, type City } from './raumData.ts';

// One support triangle and a few of the original scene's particle cards suffice
// to exercise the market pass without loading the rest of the city.
function market() {
  const card = (name: string, x: number, z: number): City['movers'][number] => ({
    name,
    lit: true,
    pts: [
      [x, 1.9, z],
      [x, 1.9, z - 0.052],
      [x, 2, z - 0.052],
      [x, 2, z],
    ],
    track: [
      [0, 0, 0],
      [0, -0.0542, 0],
    ],
  });
  const support = new Float32Array(36);
  support.set([-13.491, 3, 2.85]);
  support.set([-13.491, 3.1, 2.85], 12);
  support.set([-13.491, 3.7, 4.8], 24);
  const city: City = {
    parts: [{ id: 'High market', first: 0, count: 3, track: [], min: [-23.7, 0, -4.94], max: [23.7, 3.7, 4.94] }],
    glows: [[[-13.491, 3, 2.85], 0.4, [1, 0.8, 0.5], 0.8, null]],
    lights: [],
    flora: [],
    blocks: [
      { x: 25, z: 1, w: 2, d: 1, s: 0, c: 1 },
      ...Array.from({ length: 4 }, (_id, i) => ({
        x: i < 2 ? -17.84 : 17.84,
        z: i % 2 ? 2.86 : -2.86,
        w: 4.03,
        d: 4.75,
        s: 1,
        c: 0,
      })),
    ],
    tex: {},
    cutData: { clips: [], periods: {}, aliases: {}, once: [], samples: '', poses: '' },
    people: ['Ada', 'Jun', 'Tal', 'Noa'].map<City['people'][number]>((name, i) => ({
      id: 'vendor-' + i,
      name,
      role: 'seller',
      outfit: i,
      lines: [],
      track: [[i < 2 ? -17.1 : 17.1, i % 2 ? 2.5 : -2.5, 0, 'idle', 0]],
    })),
    movers: [
      ...[4.476, 4.085, 3.694].map((z) => card('market.spray', -16.151, z)),
      card('market.steam', -15.917, -0.9665),
      card('market.spray', -15.858, -1.0495),
      card('market.spray', 15.817, 1.6475),
    ],
  };
  clearMarket(city, support);
  let first = support.length / 12;
  const stalls = counters.map((id, index) => {
    const mesh = new DistrictMesh(city, index, () => [0, 0, 1, 1], true);
    furnishCounter(mesh, id);
    marketFront(city, mesh, id);
    const vertices = mesh.finish();
    const count = vertices.length / 12;
    city.parts.push({ id, first, count, track: [], min: [-19, 0, -5], max: [19, 5, 5] });
    first += count;
    return { mesh, vertices, id };
  });
  return { city, support, stalls };
}

test('shop geometry leaves headroom and a clear centre aisle after removing the four old footprints', () => {
  const { city, stalls } = market();
  assert.equal(city.blocks[0]?.x, 25);
  assert.ok(!city.blocks.some((b) => Math.abs(b.x) === 17.84));
  for (const { mesh, vertices, id } of stalls) {
    assert.ok(vertices.length > 0 && vertices.length % 36 === 0 && vertices.every(Number.isFinite), id);
    assert.ok(
      vertices.some((value, i) => i % 12 === 1 && value > 4.5),
      id + ' roof missing',
    );
    // Test the geometry independently of the collision map at eye and shin level.
    for (let i = 0; i < vertices.length; i += 12) {
      if (vertices[i + 1]! < 0.06 || vertices[i + 1]! > 1.95) continue;
      const [centreX, , centreZ] = mesh.world(0, 0, 0);
      const z = Math.abs(vertices[i]!) - Math.abs(centreX);
      if (z < -0.79) assert.ok(Math.abs(vertices[i + 2]! - centreZ) > 1.26, id + ' low projection ' + z);
    }
  }
});

test('whatever stops a walker in the market has something drawn along it', () => {
  const { city, stalls } = market();
  /** All that is drawn between a walker's knee and chest: its triangles' edges, seen from above. */
  const edges = stalls.flatMap(({ vertices }) =>
    Array.from({ length: vertices.length / 36 }, (_none, triangle) => triangle * 36).flatMap((i) => {
      const heights = [vertices[i + 1]!, vertices[i + 13]!, vertices[i + 25]!];
      if (Math.max(...heights) < 0.3 || Math.min(...heights) > 1.2) return [];
      const corners = [i, i + 12, i + 24, i].map((from) => [vertices[from]!, vertices[from + 2]!] as const);
      return [0, 1, 2].map((side) => [corners[side]!, corners[side + 1]!] as const);
    }),
  );
  const drawnBy = (x: number, z: number) =>
    edges.some(([a, b]) => {
      const [alongX, alongZ] = [b[0] - a[0], b[1] - a[1]];
      const share = ((x - a[0]) * alongX + (z - a[1]) * alongZ) / (alongX ** 2 + alongZ ** 2 || 1);
      const t = Math.max(0, Math.min(1, share));
      return Math.hypot(a[0] + alongX * t - x, a[1] + alongZ * t - z) < 0.6;
    });
  // Every wall of the market stands square to the street. A walker's middle keeps 0.34 m off it.
  const walls = city.blocks.slice(1).map(({ x, z, w, d, c, s }) => ({
    ...{ x, z },
    wide: Math.abs((w * c) / 2) + Math.abs((d * s) / 2),
    deep: Math.abs((w * s) / 2) + Math.abs((d * c) / 2),
  }));
  const open = (x: number, z: number) =>
    walls.every((wall) => Math.abs(x - wall.x) >= wall.wide + 0.34 || Math.abs(z - wall.z) >= wall.deep + 0.34);
  let met = 0;
  const bare: string[] = [];
  const meet = (x: number, z: number, outX: number, outZ: number) => {
    if (!open(x + outX * 0.35, z + outZ * 0.35)) return;
    met++;
    if (!drawnBy(x, z)) bare.push(`${x.toFixed(1)}, ${z.toFixed(1)}`);
  };
  for (const { x, z, wide, deep } of walls)
    for (const side of [-1, 1])
      for (let along = -1; along < 1.01; along += 0.1) {
        meet(x + side * wide, z + along * deep, side, 0);
        meet(x + along * wide, z + side * deep, 0, side);
      }
  assert.ok(met > 300, `${met} places to stand at a wall`);
  assert.deepEqual(bare, []);
});

test('the side exhibits and shutter locks fit the existing outer wall clearance on both rows', () => {
  const { city } = market();
  const wall = shopWidth + 0.19;
  const original = city.blocks.length;
  for (const [index, id] of counters.entries()) {
    const mesh = new DistrictMesh(city, index, () => assert.fail('unexpected street lettering'), true);
    const side = id === 'convenience' ? -1 : 1;
    const [, , edge] = mesh.world(side * wall, 0, 0);
    for (const first of [true, false]) streetCase(mesh, id, side * wall, first ? -2.04 : -0.52, first);
    const cases = mesh.finish();
    for (let i = 0; i < cases.length; i += 12) {
      assert.ok(Math.abs(cases[i + 2]! - edge) < 0.25, id + ' street clearance');
      assert.ok(cases[i + 1]! < 1.9, id + ' sign clearance');
    }
    freightLock(mesh, id, 2.01);
    const points = mesh.finish();
    assert.ok(points.length > cases.length && cases.length > 0);
    for (let i = cases.length; i < points.length; i += 12)
      assert.ok(Math.abs(points[i]!) < shopDesk + 2.26, id + ' delivery lane');
  }
  assert.equal(city.blocks.length, original);
});

test('the three sellers stay in talk range and visible from the front and both diagonals', () => {
  const { city, support, stalls } = market();
  const sight = courtSight(city, [support, ...stalls.map(({ vertices }) => vertices)]);
  assert.equal(stalls.length, 3);
  assert.deepEqual(
    city.people.map((pose) => pose.id),
    ['vendor-0', 'vendor-1', 'vendor-3'],
  );
  assert.ok(sight.length > 0);
  for (const [index, { mesh, id }] of stalls.entries()) {
    const seller = city.people[index]!;
    assert.equal(marketFor(seller.id), id);
    const pose = resident(seller, 0);
    const [counterX, , counterZ] = mesh.world(0, 0, 0.84);
    assert.deepEqual([pose.x, pose.z], [counterX, counterZ]);
    for (const offset of [-1.5, 0, 1.5]) {
      const [x, , z] = mesh.world(offset, 1.65, -1.7);
      assert.ok(Math.hypot(pose.x - x, pose.z - z) < 3.9, id);
      assert.equal(courtObstructed(sight, x, z, pose.x, pose.z), false, id + ' at offset ' + offset);
    }
  }
  for (const side of [-1, 1]) {
    assert.equal(courtObstructed(sight, side * 14, 0, side * 21, 0), false);
    assert.equal(courtObstructed(sight, side * 17, -3.29, side * 17, 3.29), true);
    assert.equal(courtObstructed(sight, side * 21.25, 3.29, side * 19.2, 3.29), true);
  }
});

test('market lamps rise with their cord and the roof reuses only the nursery spray and exhaust', () => {
  const { city, support } = market();
  assert.ok(support[1]! > 4.5 && Math.abs(support[1]! - city.glows[0]![0][1]) < 0.00001);
  assert.ok(city.parts[0]!.max[1] >= support[13]!);
  assert.ok(Math.abs(support[0]! - city.glows[0]![0][0]) < 1e-5);
  assert.ok(Math.abs(support[25]! - 7.32) < 1e-5, 'raise the entire cord');
  const spray = city.movers.filter(({ name }) => name === 'market.spray');
  assert.equal(spray.length, 3);
  assert.equal(new Set(spray.map(({ pts }) => pts[0]![2])).size, 3);
  assert.ok(
    spray.every(({ pts }) =>
      pts.every(([x, y, z]) => Math.abs(x + shopDesk + shopDoor + 0.36 - 0.777) < 1e-5 && y > 4.6 && z > 3),
    ),
  );
  const steam = city.movers.find(({ name }) => name === 'market.steam');
  assert.ok(
    steam?.pts.every(([x, y, z]) => Math.abs(x + shopDesk + shopDoor + 0.36 - 0.47) < 1e-5 && y > 5.15 && z < 0),
  );
});

test('only the Market presents three capped frags', () => {
  const { city } = market();
  for (const id of ['black', 'convenience', 'tailor'] as const) {
    const mesh = new DistrictMesh(city, counters.indexOf(id), () => [0, 0, 1, 1], true);
    furnishCounter(mesh, id);
    const points = mesh.finish();
    const [, , centre] = mesh.world(0, 0, 0);
    let capVertices = 0;
    for (let i = 0; i < points.length; i += 12) {
      const height = points[i + 1]!;
      if (height <= 1.15) continue;
      const across = points[i + 2]! - centre;
      assert.ok(Math.abs(across) > 0.3, 'keep the desk centre clear above the receipt');
      // Count the upward faces of the three lever caps.
      if (points[i + 4] === 1 && height === Math.fround(1.583)) capVertices++;
    }
    assert.equal(capVertices / 6, id === 'convenience' ? 3 : 0, id);
  }
});

test('Pawn runs the guarded press through a full stroke, with no second counter or clerk', () => {
  const { city } = market();
  const mesh = new DistrictMesh(city, counters.indexOf('tailor'), () => [0, 0, 1, 1], true);
  const track = pressHead(mesh);
  const points = mesh.finish();
  const bottom = Math.min(...points.filter((_value, index) => index % 12 === 1));
  assert.equal(track.length, 64);
  assert.equal(track[0]![1], track.at(-1)![1]);
  assert.ok(
    track.every(([x, y, z, yaw]) => x === 0 && z === 0 && yaw === 0 && bottom + y >= 1.1969 && bottom + y <= 2.015),
  );
  assert.ok(Math.abs(bottom + Math.min(...track.map((pose) => pose[1])) - 1.197) < 0.0001);
  assert.ok(points.every((value, index) => index % 12 !== 0 || value > 16));
  assert.equal(city.people.filter(({ track }) => track[0]![0] > 0).length, 1);
});
