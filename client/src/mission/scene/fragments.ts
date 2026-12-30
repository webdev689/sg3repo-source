// Pure draw routines shared by the room's salvage panels and Operations.
import type { G, Colour, Point } from '../render/g.ts';
import type { Run } from '../run.ts';
import { hashFloat } from './smoke.ts';

type Panel = Run['cover'][number];
type Cuts = Run['craters'];
type Cut = Cuts[number];

/** How far a point is from a cut's middle, or from the line a furrow runs along. */
function offOf({ x: cx, z: cz, tx, tz }: Cuts[number], x: number, z: number) {
  if (tx === undefined || tz === undefined) return Math.hypot(x - cx, z - cz);
  const [dx, dz] = [tx - cx, tz - cz];
  const part = Math.min(1, Math.max(0, ((x - cx) * dx + (z - cz) * dz) / Math.max(1e-9, dx * dx + dz * dz)));
  return Math.hypot(x - cx - dx * part, z - cz - dz * part);
}

/** The square a cut changes the ground in: its lowest x and z, then its highest. */
export function cutBounds({ x, z, radius, lip, tx = x, tz = z }: Cuts[number]) {
  const r = radius * (lip ? 1.3 : 1);
  return [Math.min(x, tx) - r, Math.min(z, tz) - r, Math.max(x, tx) + r, Math.max(z, tz) + r] as const;
}

/** Whether a cut changes the ground anywhere between two corners, the first the lower in x and z. */
export function cutsInto(cut: Cuts[number], x0: number, z0: number, x1: number, z1: number) {
  const [left, top, right, bottom] = cutBounds(cut);
  return right > x0 && left < x1 && bottom > z0 && top < z1;
}

/** Whether a crater is as it was: a second blast in its place deepens it. */
export const sameCut = (a: Cuts[number], b: Cuts[number]) =>
  a.x === b.x &&
  a.z === b.z &&
  a.depth === b.depth &&
  a.radius === b.radius &&
  a.tx === b.tx &&
  a.tz === b.tz &&
  a.lip === b.lip;

/** How wide the squares are that the ground is told apart by, metres, and how many lie side by side before their
 *  numbers come round again: `Pits` in the room does the same. */
const SQUARE = 16,
  ROUND = 16;
const square = (at: number) => Math.floor(at / SQUARE) & (ROUND - 1);
/** As few cuts as this are asked one by one. */
const FEW = 6;
const none: Cuts = [];
const squares = new WeakMap<Cuts, { of: number; near: Cut[][] }>();

/** The cuts that may reach a point. A long battle digs a hundred, and a frame asks for thousands of points. */
function reaching(cuts: Cuts, x: number, z: number) {
  if (cuts.length <= FEW) return cuts;
  let kept = squares.get(cuts);
  if (kept?.of !== cuts.length) {
    const near: Cut[][] = [];
    for (const cut of cuts) {
      const [left, top, right, bottom] = cutBounds(cut);
      // A hand wider than it is, so that no rounding of a point at its edge puts it in a square without the cut.
      const across = (from: number, to: number) => {
        const first = Math.floor((from - 0.1) / SQUARE);
        const many = Math.min(ROUND, Math.floor((to + 0.1) / SQUARE) - first + 1);
        return Array.from({ length: many }, (_, i) => (first + i) & (ROUND - 1));
      };
      const columns = across(left, right);
      for (const row of across(top, bottom))
        for (const column of columns) (near[row * ROUND + column] ??= []).push(cut);
    }
    squares.set(cuts, (kept = { of: cuts.length, near }));
  }
  return kept.near[square(z) * ROUND + square(x)] ?? none;
}

/** Depth below grade, matching Damage in the room: below zero on the lip a strike throws up. Soil cannot erode below
 *  the basal layer. */
export function depthOf(cuts: readonly Cuts[number][], x: number, z: number) {
  let depth = 0,
    raised = 0;
  for (const c of reaching(cuts, x, z)) {
    if (c.lip) {
      const out = offOf(c, x, z) / c.radius;
      if (out >= 1.3) continue;
      const rim = (out - 0.86) / 0.44,
        lip = rim >= 0 && rim < 1 ? rim * (1 - rim) * 4 : 0;
      depth = Math.max(depth, c.depth * Math.max(0, 1 - out * out));
      raised = Math.max(raised, c.lip * lip * lip);
      continue;
    }
    const dx = x - c.x,
      dz = z - c.z;
    const q = Math.max(0, 1 - (dx * dx + dz * dz) / (c.radius * c.radius));
    depth = Math.max(depth, c.depth * q * q);
  }
  // A lip gives way where another crater cuts into it.
  return raised > 0 ? depth - raised * Math.max(0, 1 - depth / 0.3) : depth;
}

const amber = '#c79246',
  black = '#151e22',
  trim = '#818076';
export const skins = ['#4f5e5e', '#465254', '#524944', '#635d50'] as const;

