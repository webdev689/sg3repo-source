import assert from 'node:assert/strict';
import { test } from 'node:test';
import { carriageway } from './alignments.ts';
import { distance, landscape, step } from './land.ts';
import { landing } from './landings.ts';
import { generateRegion, type Region } from './regions.ts';
import { planRoute } from './route.ts';
import { earthworks } from './layout.ts';
import { earthworkTotals, estimate, junctionLevels } from './roadBudget.ts';
import { roadWorks, roadsideWorks } from './roadWorks.ts';
import { crossing, network } from './network.ts';

test('a new inlet displaces the same seed’s settlements and every public road still has a detour', () => {
  const survey = (bed: (x: number, z: number) => number) => network(bed, () => 0, 'Sea cliffs', 5927, 1024, undefined);
  const plain = survey(() => 21);
  const shore = plain.positions[plain.plan.pad[0]!]!;
  const bed = (x: number, z: number) => (Math.hypot(x - shore.x, z - shore.z) < 170 ? -12 : 21);
  const coast = survey(bed);
  assert.deepEqual(survey(bed), coast);
  assert.notDeepEqual(coast.positions, plain.positions);
  const { positions, links } = coast;
  assert.equal(new Set(coast.plan.pad).size, 6);
  assert.ok(positions.every(({ x, z }) => bed(x, z) > 0));
  for (const closed of links) {
    const [a, b] = closed;
    const reached = new Set([a]);
    for (let j = 0; j < positions.length; j++) {
      for (const pair of links) {
        if (pair === closed) continue;
        const [u, v] = pair;
        if (reached.has(u)) reached.add(v);
        if (reached.has(v)) reached.add(u);
      }
    }
    assert.ok(reached.has(b));
    assert.equal(reached.size, positions.length);
    for (const [u, v] of links) {
      assert.ok(!crossing(positions[a]!, positions[b]!, positions[u]!, positions[v]!));
    }
  }
});

test('a road seeks a saddle round a bluff even when both junctions have the same elevation', () => {
  const a = { x: -420, y: 12, z: 0, id: 0 },
    b = { x: 420, y: 12, z: 0, id: 1 };
  const habitat = () => 0;
  const raw = Object.assign((x: number, z: number) => 12 + Math.max(0, 120 - Math.hypot(x, z) * 1.6), { habitat });
  const geo = {
    land: { ...landscape(77), habitat, formation: 'Switchbacks' as const },
    scale: 1,
    raw,
    habitat,
    place: undefined,
    positions: [a, b],
    plan: { pad: [] },
    links: [],
  };
  const { line } = carriageway(geo, a, b, [[a, b]], []);
  assert.equal(distance(line[0]!, a), 0);
  assert.equal(distance(line.at(-1)!, b), 0);
  assert.ok(line.every(({ x, z, y }) => raw(x, z) - y < 15));
  assert.ok(line.some(({ z }) => Math.abs(z) > 65));
  for (let i = 1; i < line.length; i++) {
    const p = line[i - 1]!,
      q = line[i]!;
    assert.ok(Math.abs(q.y - p.y) < 0.188 * distance(p, q));
  }
});

test('the feet of a short high bridge leave its narrow stream open below the deck', () => {
  const line = Array.from({ length: 33 }, (_, i) => {
    const x = -62 + 4 * i;
    return { x, y: 37, z: 2, bridge: Math.abs(x - 2) <= 16 };
  });
  const road = { from: 0, to: 1, minor: false, length: 128, line };
  const stream = (x: number) => -1 + Math.max(0, Math.abs(x - 2) - 2) * 0.5;
  const { field } = earthworks([road], [], stream, 96, () => 0.5);
  for (const z of [-10, -3, 2, 7, 14]) {
    assert.equal(field.height(2, z), -1);
    assert.ok(field.height(0, z) < 0 && field.height(4, z) < 0);
  }
  for (const p of line) {
    if (!p.bridge) assert.ok(Math.abs(field.height(p.x, p.z) - (p.y - 0.22)) < 0.001);
  }
});

test('a deep road cutting sends the survey back around the ridge on the same land', () => {
  for (const at of ['kestrel/dry-lightning', 'flint/frost-needle']) {
    const { province, seed, shape } = landing(at)!;
    const region = generateRegion(province, seed, shape);
    assert.ok(region.high > 200, at);
    const { cut, fill } = earthworkTotals(region);
    assert.ok(Math.max(cut, fill) < 50, at);
  }
});

