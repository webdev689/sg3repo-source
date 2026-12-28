// On worlds without a river on the way to a village, use a stretch of the local highway.
// Keep approach walks dry and clear of cliffs. Prefer long views across broken ground.
import { highway } from '../../client/src/mission/operations/highways.ts';
import { distance } from '../../client/src/mission/operations/land.ts';
import type { Region } from '../../client/src/mission/operations/regions.ts';
import { pointOnFoot } from './fieldStops.ts';
import type { RunPlan } from './crossing.ts';
export function throughRoad(op: Region, n: number): RunPlan | undefined {
  const { line } = highway(op);
  const stretch = n < 30 ? 460 : 260;
  const choices: { score: number; route: RunPlan }[] = [];
  for (const road of [line, line.toReversed()]) {
    for (let i = 5; i + 34 < road.length; i += 13) {
      const a = road[i]!,
        b = road[i + 3]!;
      if (a.bridge || op.height(a.x, a.z) < 1) continue;
      const path = [a],
        chain = [0];
      let total = 0,
        top = a.y,
        low = a.y,
        bridge = 0;
      for (let j = i + 1; j < road.length - 3 && total < stretch; j++) {
        const p = road[j]!;
        total += distance(road[j - 1]!, p);
        chain.push(total);
        path.push(p);
        if (p.bridge) bridge++;
        top = Math.max(top, p.y);
        low = Math.min(low, p.y);
      }
      if (total < stretch * 0.77 || path.at(-1)!.bridge) continue;
      const yaw = Math.atan2(b.x - a.x, a.z - b.z);
      for (const side of [1, -1]) {
        const lead = n >= 30 ? 9 : 24;
        const dx = lead * Math.cos(yaw) * side - 9 * Math.sin(yaw);
        const dz = lead * Math.sin(yaw) * side + 9 * Math.cos(yaw);
        const start = pointOnFoot({ x: a.x + dx, z: a.z + dz }, a, op);
        if (Math.max(Math.abs(start.x), Math.abs(start.z)) > op.radius - 12) continue;
        let last = op.height(a.x, a.z),
          rough = 0;
        for (let j = 1; j <= 14; j++) {
          const h = op.height(a.x + (dx * j) / 14, a.z + (dz * j) / 14);
          if (h < 0.6) {
            rough = 999;
            break;
          }
          rough = Math.max(rough, Math.abs(h - last));
          last = h;
        }
        if (rough > 1.05) continue;
        const end = path.at(-1)!,
          out = road[i + path.length + 1]!;
        const score =
          (top - low) * 0.7 + Math.min(bridge, 36) * 0.9 + distance(a, end) * 0.09 + total * 0.035 - rough * 22;
        choices.push({ score, route: { start, path, chain, total, town: out, cross: 0, shore: 0, highway: true } });
      }
    }
  }
  choices.sort((a, b) => b.score - a.score);
  return choices[n % 30]?.route;
}
