// The glass links two live rooms, with a sealed well between them. Its
// silhouette follows the same room edges as an open passage, but neither
// the collision plan nor the guidance graph gains an opening.
import { gateHeight, opening, wall, type ExpeditionPlan, type Hall, type Room, type Side } from './expeditionPlan.ts';
import { evidenceWall } from './shiftEvidence.ts';
import { elevation } from './shiftStrata.ts';
import { traceSites } from './traceSites.ts';
import { random } from './land.ts';

export type Well = Hall & { near: Side; far: Side; rise: number };
const surveyed = new WeakMap<ExpeditionPlan, readonly Well[]>();

export function watch(plan: ExpeditionPlan) {
  return wells(plan)[0];
}

export function wells(plan: ExpeditionPlan): readonly Well[] {
  const cached = surveyed.get(plan);
  if (cached) return cached;
  const rng = random(plan.seed ^ 0x37a8005);
  const marks = traceSites(plan);
  function clear(r: Room, side: Side) {
    return (
      !r.crossing &&
      !r.opens.includes(side) &&
      side !== evidenceWall(r) &&
      !marks.some((mark) => mark.room === r && mark.side === side && Math.abs(mark.u) < 4.8) &&
      !(r.role === 'arrival' && (side === 'N' || side === 'S'))
    );
  }
  const choices: { score: number; well: Well }[] = [];
  const original = plan.seed < 109;
  for (const a of plan.rooms)
    for (const b of plan.rooms) {
      const alongX = a.z === b.z;
      if (alongX ? b.x <= a.x : b.z <= a.z || a.x !== b.x) continue;
      const gap = alongX ? b.x - a.x - (a.w + b.w) / 2 : b.z - a.z - (a.d + b.d) / 2;
      if (gap < 4 || gap > (original ? 31 : 46)) continue;
      const near = alongX ? 'E' : 'S',
        far = alongX ? 'W' : 'N';
      if (!clear(a, near) || !clear(b, far)) continue;
      const x = a.x + (alongX ? (gap + a.w) / 2 : 0),
        z = a.z + (alongX ? 0 : (gap + a.d) / 2);
      const w = alongX ? gap : opening,
        d = alongX ? opening : gap;
      const blocks = (s: Pick<Hall, 'x' | 'z' | 'w' | 'd'>) =>
        s !== a && s !== b && 2 * Math.abs(x - s.x) < w + s.w + 2 * wall && 2 * Math.abs(z - s.z) < d + s.d + 2 * wall;
      if (plan.rooms.some(blocks) || plan.halls.some(blocks)) continue;
      const rise = elevation(plan, b.z) - elevation(plan, a.z);
      const score =
        rng() +
        3 * Number(rise !== 0) +
        2 * Number(a.form === 'court' || b.form === 'court') +
        Number([a, b].some((r) => r.role === 'roll' || r.role === 'release'));
      const bonus = !original && (a.landmark || b.landmark) ? 3 : 0;
      choices.push({
        score: score + bonus,
        well: { a: a.id, b: b.id, alongX, x, z, w, d, h: gateHeight, near, far, rise },
      });
    }
  // No two shafts can cross, and each occupied room gets at most one pair
  // of panes. This also bounds the portal search through facing windows.
  const chosen: Well[] = [];
  for (const { well: w } of choices.sort((a, b) => b.score - a.score)) {
    const taken = chosen.some(
      (h) =>
        h.a === w.a ||
        h.b === w.a ||
        h.a === w.b ||
        h.b === w.b ||
        (2 * Math.abs(h.x - w.x) < h.w + w.w + 2 * wall && 2 * Math.abs(h.z - w.z) < h.d + w.d + 2 * wall),
    );
    if (taken) continue;
    chosen.push(w);
    if (original || chosen.length === 3) break;
  }
  surveyed.set(plan, chosen);
  return chosen;
}
