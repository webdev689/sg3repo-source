// What must hold of every region, whatever its seed: each place level and inside the map, each road on the land from
// one junction to another and no steeper than a Panther climbs, each bridge level, each footpath from site to site, and
// a route to extraction under every order. The tests hold a few regions to it and `sweep.ts` hundreds.
import assert from 'node:assert/strict';
import { deploy, missionTypes } from '../../client/src/mission/operations/deployments.ts';
import { distance } from '../../client/src/mission/operations/land.ts';
import type { Region } from '../../client/src/mission/operations/regions.ts';
import { planRoute } from '../../client/src/mission/operations/route.ts';

/** The least room between a road's surface and the land under it, and its steepest grade. */
export function checkRegion(op: Region): { clearance: number; grade: number } {
  const land = (x: number, z: number) => op.height(x, z);
  missionTypes.forEach((mode, i) => {
    const order = deploy(op, mode, i + 1);
    assert.equal(order.heights, op.heights, 'an order leaves the land as it is');
    assert.ok(order.brief.centre.y > 0, mode + ' is on land');
    assert.equal(planRoute(order, 'drive', order.brief.closed).legs.length, 3, mode + ' has a way to extraction');
  });
  for (const travel of ['drive', 'foot'] as const) assert.ok(planRoute(op, travel).distance > 300, travel);

  assert.equal(op.itinerary.map((s) => s.priority).join(), 'Insertion,Primary,Primary,Extraction');
  for (const site of op.sites) {
    const p = op.roads.find((road) => road.to === site.id)!.line.at(-6)!,
      ahead = (site.x - p.x) * Math.sin(site.angle) + (p.z - site.z) * Math.cos(site.angle);
    assert.ok(ahead > 0.99 * distance(site, p), 'a site faces the road that comes to it');
    assert.ok(
      op.sites.every((other) => other === site || distance(site, other) >= 124),
      'sites stand apart',
    );
  }
  assert.ok(op.landmarks.length >= 8, 'every kind of place found its ground');
  const city = op.landmarks.find((h) => h.city)?.city;
  if (city) {
    // The wall stands on level ground the whole way round, out to the end of its apron.
    const { half } = city.plan;
    for (let i = 0; i < 80; i++) {
      const t = ((i % 20) - 9.5) / 10,
        long = [half.x, half.z].map((h) => t * (h - 4)) as [number, number];
      const [u, v] = [
        [long[0], half.z + 30],
        [half.x + 30, long[1]],
        [long[0], -half.z - 30],
        [-half.x - 30, long[1]],
      ][Math.floor(i / 20)] as [number, number];
      const [x, , z] = city.p(u, 0, v);
      if (op.roadDistance(x, z) > 12) assert.ok(Math.abs(land(x, z) - city.y) < 0.45, 'level city wall');
    }
    assert.ok(op.outskirts.length >= 2, 'yards by the gates');
  }
  const pads = [
    ...op.sites.map((s) => ({ ...s, radius: 31 })),
    ...op.landmarks.filter((h) => !h.city && h.kind !== 'platform'),
    ...op.outskirts,
  ];
  for (const { x, y, z, radius, kind } of pads) {
    assert.ok(Math.max(Math.abs(x), Math.abs(z)) < op.radius - 28, kind + ' is inside the map');
    for (let a = 0; a < 6.28; a += 0.26) {
      const off = land(x + (radius - 4) * Math.sin(a), z + (radius - 4) * Math.cos(a)) - y;
      assert.ok(Math.abs(off) < 0.02, `${kind} is level, off by ${off.toFixed(2)}`);
    }
  }

  let clearance = Infinity,
    steepest = 0;
  op.roads.forEach(({ line, minor, from, to, street }, index) => {
    for (const [p, id] of [
      [line[0]!, from],
      [line.at(-1)!, to],
    ] as const) {
      const node = op.nodes[id]!;
      assert.ok(distance(p, node) < 1e-6 && p.y === node.y, 'a road starts and ends where it says');
    }
    const deck = line.filter((p) => p.bridge);
    if (deck.length) {
      assert.equal(planRoute(op, 'drive', index).legs.length, 3, 'a way round each crossing');
      assert.ok(
        deck.every((p) => p.y === deck[0]!.y),
        'a bridge is level',
      );
      // Where a road meets two flows of lava far apart, only the dry middle of it may be bridged.
      if (op.shape !== 'Lava branches')
        assert.ok(
          deck.some((p) => land(p.x, p.z) < op.water),
          'a bridge stands over water',
        );
    }
    const half = minor ? 3.5 : 5;
    const at = (i: number, out: number) => {
      const p = line[i]!,
        [a, b] = [line[i - 1] ?? p, line[i + 1] ?? p],
        d = distance(a, b);
      return { x: p.x + (out * (b.z - a.z)) / d, y: p.y, z: p.z - (out * (b.x - a.x)) / d };
    };
    /** How high the road stands over the land `out` metres from its middle, from one of its points to the next. */
    const over = (i: number, out: number) => {
      const [a, b] = [at(i - 1, out), at(i, out)];
      return [0, 0.5, 1].map((t) => a.y + (b.y - a.y) * t + 0.06 - land(a.x + (b.x - a.x) * t, a.z + (b.z - a.z) * t));
    };
    for (const site of op.sites)
      if (site.id !== to)
        assert.ok(street || line.every((p) => distance(site, p) > 72), 'a road keeps off other sites');
    for (let i = 1; i < line.length; i++) {
      steepest = Math.max(steepest, Math.abs(line[i]!.y - line[i - 1]!.y) / distance(line[i]!, line[i - 1]!));
      for (const side of [-1, 0, 1]) clearance = Math.min(clearance, ...over(i, side * half));
      if (street || line[i]!.bridge || line[i - 1]!.bridge) continue;
      for (const side of [-1, 1])
        assert.ok(Math.max(...over(i, side * (half + 0.52))) < 0.63, 'the land comes up to the skirt of a road');
    }
  });
  assert.ok(steepest < 0.188, `a road climbs ${steepest.toFixed(3)}`);
  assert.ok(clearance > 0, `the land cuts ${(-clearance).toFixed(2)} m into a road`);
  for (const trail of op.trails) {
    for (const end of [trail[0]!, trail.at(-1)!])
      assert.ok(
        op.sites.some((site) => distance(site, end) < 1e-6),
        'a footpath starts and ends at a site',
      );
    trail.slice(1).forEach((b, i) => {
      const a = trail[i]!,
        rise = Math.abs(land(a.x, a.z) - land(b.x, b.z));
      assert.ok(Math.min(land(a.x, a.z), land(b.x, b.z)) > 0, 'a footpath is dry');
      assert.ok(rise <= 0.8501 * distance(a, b), 'a footpath can be climbed');
    });
  }
  return { clearance, grade: steepest };
}
