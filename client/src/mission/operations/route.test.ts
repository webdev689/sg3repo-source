import assert from 'node:assert/strict';
import { test } from 'node:test';
import { distance } from './land.ts';
import { generateOperation, type Node, type Operation, type Site } from './layout.ts';
import { firsts, provinces } from './provinces.ts';
import { planRoute } from './route.ts';

const operation = generateOperation(provinces[5], 731);

test('each mode follows the orders, removing duplicate joins and measuring only uphill metres', () => {
  for (const mode of ['drive', 'foot'] as const) {
    const route = planRoute(operation, mode);
    assert.equal(route.legs.length, operation.itinerary.length - 1);
    let index = 0;
    for (const [i, leg] of route.legs.entries()) {
      assert.equal(leg.from, operation.itinerary[i]);
      assert.equal(leg.to, operation.itinerary[i + 1]);
      assert.ok(distance(route.points[index]!, leg.from) < 1e-6);
      let length = 0;
      while (length < leg.distance - 1e-6) {
        const step = distance(route.points[index]!, route.points[index + 1]!);
        assert.ok(step > 1e-6);
        length += step;
        index++;
      }
      assert.ok(Math.abs(length - leg.distance) < 1e-6);
      assert.ok(distance(route.points[index]!, leg.to) < 1e-6);
    }
    assert.equal(index, route.points.length - 1);
    assert.equal(
      route.distance,
      route.legs.reduce((m, leg) => m + leg.distance, 0),
    );
    let ascent = 0;
    for (let i = 1; i < route.points.length; i++) {
      ascent += Math.max(0, route.points[i]!.y - route.points[i - 1]!.y);
    }
    assert.ok(ascent > 0);
    assert.equal(ascent, route.ascent);
  }
});

test('closing a used bridge forces the other span and leaves the original seed untouched', () => {
  const snapshot = structuredClone({ roads: operation.roads, trails: operation.trails });
  const crossing = operation.roads.flatMap((road, i) => {
    const deck = road.line.find((p) => p.bridge && operation.height(p.x, p.z) < 0);
    return deck ? [{ i, deck }] : [];
  });
  assert.equal(crossing.length, 2);
  for (const mode of ['drive', 'foot'] as const) {
    const open = planRoute(operation, mode);
    let changed = false;
    for (const { i, deck } of crossing) {
      const rerouted = planRoute(operation, mode, i);
      assert.ok(rerouted.distance >= open.distance);
      assert.ok(!rerouted.points.some((p) => distance(p, deck) < 1e-6));
      if (rerouted.distance > open.distance) {
        assert.ok(open.points.some((p) => distance(p, deck) < 1e-6 && p.y === deck.y));
        changed = true;
      }
    }
    assert.ok(changed);
    assert.deepEqual(planRoute(operation, mode), open);
  }
  assert.deepEqual({ roads: operation.roads, trails: operation.trails }, snapshot);
});

test('if only the extraction spur is lost, no partial itinerary leaks out', () => {
  const dock = operation.itinerary.at(-1)!;
  const spur = operation.roads.findIndex((road) => road.to === dock.id);
  assert.ok(spur >= 0);
  const field = { ...operation, trails: [] };
  for (const mode of ['drive', 'foot'] as const) {
    assert.deepEqual(planRoute(field, mode, spur), { points: [], legs: [], distance: 0, ascent: 0 });
  }
});

test('a trail linked by position works in reverse and measures the ridge between two grid vertices', () => {
  const a: Site = { ...operation.itinerary[0]!, x: 0, z: 0, y: 3, id: 0 };
  const b: Site = { ...operation.itinerary[1]!, x: 4, z: 4, y: 4, id: 1 };
  const junction: Node = { x: 0, z: 4, y: 11, id: 2 };
  const field: Operation = {
    ...operation,
    nodes: [a, b, junction],
    sites: [b, a],
    itinerary: [a, b],
    roads: [a, b].map((pad) => ({
      minor: true,
      from: 2,
      to: pad.id,
      length: 4,
      line: [junction, pad].map((point) => ({ ...point, bridge: false })),
    })),
    trails: [
      [
        { x: 4, z: 4 },
        { x: 0, z: 0 },
      ],
    ],
    height: (x, z) => (x === 2 && z === 2 ? 5 : x === 0 ? 3 : 4),
  };
  const drive = planRoute(field, 'drive');
  assert.equal(drive.distance, 8);
  assert.equal(drive.ascent, 8);
  const foot = planRoute(field, 'foot');
  assert.equal(foot.distance, Math.hypot(4, 4));
  assert.equal(foot.ascent, 2);
  assert.deepEqual(foot.points, [
    { x: 0, y: 3, z: 0 },
    { x: 2, y: 5, z: 2 },
    { x: 4, y: 4, z: 4 },
  ]);
  assert.deepEqual(planRoute(field, 'foot', 0), foot);
});

test('a shorter two-road path beats a direct road with a long switchback', () => {
  const a = { ...operation.itinerary[0]!, x: 0, y: 3, z: 0, id: 0 };
  const b = { ...operation.itinerary[1]!, x: 60, y: 3, z: 0, id: 1 };
  const junction = { x: 30, y: 6, z: 0, id: 2 };
  const turn = { x: 30, y: 3, z: 40 };
  const road = (from: Node, to: Node, length: number, bend?: typeof turn) => ({
    from: from.id,
    to: to.id,
    length,
    minor: false,
    line: (bend ? [from, bend, to] : [from, to]).map((p) => ({ ...p, bridge: false })),
  });
  const field: Operation = {
    ...operation,
    sites: [a, b],
    nodes: [a, b, junction],
    roads: [road(a, b, 100, turn), road(a, junction, 30), road(junction, b, 30)],
    itinerary: [a, b],
    trails: [],
  };
  const trip = planRoute(field, 'drive');
  assert.equal(trip.distance, 60);
  assert.equal(trip.ascent, 3);
  const detour = planRoute(field, 'drive', 1);
  assert.equal(detour.distance, 100);
  assert.equal(detour.ascent, 0);
  assert.deepEqual(detour.points[1], turn);
});

function deckCount(op: Operation, mode: 'foot' | 'drive') {
  const markers = op.roads.flatMap((r) => r.line.filter((p) => p.bridge).slice(0, 1));
  return planRoute(op, mode).points.filter((p) => markers.some((m) => distance(m, p) < 1e-6)).length;
}

test('a squad can cross the Briar divide on dry ground while freight uses a bridge', () => {
  const op = generateOperation(provinces[0], 1007314);
  assert.equal(op.trails.length, 5);
  assert.equal(deckCount(op, 'drive'), 1);
  assert.equal(deckCount(op, 'foot'), 0);
  assert.ok(planRoute(op, 'foot').distance + 1200 < planRoute(op, 'drive').distance);
  assert.ok(op.trails[4]!.every((p) => op.height(p.x, p.z) > 0));
  assert.equal(generateOperation(provinces[5], 1007242).trails.length, 4);
});

test('a fault deployment crosses to both primary sites then returns to the original bank', () => {
  for (const province of firsts) {
    const op = generateOperation(province, 2007314);
    const ids = op.itinerary.map((s) => op.sites.findIndex((v) => s.id === v.id) < 3);
    assert.deepEqual(ids, [true, false, false, true]);
    assert.equal(deckCount(op, 'drive'), 2);
  }
});
