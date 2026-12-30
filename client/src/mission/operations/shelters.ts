// Undercut shelves are separate from the heightfield. The grid remains the
// walking surface beneath each roof. The same rocks feed the mission contacts.
import { hash } from './facades.ts';
import { histories } from './geology.ts';
import { gridOf, random, step } from './land.ts';
import type { Operation } from './layout.ts';
import type { G, Point } from '../render/g.ts';
import { hewn } from './rocks.ts';
import { rockContacts } from './rockContacts.ts';
import { stony } from './siteKit.ts';
import type { Raise } from './ecology.ts';
import type { Stand } from './structures.ts';

type Shape = 'alcove' | 'arch' | 'ledge';
type Shelter = {
  x: number;
  z: number;
  y: number;
  c: number;
  s: number;
  width: number;
  depth: number;
  rise: number;
  seed: number;
  shape: Shape;
};
const cache = new WeakMap<Float32Array, Map<number, Shelter | null>>();

/** Search at the break from gentler land to a scarp. Stop well clear of
 * graded surfaces, roots of trails, and roads even across a tile boundary. */
export function shelter(op: Operation, wear: Uint8Array, west: number, north: number, span: number, id: number) {
  if (!op.detail?.deposit || span !== 128) return null;
  const placed = cache.get(op.heights) ?? new Map<number, Shelter | null>();
  if (placed.has(id)) return placed.get(id)!;
  cache.set(op.heights, placed);
  placed.set(id, null);
  const { rock, erosion } = histories[op.province.id]!;
  const seed = Math.imul(id + 801, 0x39a28f1) ^ op.seed;
  const r = random(seed);
  if (r() > (rock === 'chalk' || rock === 'sandstone' ? 0.033 : 0.024) * erosion) return null;
  const { count, extent } = gridOf(op);
  const foot = op.height;
  for (let n = 0; n < 20; n++) {
    const x = west + 23 + r() * (span - 46),
      z = north + 23 + r() * (span - 46);
    const y = foot(x, z);
    if (y < 4 || op.roadDistance(x, z) < 34 || op.sites.some((p) => Math.abs(p.x - x) < 48 && Math.abs(p.z - z) < 48))
      continue;
    const dx = foot(x + 7, z) - foot(x - 7, z),
      dz = foot(x, z + 7) - foot(x, z - 7);
    const fall = Math.hypot(dx, dz);
    if (fall < 2.4 || fall > 14) continue;
    const s = dx / fall,
      c = dz / fall;
    const pads = Math.round((x + extent) / step) + count * Math.round((z + extent) / step);
    let clear = true;
    for (let v = -4; v <= 4 && clear; v++)
      for (let u = -4; u <= 4; u++)
        if (wear[pads + u + v * count]) {
          clear = false;
          break;
        }
    if (!clear) continue;
    const depth = 3.5 + r() * 2.4;
    const front = foot(x - s * depth, z - c * depth);
    const back = foot(x + s * depth, z + c * depth);
    if (front < 1 || Math.abs(y - front) > depth * 0.38 || back < y + 0.1) continue;
    const width = 2.5 + r() * 2;
    const rise = 3.6 + 1.7 * r();
    // A break in a low joint can be walked through. At a harder,
    // steeper break only one cheek survives on the sheltered side.
    const shape: Shape = back - y < 1.25 && r() < 0.49 ? 'arch' : back - y > 1.28 && r() < 0.57 ? 'ledge' : 'alcove';
    if (shape === 'arch' && Math.abs(y - foot(x + 1.25 * s * depth, z + 1.25 * c * depth)) > 0.5 * depth) continue;
    const found: Shelter = { x, z, y, c, s, width, depth, rise, seed, shape };
    placed.set(id, found);
    return found;
  }
  return null;
}

export function sheltered(feature: Shelter | null, x: number, z: number, pad = 0) {
  if (!feature) return false;
  const { c, s, width, depth } = feature;
  const u = (x - feature.x) * c - (z - feature.z) * s;
  const v = (x - feature.x) * s + (z - feature.z) * c;
  return Math.abs(u) < width + 5 + pad && Math.abs(v) < depth + 3 + pad;
}

