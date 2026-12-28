// Each observation bay has three replaceable inner leaves. The pressure pane
// behind them remains part of the ship's unbroken wall, even on an empty bay.
import { deck, wall, type ExpeditionPlan, type Room } from './expeditionPlan.ts';
import type { FieldPart } from './fieldDamage.ts';
import { sides } from './shiftKit.ts';
import { elevation } from './shiftStrata.ts';
import { lookout, sill, head } from './shiftVistas.ts';

export function windowFrame(r: Room, plan: ExpeditionPlan) {
  const side = lookout(r, plan);
  if (!side) return;
  const along = side === 'N' || side === 'S';
  const sign = side === 'N' || side === 'W' ? -1 : 1;
  const half = Math.min(6.8, (along ? r.w : r.d) / 2 - 3.5);
  const offset = (sign * ((along ? r.d : r.w) - wall)) / 2;
  const x = r.x + (along ? 0 : offset),
    z = r.z + (along ? offset : 0);
  return { side, half, x, z, floor: deck + elevation(plan, r.z) };
}

export function glassParts(plan: ExpeditionPlan) {
  const parts: FieldPart[] = [];
  if (plan.seed < 109) return parts;
  for (const r of plan.rooms) {
    const frame = windowFrame(r, plan);
    if (!frame) continue;
    const { side, x, z, floor, half } = frame;
    const yaw = (-sides.indexOf(side) * Math.PI) / 2,
      c = Math.round(Math.cos(yaw)),
      s = Math.round(Math.sin(yaw));
    const w = (2 * half) / 3;
    for (let i = 0; i < 3; i++) {
      const u = (i - 1) * w;
      parts.push({
        id: 'shift-pane-' + r.id + '-' + i,
        kind: 'bay',
        glass: true,
        paint: 0x8ab5c4,
        x: x + u * c + 0.06 * s,
        y: floor + (sill + head) / 2,
        z: z - u * s + 0.06 * c,
        w,
        h: head - sill,
        d: 0.12,
        yaw,
      });
    }
  }
  return parts;
}
