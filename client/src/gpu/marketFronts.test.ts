import assert from 'node:assert/strict';
import { test } from 'node:test';
import { counters, marketFor } from '../platform/market.ts';
import { clearMarket } from './courtArcades.ts';
import { courtObstructed, courtSight } from './courtSight.ts';
import { DistrictMesh } from './districtMesh.ts';
import { glow } from './industrialFrame.ts';
import { marketFront } from './marketFronts.ts';
import { furnishCounter } from './marketStalls.ts';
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
  support.set([-18.2, 3.7, 4.8], 24);
  const city: City = {
    parts: [{ id: 'High market', first: 0, count: 3, track: [], min: [-23.7, 0, -4.94], max: [23.7, 3.7, 4.94] }],
    glows: [[[-13.491, 3, 2.85], 0.4, [1, 0.8, 0.5], 0.8, null]],
    lights: [],
    flora: [],
    blocks: [],
    tex: {},
    cutData: { clips: [], periods: {}, aliases: {}, once: [], samples: '', poses: '' },
    people: counters.map<City['people'][number]>((name, i) => ({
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

test('market fronts clear both the approach and side passages at standing height', () => {
  const { city, stalls } = market();
  assert.equal(city.blocks.length, 0, 'decoration must not change the baked movement footprint');
  for (const { mesh, vertices, id } of stalls) {
    assert.ok(vertices.length > 0 && vertices.length % 36 === 0 && vertices.every(Number.isFinite), id);
    assert.ok(
      vertices.some((value, i) => i % 12 === 1 && value > 3.6),
      id + ' roof missing',
    );
    const [centre, , lane] = mesh.world(0, 0, 0);
    const side = Math.sign(centre);
    function inside(x: number, z: number) {
      assert.ok((x - centre) * side >= -0.54 && Math.abs(z - lane) <= 2.02, id + ' projects into the walk');
    }
    for (let i = 0; i < vertices.length; i += 36) {
      // Exempt only triangles entirely within the floor paint. Sloping braces
      // may project beyond the counter once they have cleared the sight plane.
      if (Math.max(vertices[i + 1]!, vertices[i + 13]!, vertices[i + 25]!) <= 0.04) {
        const paint = [vertices[i + 2]!, vertices[i + 14]!, vertices[i + 26]!];
        assert.ok(Math.max(...paint) < lane - 0.2 || Math.min(...paint) > lane + 0.2, id + ' covers the pavement seam');
        continue;
      }
      for (let j = 0; j < 36; j += 12) {
        const a = i + j,
          b = i + ((j + 12) % 36);
        const x = vertices[a]!,
          y = vertices[a + 1]!,
          z = vertices[a + 2]!;
        const end = vertices[b + 1]!;
        const startBelow = y < 1.75,
          endBelow = end < 1.75;
        if (startBelow) inside(x, z);
        if (startBelow === endBelow) continue;
        const t = (1.75 - y) / (end - y);
        inside(x + t * (vertices[b]! - x), z + t * (vertices[b + 2]! - z));
      }
    }
  }
});

test('all four sellers stay in talk range and visible from the front and both diagonals', () => {
  const { city, support, stalls } = market();
  const sight = courtSight(city, [support, ...stalls.map(({ vertices }) => vertices)]);
  assert.equal(stalls.length, 4);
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
  for (const side of [-1, 1]) assert.equal(courtObstructed(sight, side * 14, 0, side * 21, 0), false);
});

test('market lamps rise with their cord and the roof reuses only the nursery spray and exhaust', () => {
  const { city, support } = market();
  assert.ok(support[1]! > 4.5 && Math.abs(support[1]! - city.glows[0]![0][1]) < 0.00001);
  assert.ok(city.parts[0]!.max[1] >= support[13]!);
  assert.equal(support[25], Math.fround(3.7), 'roof anchor stays fixed');
  const spray = city.movers.filter(({ name }) => name === 'market.spray');
  assert.equal(spray.length, 3);
  assert.equal(new Set(spray.map(({ pts }) => pts[0]![2])).size, 3);
  assert.ok(spray.every(({ pts }) => pts.every(([x, y, z]) => x < -15 && y > 3.5 && z > 3)));
  const steam = city.movers.find(({ name }) => name === 'market.steam');
  assert.ok(steam?.pts.every(([x, y, z]) => x < -15 && y > 3.9 && z < 0));
});

test('the Market presents the three capped frags and the Armory keeps the two strapped cases sealed', () => {
  const { city } = market();
  for (const id of ['black', 'convenience', 'armory'] as const) {
    const mesh = new DistrictMesh(city, counters.indexOf(id), () => [0, 0, 1, 1], true);
    furnishCounter(mesh, id);
    const points = mesh.finish();
    const [, , centre] = mesh.world(0, 0, 0);
    let latchVertices = 0,
      capVertices = 0;
    for (let i = 0; i < points.length; i += 12) {
      const height = points[i + 1]!;
      if (height <= 1.15) continue;
      const across = points[i + 2]! - centre;
      assert.ok(Math.abs(across) > 0.3, 'keep the desk centre clear above the receipt');
      // Count the upward faces of the three lever caps and the lit clasps facing the court.
      if (points[i + 4] === 1 && height === Math.fround(1.583)) capVertices++;
      if (points[i + 11] === glow && points[i + 3] === -1 && Math.abs(points[i]!) < 15.7) latchVertices++;
    }
    assert.equal(capVertices / 6, id === 'convenience' ? 3 : 0, id);
    assert.equal(latchVertices / 6, id === 'armory' ? 4 : 0, id);
  }
});