/** Draws what stands beside a region's roads: how many blocks, each whole and clear of the carriageway. */
function walled(region: Region) {
  const count = region.roads.length,
    plan = roadWorks(region);
  let concrete = 0;
  const g = {
    box(x: number, y: number, z: number, w: number, h: number, d: number) {
      assert.ok([x, y, z, w, h, d].every(Number.isFinite) && Math.min(w, h, d) > 0);
      assert.ok(region.roadDistance(x, z) > 7);
      concrete++;
    },
    tri() {},
    rod() {},
    quad() {},
  };
  roadsideWorks(g, region);
  assert.equal(region.roads.length, count);
  assert.equal(roadWorks(region), plan);
  return concrete;
}

test('the banks of a deep cutting are held by walls clear of the road', () => {
  const { province, seed, shape } = landing('flint/frost-needle')!;
  const region = generateRegion(province, seed, shape);
  assert.ok(roadWorks(region).walls.length);
  assert.ok(walled(region) > 20);
});

test('Iron Walk spans its canyon without deep approach cuts or embankments', () => {
  const { province, seed, shape } = landing('spar/iron-walk')!;
  const region = generateRegion(province, seed, shape);
  const { cut, fill, deep } = earthworkTotals(region);
  assert.ok(Math.max(cut, fill) < 55);
  // The previous fill left parallel ridges outside the deck. Bank-to-bank
  // preservation cuts the old 904 deeply disturbed cells to well under half.
  assert.ok(deep < 440 * step * step);
  const plan = roadWorks(region);
  assert.ok(plan.old?.fallen && region.height(plan.old.fallen.x, plan.old.fallen.z) < 0);
  assert.ok(plan.old.bed.every((p) => region.roadDistance(p.x, p.z) > 9 && p.y > 0));
  walled(region);
  let spans = 0;
  for (const [i, road] of region.roads.entries()) {
    if (road.minor) continue;
    assert.equal(planRoute(region, 'drive', i).legs.length, 3);
    const deck = road.line.filter((p) => p.bridge);
    if (!deck.length) continue;
    spans++;
    assert.ok(deck.every((p) => p.y === deck[0]!.y));
    assert.ok(deck.some(({ x, z }) => region.height(x, z) < region.water));
  }
  assert.equal(spans, 3);
});

test('a long sidehill climb reverses along the contour and keeps a safe turning radius', () => {
  const a = { x: -360, z: 0, id: 0, y: 16 },
    b = { x: 360, z: 0, id: 1, y: 83 };
  const geo = {
    raw: (x: number) => 16 + 67 * (0.5 + 0.5 * Math.tanh(x / 84)),
    habitat: () => 0,
    land: { ...landscape(7), formation: 'Switchbacks' as const },
    scale: 1,
    place: undefined,
  };
  const { line, length } = carriageway(geo, a, b, [[a, b]], []);
  assert.ok(length > 830);
  assert.ok(line.some((p) => p.z > 60) && line.some((p) => p.z < -60));
  for (let i = 1; i < line.length - 1; i++) {
    const u = line[i - 1]!,
      v = line[i]!,
      w = line[i + 1]!;
    assert.ok(Math.abs(v.y - u.y) < distance(u, v) * 0.188);
    const cosine = ((v.x - u.x) * (w.x - v.x) + (v.z - u.z) * (w.z - v.z)) / (distance(u, v) * distance(v, w));
    assert.ok(cosine > 0.986, 'a truck clears the inside of both bends');
  }
});

test('a narrow shelf costs more than a wide one with the same centreline and maximum cut', () => {
  const line = Array.from({ length: 33 }, (_, i) => ({ x: i * 4, z: 0, y: 24, bridge: false }));
  const road = { from: 0, to: 1, line, length: 128, minor: false };
  const bid = (reach: number) => estimate([road], [], (x, z) => 24 + (Math.abs(z) > 8 && x < reach ? 28 : 0));
  const short = bid(30),
    long = bid(125);
  assert.equal(long.peak, short.peak);
  assert.ok(long.deep > short.deep && long.cost > short.cost);
});

test('level changes are shared by both ends, but never move a city gate', () => {
  const a = { x: 0, z: 0, y: 15, id: 0 },
    b = { x: 245, z: 0, y: 77, id: 1 };
  junctionLevels([a, b], [[0, 1]], Infinity);
  assert.ok(a.y > 15 && b.y < 77);
  assert.ok(Math.abs(a.y + b.y - 92) < 1e-8);
  const gate = { x: 511, z: 0, y: 17, id: 2 };
  junctionLevels(
    [a, b, gate],
    [
      [0, 1],
      [1, 2],
    ],
    2,
  );
  assert.equal(gate.y, 17);
  assert.ok(b.y - a.y < 25);
});
