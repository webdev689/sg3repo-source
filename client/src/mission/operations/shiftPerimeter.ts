import { wall as thickness, opening, type ExpeditionPlan, type Hall } from './expeditionPlan.ts';
import { elevation } from './shiftStrata.ts';
import { random } from './land.ts';

// Check the entire strip out from the reveal, including other passageways. An interior wall can
// have a shallow enclosed service bay, but never a view through a second wing of the building.
export function exposed(h: Hall, plan: ExpeditionPlan, side: number) {
  const across = (r: Pick<Hall, 'x' | 'z' | 'w' | 'd'>) => {
    // The two end walls form the jambs. Any other wing has to clear the strip, including
    // its return even if the centre of that wing lies on the opposite side of this hall.
    if (r === plan.rooms[h.a] || r === plan.rooms[h.b]) return false;
    const dx = r.x - h.x,
      dz = r.z - h.z;
    const far = side * (h.alongX ? dz : dx) + (h.alongX ? r.d : r.w) / 2;
    const gap = Math.abs(h.alongX ? dx : dz) - (h.alongX ? r.w : r.d) / 2;
    return far > opening / 2 && gap <= (h.alongX ? h.w : h.d) / 2 + thickness;
  };
  return !plan.rooms.some(across) && !plan.halls.some(across);
}

// The service walk belongs on the exposed perimeter and never on a gate or an incline.
// Prefer long spans with room for the remains of the adjacent hull. Resolve ties by seed.
export function expose(plan: ExpeditionPlan) {
  let best: Hall | undefined;
  let sign: 1 | -1 = 1;
  let score = 0;
  const rng = random(Math.imul(plan.seed, 0x69394));
  for (const h of plan.halls) {
    if (h.service) continue;
    if (elevation(plan, plan.rooms[h.a]!.z) !== elevation(plan, plan.rooms[h.b]!.z)) continue;
    if (plan.doors.some((d) => d.x === h.x && d.z === h.z)) continue;
    for (const side of [-1, 1] as const) {
      if (!exposed(h, plan, side)) continue;
      const n = (h.alongX ? h.w : h.d) + rng() * 3;
      if (n > score) {
        score = n;
        best = h;
        sign = side;
      }
    }
  }
  if (best) best.exterior = sign;
}
