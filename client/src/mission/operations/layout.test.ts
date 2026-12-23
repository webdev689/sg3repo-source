import assert from 'node:assert/strict';
import { test } from 'node:test';
import { distance, extent } from './land.ts';
import { generateOperation, type Operation, type Road } from './layout.ts';
import { firsts, provinces } from './provinces.ts';

// Losing either outer span must leave a continuous route between every site.
function checkLinks(op: Operation) {
  const rows = (op.nodes.length - op.sites.length) / 2;
  const bridges = op.roads.filter((road) => road.line.some((p) => p.bridge));
  assert.ok(bridges.length === 2 || bridges.length === 3);
  if (op.province.id === 'suture') assert.equal(bridges.length, 2);
  for (const row of [0, rows - 1]) assert.ok(bridges.some((r) => r.from === row && r.to === row + rows));
  for (const missing of bridges) {
    const deck = missing.line.filter((p) => p.bridge);
    assert.ok(deck.every((p) => p.y === deck[0]!.y));
    assert.ok(deck.some((p) => op.height(p.x, p.z) < op.water));
    const reached = new Set([op.itinerary[0]!.id]);
    for (const id of reached) {
      for (const road of op.roads) {
        if (road === missing) continue;
        if (road.from === id) reached.add(road.to);
        if (road.to === id) reached.add(road.from);
      }
    }
    assert.equal(reached.size, op.nodes.length);
  }
}

function checkPads(op: Operation) {
  assert.equal(op.sites.length, 6);
  assert.deepEqual(
    op.itinerary.map((s) => s.priority),
    ['Insertion', 'Primary', 'Primary', 'Extraction'],
  );
  for (const site of op.sites) {
    assert.ok(site.y > op.water);
    const approach = op.roads.find((r) => r.to === site.id)!;
    assert.ok(approach.minor);
    const p = approach.line.at(-6)!;
    const forward = (site.x - p.x) * Math.sin(site.angle) + (p.z - site.z) * Math.cos(site.angle);
    assert.ok(forward > 0.99 * distance(site, p));
    for (const other of op.sites) if (site !== other) assert.ok(distance(site, other) >= 124);
    // Both the centre and a ring of points under the outer fixtures must be
    // level to within the float32 rounding of the installed terrain vertices.
    for (const radius of [0, 13, 25])
      for (let i = 0; i < 48; i++) {
        const angle = (i * Math.PI) / 24;
        const y = op.height(site.x + radius * Math.cos(angle), site.z + radius * Math.sin(angle));
        assert.ok(Math.abs(y - site.y) < 1e-5);
      }
  }
}

function checkTrails(op: Operation) {
  for (const trail of op.trails) {
    assert.ok(trail.length > 1);
    assert.ok(op.sites.some((site) => distance(site, trail[0]!) < 1e-6));
    assert.ok(op.sites.some((site) => distance(site, trail.at(-1)!) < 1e-6));
    for (let i = 1; i < trail.length; i++) {
      const a = trail[i - 1]!,
        b = trail[i]!;
      const y = op.height(a.x, a.z),
        h = op.height(b.x, b.z);
      const mid = op.height((a.x + b.x) / 2, (a.z + b.z) / 2);
      assert.ok(Math.min(y, h, mid) > op.water);
      assert.ok(2 * Math.max(Math.abs(mid - y), Math.abs(mid - h)) <= 0.85 * distance(a, b) + 1e-7);
    }
  }
}

function checkRoad(op: Operation, road: Road) {
  const { line, from, to, minor } = road;
  for (const [p, id] of [
    [line[0]!, from],
    [line.at(-1)!, to],
  ] as const) {
    assert.ok(distance(p, op.nodes[id]!) < 1e-6);
    assert.equal(p.y, op.nodes[id]!.y);
  }
  // Sample the same cross sections as paving(), including both endpoints
  // of the lateral skirt. The centre alone can miss a bank through a bend.
  const edges = line.map((p, i) => {
    for (const site of op.sites) if (site.id !== to) assert.ok(distance(site, p) > 72);
    const prev = line[i - 1] ?? p,
      next = line[i + 1] ?? p;
    if (i) assert.ok(Math.abs(p.y - prev.y) <= 0.22 * distance(prev, p));
    const d = distance(prev, next);
    return (u: number) => ({ x: p.x + ((next.z - prev.z) * u) / d, z: p.z - ((next.x - prev.x) * u) / d });
  });
  for (let i = 1; i < line.length; i++) {
    const a = line[i - 1]!,
      b = line[i]!;
    for (const side of [-1, 0, 1]) {
      const width = (minor ? 3.5 : 5) * side;
      for (const skirt of [false, true]) {
        const w = width + (skirt ? 0.52 * side : 0),
          v = edges[i - 1]!(w),
          u = edges[i]!(w);
        for (const t of [0, 0.5, 1]) {
          const x = v.x + t * (u.x - v.x),
            z = v.z + t * (u.z - v.z);
          assert.ok(Math.max(Math.abs(x), Math.abs(z)) < extent);
          const gap = a.y + t * (b.y - a.y) + 0.06 - op.height(x, z);
          if (!skirt) assert.ok(gap > 0, 'terrain protrudes through pavement');
          if (skirt && !a.bridge && !b.bridge) assert.ok(gap < 0.63, 'exposed road skirt');
        }
      }
    }
  }
}

// Keep the former Rusk pad overlap, Mire junction step, and Suture abutment clipping in CI.
const cases = {
  spore: 94257321,
  frost: 153947588,
  cinder: 138239623,
  ocean: 141381216,
  desert: 333018389,
  crystal: 223062634,
  storm: 118402917,
};
for (const province of firsts) {
  test(province.name + ' has clear graded roads, redundant crossings and level approach pads', () => {
    const op = generateOperation(province, cases[province.terrain]);
    checkLinks(op);
    checkPads(op);
    checkTrails(op);
    for (const road of op.roads) checkRoad(op, road);
  });
}

test('the operation seed reproduces its layout after generating another world', () => {
  const a = generateOperation(provinces[0], 60277);
  const b = generateOperation(provinces[1], 31837);
  const c = generateOperation(provinces[0], 60277);
  assert.notDeepEqual(a.sites, b.sites);
  assert.deepEqual(a.roads, c.roads);
  assert.deepEqual(a.sites, c.sites);
  assert.deepEqual(a.trails, c.trails);
  assert.deepEqual(a.heights, c.heights);
});
