// The outline of solid scenery, in the horizontal plane. A cut through a leaning pipe, box or panel can give a
// different outline from the whole thing seen from above.
import type { Point } from '../render/g.ts';
import type { Stand } from './structures.ts';

type Pair = [number, number];

/** The outside corners in counterclockwise order from the leftmost. Use micrometres for the turns so the last
 *  bit of a length cannot decide which edge a browser or the room chooses. The ground packet keeps millimetres. */
export function convexHull(points: readonly (readonly [number, number])[]): Pair[] {
  const unit = 1e6;
  const sorted = points.map(([x, z]): Pair => [Math.round(x * unit), Math.round(z * unit)]);
  sorted.sort(([x, z], [u, v]) => x - u || z - v);
  if (!sorted.length) return [];
  const first = sorted[0]!,
    last = sorted.at(-1)!;
  if (first[0] === last[0] && first[1] === last[1]) return [[first[0] / unit, first[1] / unit]];
  const half = () => {
    const side: Pair[] = [];
    for (const p of sorted) {
      while (side.length >= 2) {
        const a = side[side.length - 2]!,
          b = side[side.length - 1]!;
        if ((b[0] - a[0]) * (p[1] - a[1]) > (b[1] - a[1]) * (p[0] - a[0])) break;
        side.pop();
      }
      side.push(p);
    }
    side.pop();
    return side;
  };
  const lower = half();
  sorted.reverse();
  const rim = lower.concat(half());
  return rim.map(([x, z]) => [x / unit, z / unit]);
}

/** A minimum-area rectangle has one side along an edge of the convex hull. A diagonal of a panel, even a
 *  rectangular one, used to leave the corners of its box hanging in the air beside it. */
function rectangle(rim: Pair[]) {
  let area = Infinity,
    ux = 1,
    uz = 0,
    left = 0,
    right = 0,
    front = 0,
    back = 0;
  for (const [i, [x, z]] of rim.entries()) {
    const [u, v] = rim[(i + 1) % rim.length]!,
      run = u - x,
      rise = v - z;
    const length = Math.sqrt(run * run + rise * rise);
    const c = run / length,
      s = rise / length;
    let west = Infinity,
      east = -Infinity,
      north = Infinity,
      south = -Infinity;
    for (const [x, z] of rim) {
      const along = x * c + z * s,
        across = z * c - x * s;
      west = Math.min(west, along);
      east = Math.max(east, along);
      north = Math.min(north, across);
      south = Math.max(south, across);
    }
    const size = (east - west) * (south - north);
    if (size + 1e-9 < area) [area, ux, uz, left, right, front, back] = [size, c, s, west, east, north, south];
  }
  const along = (left + right) / 2,
    across = (front + back) / 2;
  return {
    x: along * ux - across * uz,
    z: along * uz + across * ux,
    w: right - left,
    d: back - front,
    yaw: Math.atan2(-uz, ux),
    ux,
    uz,
  };
}

export function propHull(points: readonly Point[], foot: number, head: number) {
  const low = foot + 0.1,
    at: Pair[] = [];
  let bottom = Infinity,
    top = -Infinity;
  for (const [i, [x, y, z]] of points.entries()) {
    bottom = Math.min(bottom, y);
    top = Math.max(top, y);
    if (y >= low && y <= head) at.push([x, z]);
    for (let j = i + 1; j < points.length; j++) {
      const [u, v, w] = points[j]!;
      for (const cut of [low, head])
        if ((y - cut) * (v - cut) < 0) {
          const t = (cut - y) / (v - y);
          at.push([x + t * (u - x), z + t * (w - z)]);
        }
    }
  }
  const rim = convexHull(at);
  if (rim.length < 2) return undefined;
  const { ux, uz, ...plan } = rectangle(rim);
  // A lean along either axis means that the low part stops a body only where it actually meets it.
  const straight = points.every(([x, , z]) => {
    const dx = x - plan.x,
      dz = z - plan.z;
    return Math.abs(dx * ux + dz * uz) <= plan.w / 2 + 0.2 && Math.abs(dz * ux - dx * uz) <= plan.d / 2 + 0.2;
  });
  const [base, crown] = straight ? [bottom, top] : [Math.max(bottom, foot), Math.min(top, head)];
  const stand: Stand = { ...plan, y: (base + crown) / 2, h: crown - base };
  return { stand, rim };
}
