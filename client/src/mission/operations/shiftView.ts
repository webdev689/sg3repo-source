// A room behind a sealed door or around an elbow has no line to the eye. Carry the angle between the
// jambs through each end of a passage. This is only for static batches. The mission still draws all actors.
import type { ExpeditionState } from '../../rules/operation.ts';
import type { Camera } from '../render/g.ts';
import { unsealed } from './expeditionPath.ts';
import { opening, type ExpeditionPlan, type Hall, type Room } from './expeditionPlan.ts';

interface Angle {
  middle: number;
  width: number;
}
const around = (angle: number) => Math.atan2(Math.sin(angle), Math.cos(angle));
function narrow(at: Camera, hall: Hall, end: number, prior: Angle): Angle | undefined {
  const { alongX } = hall;
  const margin = opening / 2 + 0.45;
  const x = hall.x - at.x + (alongX ? end : 0),
    z = hall.z - at.z + (alongX ? 0 : end);
  if (Math.abs(alongX ? x : z) < 0.37) return prior;
  const dx = alongX ? 0 : margin,
    dz = alongX ? margin : 0;
  const a = Math.atan2(z - dz, x - dx),
    b = Math.atan2(z + dz, x + dx);
  const half = around(b - a) * 0.5;
  const centre = around(a + half - prior.middle);
  const left = Math.max(-prior.width, centre - Math.abs(half));
  const right = Math.min(prior.width, centre + Math.abs(half));
  if (prior.width >= Math.PI) return { middle: a + half, width: Math.abs(half) };
  if (left > right) return;
  return { middle: prior.middle + (left + right) * 0.5, width: (right - left) * 0.5 };
}

export function sightlines(cam: Camera, plan: ExpeditionPlan, state: ExpeditionState) {
  const rooms = new Set<number>(),
    halls = new Set<number>();
  const { rooms: all, halls: links } = plan;
  const reach = (s: Room | Hall) =>
    Math.hypot(Math.max(0, Math.abs(cam.x - s.x) - s.w / 2), Math.max(0, Math.abs(cam.z - s.z) - s.d / 2));
  const far = (cam.atmosphere?.visibility ?? 52) + 2;
  const full = { middle: 0, width: Math.PI };
  const path = new Set<number>();
  const open = (hall: Hall) => {
    const door = plan.doors.find((d) => d.x === hall.x && d.z === hall.z);
    return !door || unsealed(door, state);
  };
  function visit(r: Room, angle: Angle) {
    if (path.has(r.id) || reach(r) > far) return;
    rooms.add(r.id);
    path.add(r.id);
    for (const [id, h] of links.entries()) {
      if ((h.a !== r.id && h.b !== r.id) || reach(h) > far) continue;
      const next = all[h.a === r.id ? h.b : h.a]!;
      if (path.has(next.id)) continue;
      const d = h.alongX ? (Math.sign(r.x - h.x) * h.w) / 2 : (Math.sign(r.z - h.z) * h.d) / 2;
      const inner = narrow(cam, h, d, angle);
      if (!inner) continue;
      halls.add(id);
      const outer = narrow(cam, h, -d, inner);
      if (outer && open(h)) visit(next, outer);
    }
    path.delete(r.id);
  }
  for (const r of all) if (reach(r) < 0.4) visit(r, full);
  for (const [id, h] of links.entries()) {
    if (reach(h) >= 0.4) continue;
    halls.add(id);
    const axis = h.alongX ? 'x' : 'z';
    for (const i of [h.a, h.b]) {
      if (open(h) || (cam[axis] - h[axis]) * (all[i]![axis] - h[axis]) >= 0) visit(all[i]!, full);
    }
  }
  // A camera cut can briefly sit outside the layout. Distance culling alone is safe there.
  if (!halls.size && !rooms.size) {
    for (const r of all) if (reach(r) < far) rooms.add(r.id);
    for (const [i, h] of links.entries()) if (reach(h) < far) halls.add(i);
  }
  return { rooms, halls };
}
