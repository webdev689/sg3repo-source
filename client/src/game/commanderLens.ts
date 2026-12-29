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
function counters(from: Point, dx: number, dz: number, blocks: City['blocks'], seated: boolean) {
  let limit = 1;
  for (const b of blocks) {
    const x = from.x - b.x,
      z = from.z - b.z;
    const u = x * b.c - z * b.s,
      v = x * b.s + z * b.c;
    const du = dx * b.c - dz * b.s,
      dv = dx * b.s + dz * b.c;
    if (seated && Math.abs(u) <= b.w / 2 && Math.abs(v) <= b.d / 2) continue;
    const w = b.w / 2 + margin,
      d = b.d / 2 + margin;
    let lo = 0,
      hi = limit;
    if (Math.abs(du) < 1e-9) {
      if (Math.abs(u) > w) continue;
    } else {
      lo = Math.max(lo, ((du > 0 ? -w : w) - u) / du);
      hi = Math.min(hi, ((du > 0 ? w : -w) - u) / du);
    }
    if (lo > hi) continue;
    if (Math.abs(dv) < 1e-9) {
      if (Math.abs(v) > d) continue;
    } else {
      lo = Math.max(lo, ((dv > 0 ? -d : d) - v) / dv);
      hi = Math.min(hi, ((dv > 0 ? d : -d) - v) / dv);
    }
    if (lo <= hi) limit = lo;
  }
  return limit;
}

function lastClear(lo: number, hi: number, blocked: (t: number) => boolean) {
  for (let i = 0; i < 10; i++) {
    const mid = (lo + hi) / 2;
    if (blocked(mid)) hi = mid;
    else lo = mid;
  }
  return lo;
}

export function courtClearance(from: Point, to: Point, blocks: City['blocks'], sight: City['blocks'], seated: boolean) {
  const dx = to.x - from.x,
    dz = to.z - from.z;
  const length = Math.hypot(dx, dz);
  let limit = counters(from, dx, dz, blocks, seated);
  // The authored floors and rails also bound a seated orbit. Refine the first crossing
  // so the lens glides along slopes instead of moving in increments of a whole sample.
  const outside = (t: number) => {
    const x = from.x + dx * t,
      z = from.z + dz * t;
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
  const wall = (t: number) => courtObstructed(sight, from.x, from.z, from.x + dx * t, from.z + dz * t) === true;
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
