// What must hold of every region, whatever its seed: each place level and inside the map, each road on the land and
// no steeper than a Panther climbs, and a route to extraction under every order. The tests hold a few regions to it
// and `sweep.ts` hundreds.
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
  op.roads.forEach(({ line, minor }, index) => {
    if (line.some((p) => p.bridge))
      assert.equal(planRoute(op, 'drive', index).legs.length, 3, 'a way round each crossing');
    const half = minor ? 3.5 : 5;
    const at = (i: number, side: number) => {
      const p = line[i]!,
        [a, b] = [line[i - 1] ?? p, line[i + 1] ?? p],
        d = distance(a, b);
      return { x: p.x + (side * half * (b.z - a.z)) / d, y: p.y, z: p.z - (side * half * (b.x - a.x)) / d };
    };
    for (let i = 1; i < line.length; i++) {
      steepest = Math.max(steepest, Math.abs(line[i]!.y - line[i - 1]!.y) / distance(line[i]!, line[i - 1]!));
      for (const side of [-1, 0, 1]) {
        const [a, b] = [at(i - 1, side), at(i, side)];
        for (const t of [0, 0.5, 1])
          clearance = Math.min(
            clearance,
            a.y + (b.y - a.y) * t + 0.06 - land(a.x + (b.x - a.x) * t, a.z + (b.z - a.z) * t),
          );
      }
    }
  });
  assert.ok(steepest < 0.188, `a road climbs ${steepest.toFixed(3)}`);
  assert.ok(clearance > 0, `the land cuts ${(-clearance).toFixed(2)} m into a road`);
  for (const trail of op.trails)
    trail.slice(1).forEach((b, i) => {
      const a = trail[i]!,
        rise = Math.abs(land(a.x, a.z) - land(b.x, b.z));
      assert.ok(Math.min(land(a.x, a.z), land(b.x, b.z)) > 0, 'a footpath is dry');
      assert.ok(rise <= 0.8501 * distance(a, b), 'a footpath can be climbed');
    });
  return { clearance, grade: steepest };
}
