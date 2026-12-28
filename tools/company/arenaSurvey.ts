// A conservative geometry audit of the twelve fixed approaches in encounters.rs.
// The room also tries eight random approaches and checks actual occupation at
// warning and contact. This probe deliberately does not count those fallbacks.
import { interior, structure } from '../../client/src/mission/operations/expeditionGround.ts';
import { deck, gateDepth, opening, type ExpeditionPlan } from '../../client/src/mission/operations/expeditionPlan.ts';
import { crosses } from '../../client/src/mission/operations/expeditionPath.ts';
import { galleryParts } from '../../client/src/mission/operations/shiftGalleries.ts';
import { fitStores } from '../../client/src/mission/operations/shiftStorage.ts';
import { elevation } from '../../client/src/mission/operations/shiftStrata.ts';
import type { XZ } from '../../client/src/mission/operations/land.ts';

const cuts = [13, 10, 7].flatMap((radius) => [
  { x: radius, z: 0 },
  { x: -radius, z: 0 },
  { x: 0, z: radius },
  { x: 0, z: -radius },
]);
const rings = Array.from({ length: 19 }, (_spot, i) => ({
  x: 3.5 * Math.sin((i * 2 * Math.PI) / 19),
  z: 3.5 * Math.cos((i * 2 * Math.PI) / 19),
}));
// tables.rs, Kind::Bulwark and the aspect of the 208 by 172 pose sheet.
const shoulder = (4.6 * 104) / 172;

export function auditArena(plan: ExpeditionPlan) {
  const hull = [...structure(plan), ...galleryParts(plan)];
  fitStores(plan, hull);
  const obstacles = hull.map(({ x, y, z, w, h, d, yaw }) => {
    const across = Math.abs(Math.sin(yaw)) > 0.5;
    return { x, z, w: across ? d : w, d: across ? w : d, lo: y - h / 2, hi: y + h / 2 };
  });
  for (const { x, z, acrossX } of plan.doors)
    obstacles.push({
      x,
      z,
      w: acrossX ? opening : gateDepth,
      d: acrossX ? gateDepth : opening,
      lo: -Infinity,
      hi: Infinity,
    });
  const inside = interior(plan);
  const out = { guardian: 0, escorts: 0, rooms: 0, approaches: 0, blocked: 0 };
  for (const room of plan.rooms) {
    const boss = room.role === 'box';
    const here = boss ? plan.box : room;
    const base = deck + elevation(plan, here.z);
    const h = boss ? 4.6 : 2.35;
    const solids = obstacles.filter(
      (part) =>
        Math.abs(part.x - here.x) < 18 + part.w / 2 &&
        Math.abs(part.z - here.z) < 18 + part.d / 2 &&
        part.lo < base + h &&
        part.hi > base + 0.1,
    );
    const legal = (from: XZ, mark: XZ, size: number) => {
      const rise = deck + elevation(plan, mark.z);
      if (Math.abs(rise - base) > (boss ? 0.25 : 1.2) || inside(mark.x, mark.z) < 0) return false;
      return !solids.some((part) => crosses(part, from, mark, size) || crosses(part, mark, mark, Math.max(size, 0.5)));
    };
    let count = 0;
    for (const delta of cuts) {
      const mark = { x: here.x + delta.x, z: here.z + delta.z };
      if (!legal(here, mark, boss ? shoulder : 0.25)) continue;
      count++;
      if (!boss) continue;
      let escorts = 0;
      for (const spot of rings) {
        const end = { x: mark.x + spot.x, z: mark.z + spot.z };
        if (Math.hypot(here.x - end.x, here.z - end.z) >= 4.5 && legal(mark, end, 0.25)) escorts++;
      }
      out.escorts = Math.max(escorts, out.escorts);
    }
    if (boss) out.guardian = count;
    else {
      out.rooms++;
      out.approaches += count;
      if (count === 0) out.blocked++;
    }
  }
  return out;
}
