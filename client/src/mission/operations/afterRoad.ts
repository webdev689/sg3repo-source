// The army restores the span first. At a new survey one approach can still be under repair.
// Place the same breakable panels the city's roads use, leaving the other lane for relief.
import { After } from '../../../../shared/war/aftermath.ts';
import { barricade } from './fieldDamage.ts';
import { distance, type XZ } from './land.ts';
import type { SortiePlan } from './sortiePlan.ts';

export function diverted(plan: SortiePlan, clear: (at: XZ, radius: number) => boolean) {
  if (!((plan.field.after ?? 0) & After.crossing)) return [];
  const { ground, region, centre, bunker } = plan;
  let best = Infinity;
  let work: { x: number; z: number; turn: number } | undefined;
  for (const { line, minor } of region.roads) {
    for (let i = 2; i < line.length - 2; i++) {
      const at = line[i]!;
      if (at.bridge || at.roof !== undefined || ground.within(at.x, at.z) < 20) continue;
      const left = line[i - 2]!,
        right = line[i + 2]!;
      const score = distance(at, centre) + (left.bridge || right.bridge ? 0 : 600) + (minor ? 90 : 0);
      if (score >= best || distance(left, right) < 1) continue;
      const turn = Math.atan2(right.x - left.x, left.z - right.z);
      const point = (n: number) => ({ x: at.x + n * Math.cos(turn), z: at.z + n * Math.sin(turn) });
      const mid = point(1.9);
      if (!clear(mid, 3) || (bunker && Math.min(distance(bunker, mid), distance(bunker.entry, mid)) < 32)) continue;
      const lane = [-4, -2, 0, 2, 4].map((n) => ground.near(point(n)));
      // Barriers sit on the bed. A ramp under an interchange may be open to navigation on
      // the upper deck only. Never put a row under that deck or across a divided approach.
      if (lane.some((id) => !ground.outdoors(id) || ground.floors[id] !== ground.heights[id])) continue;
      const floors = lane.map((id) => ground.floors[id]!);
      if (Math.max(...floors) - Math.min(...floors) > 0.65) continue;
      work = { ...mid, turn };
      best = score;
    }
  }
  return work ? barricade('repair-approach', work.x, region.height, work.z, work.turn) : [];
}
