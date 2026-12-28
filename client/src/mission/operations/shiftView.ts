// Carry the angle between the jambs through both ends of each passage. Only static geometry and its
// attached fixtures use this list. The mission still draws all actors, even on the other side of a door.
import type { ExpeditionState } from '../../rules/operation.ts';
import type { Camera } from '../render/g.ts';
import { basis, inView, modelPlanes, zoom } from '../render/geometry.ts';
import { elevation } from './shiftStrata.ts';
import { wells } from './shiftLookthrough.ts';
import { unsealed } from './expeditionPath.ts';
import {
  deck,
  gateHeight,
  opening,
  wall,
  type Door,
  type ExpeditionPlan,
  type Hall,
  type Room,
} from './expeditionPlan.ts';

interface Angle {
  middle: number;
  width: number;
}
const around = (angle: number) => Math.atan2(Math.sin(angle), Math.cos(angle));
// Keep a little clearance beyond the collar so the near plane cannot clip the edge of a jamb.
const collar = wall / 2 + 0.1;
function narrow(at: Camera, hall: Hall, end: number, prior: Angle): Angle | undefined {
  const { alongX } = hall;
  const margin = opening / 2 + collar;
  const x = hall.x - at.x + (alongX ? end : 0),
    z = hall.z - at.z + (alongX ? 0 : end);
  if (Math.abs(alongX ? x : z) <= collar && Math.abs(alongX ? z : x) <= margin) return prior;
  const dx = alongX ? 0 : margin,
    dz = alongX ? margin : 0;
  const a = Math.atan2(z - dz, x - dx),
    b = Math.atan2(z + dz, x + dx);
  const half = around(b - a) * 0.5;
  if (prior.width >= Math.PI) return { middle: a + half, width: Math.abs(half) };
  const centre = around(a + half - prior.middle);
  const left = Math.max(-prior.width, centre - Math.abs(half));
  const right = Math.min(prior.width, centre + Math.abs(half));
  if (left > right) return;
  return { middle: prior.middle + (left + right) * 0.5, width: (right - left) * 0.5 };
}

function end(h: Hall, r: Room) {
  return h.alongX ? (Math.sign(r.x - h.x) * h.w) / 2 : (Math.sign(r.z - h.z) * h.d) / 2;
}

export function sightlines(
  cam: Camera,
  plan: ExpeditionPlan,
  state: ExpeditionState,
  viewport?: readonly [number, number],
  closing?: Door,
) {
  // A cold room behind the eye can cost several texture uploads before any
  // piece reaches the renderer. Reject a branch only if even its entire near
  // doorway, with the collar and a two-metre margin, misses the real camera.
  const planes =
    viewport && viewport[0] > 0 && viewport[1] > 0 ? modelPlanes(cam, basis(cam), ...zoom(...viewport)) : undefined;
  const radius = Math.hypot(opening / 2 + collar, gateHeight / 2) + 2;
  const inSight = (h: Hall, d: number) => {
    if (!planes) return true;
    const x = h.x + (h.alongX ? d : 0),
      z = h.z + (h.alongX ? 0 : d);
    return inView(planes, x, deck + elevation(plan, z) + gateHeight / 2, z, radius);
  };
  const rooms = new Set<number>(),
    halls = new Set<number>(),
    warmRooms = new Set<number>();
  const { rooms: all, halls: links } = plan;
  const windows = wells(plan);
  const reach = (s: Room | Hall) =>
    Math.hypot(Math.max(0, Math.abs(cam.x - s.x) - s.w / 2), Math.max(0, Math.abs(cam.z - s.z) - s.d / 2));
  const far = (cam.atmosphere?.visibility ?? 52) + 2;
  const full = { middle: 0, width: Math.PI };
  const path = new Set<number>();
  const open = (hall: Hall) => {
    const door = plan.doors.find((d) => d.x === hall.x && d.z === hall.z);
    return !door || door === closing || unsealed(door, state);
  };
  // A partner can lift a seal while we approach. Prepare only the nearest chamber behind a visible
  // lock, without submitting it, walking its exits, or bringing its effects to life.
  let nearest = 24;
  function prepare(h: Hall, next: Room) {
    const distance = Math.hypot(h.x - cam.x, h.z - cam.z);
    if (distance > nearest || reach(next) > far) return;
    nearest = distance;
    warmRooms.clear();
    warmRooms.add(next.id);
  }
  function visit(r: Room, angle: Angle, entry?: Hall) {
    if (path.has(r.id) || reach(r) > far) return;
    rooms.add(r.id);
    warmRooms.delete(r.id);
    path.add(r.id);
    for (const [id, h] of links.entries()) {
      if (h === entry || (h.a !== r.id && h.b !== r.id) || reach(h) > far) continue;
      const next = all[h.a === r.id ? h.b : h.a]!;
      if (path.has(next.id)) continue;
      const d = end(h, r);
      if (!inSight(h, d)) continue;
      const inner = narrow(cam, h, d, angle);
      if (!inner) continue;
      halls.add(id);
      if (!open(h)) {
        if (!rooms.has(next.id) && narrow(cam, h, 0, inner)) prepare(h, next);
        continue;
      }
      const outer = narrow(cam, h, -d, inner);
      if (outer) visit(next, outer, h);
    }
    // Carry the sight cone through the two panes just as at a doorway.
    // The well is never added to the set of walkable halls.
    for (const well of windows) {
      if (r.id !== well.a && r.id !== well.b) continue;
      const next = all[r.id === well.a ? well.b : well.a]!;
      const d = end(well, r);
      if (!path.has(next.id) && inSight(well, d)) {
        const inner = narrow(cam, well, d, angle);
        const outer = inner && narrow(cam, well, -d, inner);
        if (outer) visit(next, outer);
      }
    }
    path.delete(r.id);
  }
  // At a threshold start from just one space. Starting an unrestricted search in both adjoining
  // rooms made entire side passages come and go as soon as the camera touched the corridor.
  const room = all.find((r) => reach(r) <= collar);
  if (room) visit(room, full);
  else
    for (const [id, h] of links.entries()) {
      if (reach(h) > collar) continue;
      halls.add(id);
      const axis = h.alongX ? 'x' : 'z';
      const pass = open(h);
      for (const i of [h.a, h.b]) {
        const next = all[i]!;
        const d = end(h, next);
        if (!pass && (cam[axis] - h[axis]) * d < 0) prepare(h, next);
        else visit(next, narrow(cam, h, d, full)!, h);
      }
    }
  // A camera cut can briefly sit outside the layout. Distance culling alone is safe there.
  if (!halls.size && !rooms.size) {
    for (const r of all) if (reach(r) < far) rooms.add(r.id);
    for (const [i, h] of links.entries()) if (reach(h) < far) halls.add(i);
  }
  return { rooms, halls, warmRooms };
}
