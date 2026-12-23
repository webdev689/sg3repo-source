// A panel’s paint, direction and damage are carried into the debris. The room owns impact and
// collateral damage. Only light chips tumble locally and they never affect collision.
import type { Colour, Point } from '../render/g.ts';
import type { Run } from '../run.ts';
import { g, prefs, run } from './frame.ts';
import { clamp, hypot } from './shared.ts';
// Match the mission's particle seed without depending on its art loaders.
function hashFloat(j: number) {
  const v = Math.sin(j * 761.49 + 71092.7) * 11221.544;
  return v - Math.floor(v);
}

type Panel = Run['cover'][number];
type Cuts = Run['craters'];

/** Depth below grade, matching Damage in the room. Soil cannot erode below the basal layer. */
export function depthOf(cuts: readonly Cuts[number][], x: number, z: number) {
  let depth = 0;
  for (const c of cuts) {
    const dx = x - c.x,
      dz = z - c.z;
    const q = Math.max(0, 1 - (dx * dx + dz * dz) / (c.radius * c.radius));
    depth = Math.max(depth, c.depth * q * q);
  }
  return depth;
}

export function craterDepth(x: number, z: number) {
  return depthOf(run.craters, x, z);
}

/** How far the battlefield's ground is drawn over its own level at `x`, `z`: up on the transmat's pad, or down in a
 *  crater. The pad runs out past its lip, so that a mark laid across it never dips under its steps. */
export const groundAt = (x: number, z: number) => 0.12 * clamp(2 * (2.75 - hypot(x, z + 101))) || -craterDepth(x, z);

/** How high a soldier's picture lies: over any blood, and over all the ground it covers. A crater only digs down, so
 *  the highest is the soil it left alone, and near the pad the pad. */
export const lying = (x: number, z: number) => (hypot(x, z + 101) < 4 ? 0.12 : 0) + 0.046;

const amber = '#c79246',
  black = '#151e22',
  trim = '#818076';
const skins = ['#4f5e5e', '#465254', '#524944', '#635d50'] as const;

function bearing(p: Panel, id: number, paint: Colour) {
  const { x, z, side, high: h } = p;
  // Use local plate coordinates for the rim, diagonal safety tape, armour ribs and rivets.
  const point = (a: number, b: number, c: number): Point => (side ? [x + c, b, z + a] : [x + a, b, z + c]);
  const box = (a: number, b: number, c: number, w: number, y: number, d: number, col: Colour) =>
    g.box(...point(a, b, c), side ? d : w, y, side ? w : d, col);
  box(0, h * 0.5, 0, 0.922, h, 0.47, black);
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

function scatter(p: Panel, id: number, paint: Colour, t: number) {
  const age = prefs.steady ? 8 : Math.max(0, t - p.at);
  const close = Math.abs(g.cam.x - p.x) + Math.abs(g.cam.z - p.z) < 22;
  const count = close ? 12 : 5;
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
    const cut = craterDepth(x, z);
    const y = height + size * 0.28 - cut;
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

export function drawDestruction(exterior: boolean, t: number) {
  for (const [i, p] of run.cover.entries()) {
    if (p.z < -85 !== exterior || Math.abs(p.z - g.cam.z) > 54) continue;
    const paint = skins[i % 4]!;
    if (p.hp > 0) bearing(p, i, paint);
    else scatter(p, i, paint, t);
  }
}
