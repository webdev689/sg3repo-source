// Both the room survey and the field's route planner use these footprints.
// Fixed fittings face a cardinal direction. Rotate local dimensions once.
import type { Room } from './expeditionPlan.ts';
import type { XZ } from './land.ts';
import type { Way } from './ways.ts';

export type Footprint = XZ & { w: number; d: number };
export function footprint({ x, z, w, d, yaw }: Footprint & { yaw: number }): Footprint {
  return Math.abs(Math.sin(yaw)) > 0.5 ? { x, z, w: d, d: w } : { x, z, w, d };
}

// A standing soldier needs room for their shoulders. A projected floor marking only needs a clear line.
export function crosses(c: Footprint, from: XZ, to: XZ, margin = 0) {
  let low = 0,
    high = 1;
  for (const axis of ['x', 'z'] as const) {
    const delta = to[axis] - from[axis];
    const centre = c[axis] - from[axis];
    const half = (axis === 'x' ? c.w : c.d) / 2 + margin;
    if (delta === 0) {
      if (Math.abs(centre) >= half) return false;
      continue;
    }
    const a = (centre - half) / delta,
      b = (centre + half) / delta;
    low = Math.max(low, Math.min(a, b));
    high = Math.min(high, Math.max(a, b));
    if (low >= high) return false;
  }
  return true;
}

export function clearAisle(room: Room, from: XZ, solids: readonly Footprint[], wall: number): Way | undefined {
  // Same clearance as traversal::RADIUS. Both central aisles are always clear.
  const clear = (a: XZ, b: XZ) => !solids.some((part) => crosses(part, a, b, 0.23));
  const east = { x: room.x, z: from.z };
  const south = { x: from.x, z: room.z };
  const alongX = clear(from, east);
  const alongZ = clear(from, south);
  if (alongX && (!alongZ || Math.abs(from.x - room.x) < Math.abs(from.z - room.z))) return [[east.x, east.z]];
  if (alongZ) return [[south.x, south.z]];

  // At a lift skirt or behind a wall fitting both direct turns can be
  // blocked. Try a dogleg around the projecting edge on either axis.
  for (const clearance of [0.47, 0.26]) {
    let best: Way | undefined;
    let cost = Infinity;
    for (const solid of solids)
      for (const sign of [-1, 1])
        for (const axis of ['z', 'x'] as const) {
          const width = axis === 'z' ? 'd' : 'w';
          const value = solid[axis] + sign * (solid[width] / 2 + clearance);
          const gap = Math.abs(value - from[axis]);
          if (gap >= cost || Math.abs(value - room[axis]) > (room[width] - wall) / 2 - 0.23) continue;
          const bend = { x: from.x, z: from.z, [axis]: value };
          const aisle = { x: room.x, z: room.z, [axis]: value };
          if (!clear(from, bend) || !clear(bend, aisle)) continue;
          best = [
            [bend.x, bend.z],
            [aisle.x, aisle.z],
          ];
          cost = gap;
        }
    if (best) return best;
  }
  return undefined;
}
