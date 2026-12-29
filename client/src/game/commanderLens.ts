// A metre-based boom. Retraction is immediate, even in a slow frame. Recovery is bounded.
import { courtHeight } from '../gpu/courtAnnex.ts';
import { courtObstructed } from '../gpu/courtSight.ts';
import { courtBoundary } from '../gpu/districts.ts';
import type { City } from '../gpu/raumData.ts';
import { mix } from '../gpu/raumPath.ts';
import type { Camera } from '../mission/keel/keel.ts';

export type Eye = Omit<Camera, 'fov'>;
type Point = Pick<Eye, 'x' | 'y' | 'z'>;
export type Clearance = (from: Point, to: Point) => number;
const margin = 0.22;

// Intersect the whole segment in each counter's local axes. Thin or turned obstructions
// between clear endpoints count. A seated pivot starts inside its own bench.
function counters(from: Point, deltaX: number, deltaZ: number, blocks: City['blocks'], seated: boolean) {
  let limit = 1;
  for (const b of blocks) {
    const x = from.x - b.x,
      z = from.z - b.z;
    const localX = x * b.c - z * b.s,
      localZ = x * b.s + z * b.c;
    const stepX = deltaX * b.c - deltaZ * b.s,
      stepZ = deltaX * b.s + deltaZ * b.c;
    if (seated && Math.abs(localX) <= b.w / 2 && Math.abs(localZ) <= b.d / 2) continue;
    const w = b.w / 2 + margin,
      depth = b.d / 2 + margin;
    let low = 0,
      high = limit;
    if (Math.abs(stepX) < 1e-9) {
      if (Math.abs(localX) > w) continue;
    } else {
      low = Math.max(low, ((stepX > 0 ? -w : w) - localX) / stepX);
      high = Math.min(high, ((stepX > 0 ? w : -w) - localX) / stepX);
    }
    if (low > high) continue;
    if (Math.abs(stepZ) < 1e-9) {
      if (Math.abs(localZ) > depth) continue;
    } else {
      low = Math.max(low, ((stepZ > 0 ? -depth : depth) - localZ) / stepZ);
      high = Math.min(high, ((stepZ > 0 ? depth : -depth) - localZ) / stepZ);
    }
    if (low <= high) limit = low;
  }
  return limit;
}

function lastClear(low: number, high: number, blocked: (t: number) => boolean) {
  for (let i = 0; i < 10; i++) {
    const mid = (low + high) / 2;
    if (blocked(mid)) high = mid;
    else low = mid;
  }
  return low;
}

export function courtClearance(from: Point, to: Point, blocks: City['blocks'], sight: City['blocks'], seated: boolean) {
  const deltaX = to.x - from.x,
    deltaZ = to.z - from.z;
  const length = Math.hypot(deltaX, deltaZ);
  let limit = counters(from, deltaX, deltaZ, blocks, seated);
  // The authored floors and rails also bound a seated orbit. Refine the first crossing
  // so the lens glides along slopes instead of moving in increments of a whole sample.
  const outside = (t: number) => {
    const x = from.x + deltaX * t,
      z = from.z + deltaZ * t;
    return !courtBoundary(x, z) || courtHeight(x, z) + margin > mix(from.y, to.y, t);
  };
  const steps = Math.max(1, Math.ceil((length * limit) / 0.12));
  for (let i = 1; i <= steps; i++) {
    const t = (i / steps) * limit;
    if (outside(t)) {
      limit = lastClear(((i - 1) / steps) * limit, t, outside);
      break;
    }
  }
  // Indexed sight catches facades absent from the movement boxes.
  const wall = (t: number) => courtObstructed(sight, from.x, from.z, from.x + deltaX * t, from.z + deltaZ * t) === true;
  if (!wall(limit)) return limit;
  return Math.max(0, lastClear(0, limit, wall) - margin / Math.max(0.01, length));
}

export class CommanderLens {
  private reach = 0;
  private blocked = false;

  place(eye: Eye, ground: number, seated: boolean, clearance: Clearance, dt: number, steady: boolean, reset: boolean) {
    const { x, z, yaw, pitch } = eye;
    const pivot = { x, z, y: ground + (seated ? 1.02 : 1.39) };
    const angle = Math.min(0.69, Math.max(-0.39, 0.22 - pitch * 0.72));
    const back = (seated ? 2.68 : 3.08) * Math.cos(angle);
    const side = 0.54;
    const goal = {
      x: x - Math.sin(yaw) * back + Math.cos(yaw) * side,
      z: z + Math.cos(yaw) * back + Math.sin(yaw) * side,
      // Stay above a seat back or the deck, and below the vessel's header.
      y: Math.max(ground + (seated ? 1.18 : 0.36), Math.min(ground + 2.95, pivot.y + Math.tan(angle) * back)),
    };
    const room = back * clearance(pivot, goal);
    this.reach = reset || steady ? room : Math.min(room, this.reach + Math.max(0, dt) * 7.5);
    // Never show the inside of the card. Require extra space to return so a doorway
    // cannot flip the view on every frame. The player's preference stays untouched.
    const distance = this.reach;
    this.blocked = distance < (!reset && this.blocked ? 1.22 : 1.08);
    if (this.blocked) return;

    const t = distance / back;
    const y = mix(pivot.y, goal.y, t);
    // The card faces the lens. Its nearer corner is closer than the boot centre.
    const edge = (0.735 * side) / Math.hypot(back, side);
    const cap = ground + (seated ? 1.55 : 1.98) - y;
    const head = Math.atan2(cap, distance + (cap < 0 ? edge : -edge));
    const feet = Math.atan2(ground - y, distance - edge);
    const half = Math.max(1.095 / 2, (head - feet) / 2 + 0.05);
    const aim = Math.atan2(pivot.y - goal.y, back);
    return {
      x: mix(x, goal.x, t),
      z: mix(z, goal.z, t),
      y,
      yaw,
      pitch: Math.max(head - half + 0.05, Math.min(feet + half - 0.05, aim)),
      fov: 2 * half,
    };
  }
}