const tint = (colour: number, shade: number) => {
  const channel = (shift: number) => Math.min(255, Math.round(((colour >> shift) & 255) * shade)) << shift;
  return channel(0) | channel(8) | channel(16);
};

export function shelterStone(
  op: Pick<Operation, 'height' | 'province'>,
  p: Shelter,
  g: G | undefined,
  far: boolean,
  contact?: (rock: Stand) => void,
  sky?: Raise,
) {
  const { x, z, y, c, s, width, depth, rise, shape, seed } = p;
  const point = (u: number, v: number, level: number): [number, number, number] => [
    x + u * c + v * s,
    level,
    z + v * c - u * s,
  ];
  const [, , , base, cap] = op.province.land;
  const yaw = Math.atan2(s, c);
  const underside = y + rise;
  const crown = underside + 2.2 + 2.8 * hash(seed, 19);
  let part = 0;
  const mass = (u: number, v: number, w: number, d: number, top: number, roof = false) => {
    const id = seed + ++part * 33;
    const [a, , b] = point(u, v, 0);
    const bottom = roof ? underside : op.height(a, b) - 1.7;
    if (bottom >= top) return;
    const high = top - bottom;
    sky?.(a, b, Math.hypot(w, d) * 1.3, top + 0.45);
    if (!g && !contact) return;
    // Split broad corners along the joints. The irregular crown and lips share
    // the same profile in both LODs and the underside closes the roof.
    const ring = (level: number, scale: number, lip: number): Point[] => {
      const vertices: Point[] = [];
      for (let i = 0; i < 10; i++) {
        const az = i * Math.PI * 0.2 + 0.18;
        const su = Math.cos(az),
          sv = Math.sin(az);
        const radius = ((0.93 + 0.15 * hash(id, i, 68)) * scale) / Math.max(Math.abs(su), Math.abs(sv));
        const q = point(u + w * su * radius, v + d * sv * radius + lip, level);
        if (level === bottom && !roof) q[1] = Math.min(level, op.height(q[0], q[2]) - 1);
        else if (level > bottom) q[1] += 0.52 * (hash(id, i, 78) - 0.5);
        vertices.push(q);
      }
      return vertices;
    };
    const layers = roof
      ? [ring(bottom, 1, 0), ring(bottom + high * 0.26, 1.08, -0.35), ring(top, 0.79, 0.45)]
      : [
          ring(bottom, 1.14, 0),
          ring(bottom + high * 0.48, 0.91, 0),
          ring(bottom + high * 0.83, 0.98, -0.13),
          ring(top, 1.08, -0.27),
        ];
    if (contact)
      rockContacts(
        layers,
        id,
        op.height,
        roof ? underside : op.height(a, b),
        top,
        yaw,
        roof ? 'roof' : 'pillar',
        contact,
      );
    if (!g) return;
    const shade = (layer: number, facet: number, l: number) =>
      tint(layer === layers.length - 1 && roof ? cap : base, l * (0.65 + hash(id, facet) * 0.25 + 0.07 * layer));
    const shell = hewn(g, layers, shade, cap, id, far);
    if (roof) {
      const middle = point(u, v, bottom + 0.02);
      for (let i = 0; i < shell.length; i++)
        g.tri(shell[(i + 1) % shell.length]!, shell[i]!, middle, stony(tint(base, 0.48 + 0.16 * hash(id, i))));
    }
  };
  // A water-cut arch is open at both ends, a cave retains the back wall,
  // and a ledge grows out of the uphill side without two equal pillars.
  for (const side of [-1, 1]) {
    if (shape === 'ledge' && side === 1) continue;
    const w = 1.33 + 1.26 * hash(seed, side);
    mass(side * (width + w), 0.55, w, depth + 0.43, underside + 1.04);
    mass(side * (width + w * 1.4), -depth * 0.82, w * 0.84, 1.8, underside + 0.49);
  }
  if (shape !== 'arch') mass(0, depth + 0.72, width + 2.5, 1.98, crown + 0.36);
  mass(0, 0, width + 3.2, depth + 1, crown, true);
}