export function bearing(
  g: G,
  p: Pick<Panel, 'x' | 'z' | 'side' | 'high' | 'hp' | 'scar'>,
  id: number,
  paint: Colour,
  floorY = 0,
  yaw = 0,
) {
  const cs = Math.cos(yaw),
    sn = Math.sin(yaw);
  const { x, z, side, high: h } = p;
  // Use local plate coordinates for the rim, diagonal safety tape, armour ribs and rivets.
  const point = (a: number, b: number, c: number): Point => {
    const u = side ? c : a,
      v = side ? a : c;
    return [x + u * cs + v * sn, floorY + b, z - u * sn + v * cs];
  };
  const box = (a: number, b: number, c: number, w: number, y: number, d: number, col: Colour) =>
    g.box(...point(a, b, c), side ? d : w, y, side ? w : d, col, yaw);
  // End the core inside both trims. Only the cap reaches the collision height.
  box(0, h * 0.5, 0, 0.922, h - 0.12, 0.47, black);
  box(0, 0.105, 0, 0.95, 0.21, 0.67, '#2c3335');
  box(0, h - 0.065, 0, 0.948, 0.13, 0.59, trim);
  for (const f of [-1, 1]) {
    box(0, h * 0.5, f * 0.25, 0.84, h - 0.31, 0.058, paint);
    box(0.33, h * 0.5, f * 0.28, 0.085, h - 0.17, 0.082, '#313d3e');
    box(-0.33, h * 0.5, f * 0.28, 0.085, h - 0.17, 0.082, '#303a3c');
    const y = h - 0.32;
    box(0, y, f * 0.287, 0.56, 0.162, 0.026, black);
    for (let i = -0.26; i < 0.155; i += 0.172) {
      const at = (u: number, v: number) => point(i + u, y + v, f * 0.304);
      g.quad(at(0, -0.08), at(0.078, -0.08), at(0.155, 0.08), at(0.077, 0.08), amber);
    }
    for (const a of [-0.33, 0.33]) for (const b of [0.26, h - 0.24]) box(a, b, f * 0.324, 0.05, 0.046, 0.018, trim);
    for (let i = 0; i < 3; i++) box(-0.11, 0.39 + i * 0.045, f * 0.284, 0.29, 0.022, 0.014, black);
    if (h > 1.5) box(0, h - 0.59, f * 0.284, 0.28, 0.066, 0.024, id % 2 ? '#eb9648' : '#afdaee');
    for (let i = 0; i < 4 - p.hp; i++) {
      const a = (hashFloat(id * 73 + i) - 0.5) * 0.49;
      const b = Math.min(h - 0.09, Math.max(0.12, p.scar + (hashFloat(id * 3 + i) - 0.5) * 0.18));
      for (let j = 0; j < 6; j++) {
        const theta = j * 1.047;
        const r = 0.055 + 0.09 * hashFloat(id * 31 + i * 23 + j);
        g.tri(
          point(a, b, f * 0.331),
          point(a + r * Math.cos(theta), b + r * Math.sin(theta), f * 0.33),
          point(a + 0.04 * Math.cos(theta + 1.04), b + 0.04 * Math.sin(theta + 1.04), f * 0.33),
          j === 1 ? '#89654e' : '#161c20',
        );
      }
    }
  }
}

// Panther range fragment dynamics. Two inelastic contacts, angular slowdown and persistent resting
// positions. Solve the parabolas at render time so a missed frame or a replay cannot change the fall.
export function debrisAt(y: number, speed: number, age: number) {
  const first = (speed + Math.sqrt(speed * speed + 28 * y)) / 14;
  const bounce = (14 * first - speed) * 0.26;
  if (age < first) return { height: Math.max(0, y + age * (speed - 7 * age)), travel: age };
  const t = bounce < 0.72 ? 0 : Math.min(age - first, bounce / 7);
  return { height: Math.max(0, t * (bounce - 7 * t)), travel: first + t * 0.4 };
}

export function scatter(
  g: G,
  p: Pick<Panel, 'x' | 'z' | 'high' | 'dx' | 'dz' | 'scar'>,
  id: number,
  paint: Colour,
  age: number,
  ground: (x: number, z: number) => number,
  count = 12,
) {
  const top = p.high;
  for (let j = 0; j < count; j++) {
    const seed = id * 173 + j * 11;
    const a = hashFloat(seed) * Math.PI * 2;
    const slab = j < 4;
    const { height, travel } = debrisAt(
      top * (0.2 + 0.8 * hashFloat(seed + 1)),
      0.95 + hashFloat(seed + 2) * (slab ? 2 : 4),
      age,
    );
    const speed = (slab ? 0.7 : 2.7) * (0.5 + hashFloat(seed + 3));
    const x = p.x + travel * (p.dx * 1.7 + Math.cos(a) * speed);
    const z = p.z + travel * (p.dz * 1.7 + Math.sin(a) * speed);
    const size = slab ? 0.15 + 0.1 * hashFloat(seed + 5) : 0.035 + 0.088 * hashFloat(seed + 5);
    const yaw = a + travel * 4.5;
    const y = height + size * 0.28 + ground(x, z);
    const col = j === 1 ? amber : j % 3 === 0 ? black : paint;
    // Every splinter has unequal edges and an off-centre ridge, preserving the sheared profile.
    const cx = Math.cos(yaw) * size,
      cz = Math.sin(yaw) * size;
    const rise = Math.min(1, height * 4) * Math.sin(travel * 8 + a) * size;
    const left: Point = [x - cx, y - rise, z - cz],
      right: Point = [x + cx * 1.27, y + rise, z + cz * 1.27];
    const front: Point = [x + cz * 0.72, y, z - cx * 0.72],
      back: Point = [x - cz * 0.87, y, z + cx * 0.87];
    const tip: Point = [x + 0.18 * cx, y + size * 0.61, z + 0.18 * cz];
    g.tri(left, front, tip, col);
    g.tri(front, right, tip, paint);
    g.tri(right, back, tip, col);
    g.tri(back, left, tip, '#383b39');
    if (slab) {
      g.quad(left, front, right, back, black);
      if (j === 1) g.rod(left, right, 0.017, '#c7823d', 4);
    }
  }
  if (age < 0.29) g.glow(p.x, p.scar, p.z, 0.56, '#ffad5c', 0.78 * (1 - age / 0.29));
}
