// A field recovery is a physical object. The room fixes the flight, landing point and
// lifetime. Its light uses the same depth buffer as the object and never takes the
// world's only point light away from a muzzle flash, explosion or orbital strike.
import { lootColor, type FieldDrop } from '../loot.ts';
import { supplyTier } from '../../platform/supplyGrades.ts';
import type { G, Point } from '../render/g.ts';

// The room lets a pilot collect at 0.55 s. Both impacts fit in that window.
/** How long a drop is in the air, seconds. */
export const flight = 0.39;
const pi = Math.PI;
const clamp = (v: number) => Math.max(0, Math.min(1, v));
function ease(v: number) {
  const f = clamp(v);
  return f * f * (3 - 2 * f);
}

/** Solve from mission time, including both short bounces. A correction, pause or missed
 * frame leaves no particle clocks behind. The face points downrange of the scatter and
 * stays there when the player circles. */
export function lootPose(drop: FieldDrop, t: number, steady = false) {
  const { born, id, fromX, fromZ } = drop;
  const dx = drop.x - fromX,
    dz = drop.z - fromZ;
  const age = Math.max(0, t - born);
  const land = age - flight;
  const f = steady ? 1 : clamp(age / flight);
  const spin = Math.sin(id * 13.57);
  let lift = 0.07;
  if (!steady) {
    const bounce = land < 0.1 ? clamp(land / 0.1) : clamp((land - 0.1) / 0.06);
    lift =
      0.025 +
      (1 - f) * (0.34 + 1.96 * f) +
      bounce * (1 - bounce) * (land < 0.1 ? 0.22 : 0.063) +
      ease((land - 0.16) / 0.32) * (0.062 + 0.018 * Math.sin(land * 2.35 + id));
  }
  return {
    x: fromX + dx * f,
    y: drop.y + lift,
    z: fromZ + dz * f,
    yaw: Math.atan2(dx, dz) + spin * (0.23 + 1.4 * (1 - f)),
    land,
  };
}

type Pose = ReturnType<typeof lootPose>;
const trim = '#829099',
  iron = '#394958',
  black = '#151e27',
  chalk = '#ede6ce',
  olive = '#4a5128';
const sides = [-1, 1] as const;
const octagon = Array.from({ length: 9 }, (_, i) => {
  const a = ((i + 0.5) * pi) / 4;
  return [Math.cos(a), Math.sin(a)] as const;
});

/** Where each splinter of Shards stands, its half width, how high it reaches and how far it leans. */
const splinters = [
  [0, 0, 5.4, 34, 3],
  [-8, 2, 4, 23, -5],
  [8, -2, 3.6, 19, 6],
] as const;
const quarter = [
  [1, 0],
  [0, 1],
  [-1, 0],
  [0, -1],
] as const;

// Model coordinates in centimetres. +Z is the stamped face. Both sides of a
// recovery carry the same markings. At a distance keep its outline and band.
function hardware(g: G, pose: Pose, drop: FieldDrop, color: string, detail: boolean) {
  const { x, y, z, yaw } = pose;
  const c = Math.cos(yaw) * 0.01,
    s = Math.sin(yaw) * 0.01;
  const at = (u: number, v: number, d: number): Point => [x + c * u + s * d, y + 0.01 * v, z - s * u + c * d];
  const box = (u: number, v: number, d: number, w: number, h: number, depth: number, tint: string) =>
    g.box(...at(u, v, d), w * 0.01, h * 0.01, depth * 0.01, tint, yaw);
  const mark = (u: number, v: number, d: number, w: number, h: number, tint: string) =>
    g.quad(at(u, v, d), at(u + w, v, d), at(u + w, v + h, d), at(u, v + h, d), tint);
  switch (drop.kind) {
    case 'credits': {
      // Milled brass chits, dark inset and a split-tick C die on each face.
      const rim = (i: number, r: number, front: number) => {
        const [u, v] = octagon[i]!;
        return at(u * r, 14.8 + v * r, front);
      };
      for (let i = 0; i < 8; i++) {
        const j = i + 1;
        g.quad(rim(i, 15.7, -4), rim(i, 15.7, 4), rim(j, 15.7, 4), rim(j, 15.7, -4), '#aa6a32');
        for (const side of sides) {
          const back = side * 4,
            front = side * 5;
          g.quad(rim(i, 15.7, back), rim(i, 12, front), rim(j, 12, front), rim(j, 15.7, back), color);
          g.tri(at(0, 14.8, front), rim(i, 12, front), rim(j, 12, front), '#4a331e');
        }
      }
      for (const side of sides) {
        const front = side * 5.2;
        mark(-6.3 * side, 8.8, front, 3.1 * side, 12, color);
        for (const edge of sides) {
          mark(-4 * side, 14.8 + edge * 5.4 - 1.45, front, 10.1 * side, 2.9, color);
          if (detail) mark(-1.1, 14.8 + edge * 8 - 1.45, front, 2.25, 2.9, chalk);
        }
      }
      break;
    }
    case 'alloy': {
      // Three cast bars. Sloping shoulders pick up light even at low view angles.
      for (const [v, d] of [
        [0, -6.4],
        [0, 6.4],
        [8, 0],
      ] as const) {
        const corner = (a: number, b: number, top: boolean) =>
          at((top ? 17 : 20) * a, v + (top ? 8 : 0), d + (top ? 4.3 : 6.1) * b);
        const a = corner(-1, -1, false),
          b = corner(1, -1, false),
          c0 = corner(1, 1, false),
          d0 = corner(-1, 1, false);
        const e = corner(-1, -1, true),
          f = corner(1, -1, true),
          h = corner(1, 1, true),
          j = corner(-1, 1, true);
        g.quad(e, f, h, j, color);
        g.quad(a, b, f, e, trim);
        g.quad(c0, d0, j, h, trim);
        g.quad(a, d0, j, e, iron);
        g.quad(b, c0, h, f, iron);
        g.quad(a, b, c0, d0, black);
      }
      if (detail) {
        for (const a of sides) {
          box(a * 10.7, 4, 0, 3.3, 8.5, 25.4, iron);
          box(a * 10.7, 12, 0, 3.3, 8.6, 10.6, iron);
          box(a * 10.7, 4, 0, 2, 2.6, 25.8, color);
        }
        for (let j = 0; j < 3; j++) box(3 - j * 3, 16.08, 0, 1.4, 0.2, 5.1, iron);
      }
      break;
    }
    case 'shards': {
      // Crystal splinters stood in a cracked stub of rock, each cut to four faces and a point.
      box(0, 2.4, 0, 24, 4.8, 17, iron);
      for (const [u, d, wide, high, lean] of splinters) {
        const top = at(u + lean, high, d * 0.6),
          mid = (a: number, b: number) => at(u + lean * 0.6 + wide * a, high * 0.72, d * 0.8 + wide * b),
          low = (a: number, b: number) => at(u + wide * a * 0.7, 3, d + wide * b * 0.7);
        for (let i = 0; i < 4; i++) {
          const [a, b] = quarter[i]!,
            [e, f] = quarter[(i + 1) % 4]!,
            tint = i % 2 ? color : '#4fae9f';
          g.quad(low(a, b), low(e, f), mid(e, f), mid(a, b), tint);
          g.tri(mid(a, b), mid(e, f), top, i % 2 ? '#dffff7' : color);
        }
      }
      break;
    }
    case 'weapon': {
      // A long hard case, ribbed and latched, with a rifle's outline on each of its broad faces.
      box(0, 13, 0, 82, 24, 13, '#2b3640');
      box(0, 13, 0, 84, 3, 14, iron);
      for (const end of sides) {
        box(end * 37, 13, 0, 5, 27, 15, trim);
        box(end * 9, 26.5, 0, 2.4, 4, 3.4, iron);
      }
      box(0, 28.6, 0, 20.4, 2.2, 3.4, iron);
      for (const side of sides) {
        const d = side * 7.3;
        mark(-25, 14.6, d, 48, 3.4, color);
        mark(-25, 9.4, d, 9, 5.4, color);
        mark(-6, 7.4, d, 5, 7.4, color);
        if (!detail) continue;
        for (const u of [-30, 27]) box(u, 13, side * 7.4, 4.4, 6.4, 1.6, trim);
        mark(3, 18, d, 11, 2.2, color);
        mark(-32, 3.4, side * 6.7, 64, 1, trim);
      }
      break;
    }
    case 'medkit': {
      // Sealed packet. A pale cross is legible on either face. Grade is
      // repeated in the crimp and tabs so the beam can stay thin.
      box(0, 14, 0, 35.5, 25, 7, '#263e3c');
      box(0, 14, 0, 31, 22, 7.8, '#426059');
      box(0, 26.4, 0, 36, 3.2, 6.1, color);
      box(0, 1.3, 0, 36, 2.6, 6.1, iron);
      for (const side of sides) {
        const d = side * 4.12;
        mark(-8, 11.35, d, 16, 5.3, chalk);
        mark(-2.65, 6, d, 5.3, 16, chalk);
        if (!detail) continue;
        box(side * 16.4, 14, 0, 2.8, 21, 8.2, '#5b7970');
        box(side * 16.45, 14, 0, 2.9, 5, 8.5, color);
        mark(-10, 4, side * 4, 20, 20, '#1a3334');
        for (let k = 0; k <= supplyTier(drop.tier); k++) mark(side * 11.7 - 1.2, 5 + k * 3.3, d, 2.4, 1.9, color);
        for (let k = 0; k < 5; k++) mark(side * -12.6 - 0.85, 17 + k * 1.35, d, 1.7, 0.65, trim);
        mark(-14, 1, side * 3.16, 28, 0.8, trim);
      }
      break;
    }
    case 'ammo': {
      // The Ammo Crate as its icon paints it: an olive case, a gunmetal frame, and three rounds between two latches.
      box(0, 8, 0, 33, 13, 17, olive);
      box(0, 1.4, 0, 36, 2.8, 19, iron);
      box(0, 15, 0, 36, 3, 19, trim);
      for (const side of sides) {
        const d = side * 8.7;
        for (const u of [-4.5, 0, 4.5]) {
          mark(u - 1.4, 3.8, d, 2.8, 6, color);
          g.tri(at(u - 1.4, 9.8, d), at(u + 1.4, 9.8, d), at(u, 12.4, d), color);
        }
        if (!detail) continue;
        for (const latch of sides) {
          box(latch * 11.8, 11.2, side * 8.9, 4.4, 7.4, 1.8, iron);
          box(latch * 11.8, 8.8, side * 9.3, 2.4, 1.8, 1.8, color);
        }
      }
      break;
    }
  }
}

const ridge = { credits: 0.29, alloy: 0.17, shards: 0.34, weapon: 0.32, medkit: 0.28, ammo: 0.17 };
// Below ten pixels across, keep the metal, silhouette and band without
// sampling subpixel buckles or engraving. These shapes still have depth.
function distant(g: G, pose: Pose, drop: FieldDrop, color: string) {
  const { x, y, z, yaw } = pose;
  switch (drop.kind) {
    case 'credits': {
      const dx = Math.sin(yaw) * 0.05,
        dz = Math.cos(yaw) * 0.05;
      g.rod([x - dx, y + 0.147, z - dz], [x + dx, y + 0.147, z + dz], 0.147, color, 6);
      break;
    }
    case 'alloy':
      g.box(x, y + 0.04, z, 0.4, 0.08, 0.25, trim, yaw);
      g.box(x, y + 0.12, z, 0.36, 0.08, 0.12, color, yaw);
      break;
    case 'shards':
      g.rod([x, y, z], [x, y + 0.32, z], 0.07, color, 4);
      g.rod([x, y, z], [x - 0.13, y + 0.2, z], 0.05, color, 4);
      break;
    case 'weapon':
      g.box(x, y + 0.13, z, 0.84, 0.25, 0.14, '#2b3640', yaw);
      g.box(x, y + 0.16, z, 0.5, 0.05, 0.15, color, yaw);
      break;
    case 'medkit':
      g.box(x, y + 0.135, z, 0.36, 0.27, 0.08, '#426059', yaw);
      g.box(x, y + 0.264, z, 0.36, 0.032, 0.085, color, yaw);
      break;
    case 'ammo':
      g.box(x, y + 0.07, z, 0.35, 0.14, 0.18, olive, yaw);
      g.box(x, y + 0.15, z, 0.36, 0.03, 0.19, color, yaw);
      break;
  }
}
const beams = [1.4, 1.8, 2.3] as const;
type Surface = (x: number, z: number) => number;

// Grounded contact shadow and expanding broken tread. On an incline the
// outside of the tread samples the same slope as the deck, including seams.
function footprint(g: G, drop: FieldDrop, pose: Pose, color: string, steady: boolean, floor?: Surface) {
  const { x, z, land } = pose;
  const cut = (a: number, b: number, lift: number): Point => [x + a, (floor?.(x + a, z + b) ?? drop.y) + lift, z + b];
  const r = drop.kind === 'credits' ? 0.156 : 0.22;
  for (const sign of sides) {
    const a = sign * r;
    g.quad(
      cut(-r, 0, 0.012),
      cut(r, 0, 0.012),
      cut(0.65 * r, a * 0.58, 0.012),
      cut(-0.65 * r, a * 0.58, 0.012),
      '#101318',
    );
  }
  if (steady || land < 0 || land >= 0.7) return;
  const f = land / 0.7,
    radius = 0.21 + 0.52 * (1 - (1 - f) ** 3),
    width = 0.039 * (1 - f);
  const arc = (a: number, v: number) => cut(Math.cos(a) * v, Math.sin(a) * v, 0.034);
  for (let i = 0; i < 12; i++) {
    const a = (i * pi) / 6,
      b = a + (1 - f * 0.65) * 0.4;
    g.quad(arc(a, radius), arc(b, radius), arc(b, radius + width), arc(a, radius + width), color);
  }
}

function light(g: G, drop: FieldDrop, pose: Pose, color: string, height: number, scale: number, steady: boolean) {
  const { x, y, z, land } = pose;
  const high = ridge[drop.kind];
  if (land < 0) {
    if (!steady) g.glow(x, y + high * 0.6, z, 0.41, color, 0.57);
    return;
  }
  const pulse = steady ? 1 : 1 + 0.17 * Math.sin(land * 3.7 + drop.id);
  const flare = steady ? 0 : 1 - ease(land / 0.3);
  const grow = steady ? 1 : ease(land / 0.4);
  const bottom = y + high + 0.012;
  const length = height * grow;
  g.glow(x, bottom, z, 0.46 + flare * 0.58, color, 0.58 * pulse + flare * 0.81);
  if (!grow) return;
  // A slender tapered shaft that still covers one native pixel at a distance.
  const width = Math.max(0.012, 0.68 / scale) * pulse * grow;
  const dx = width * Math.cos(g.cam.yaw),
    dz = width * Math.sin(g.cam.yaw);
  const p = (a: number, b: number): Point => [x + a * dx, bottom + b * length, z + a * dz];
  g.tri(p(0, 0), p(-1, 0.2), p(1, 0.2), color);
  g.quad(p(-1, 0.2), p(1, 0.2), p(1, 0.62), p(-1, 0.62), color);
  g.tri(p(-1, 0.62), p(1, 0.62), p(0, 1), color);
  for (let j = 1; j < 7; j += scale < 23 ? 3 : 1)
    g.glow(...p(0, j * 0.125), 0.19 + height * 0.08, color, (1 - j / 8) * 0.32 * pulse * grow);
  if (steady || scale < 23) return;
  // Keep drifting sparks close to their own marker, away from combat tracers.
  for (let j = 0; j < (height > 1 ? 5 : 3); j++) {
    const f = (land * 0.49 + drop.id * 0.27 + j * 0.381) % 1;
    const a = drop.id + j * 3.71 + f * 2.1;
    const r = 0.16 * (1 - f * 0.81);
    const x1 = x + r * Math.sin(a),
      y1 = bottom + length * f * 0.9,
      z1 = z + r * Math.cos(a);
    g.glow(x1, y1, z1, 0.068, color, Math.sin(f * pi) * grow);
  }
}

/** All faces and lights share the mission's two dynamic batches. Detail
 * depends on projected size, so ADS and different aspect ratios agree. */
export function drawFieldLoot(g: G, drops: readonly FieldDrop[], t: number, steady = false, floor?: Surface) {
  if (!drops.length) return;
  const { x, y, z } = g.cam;
  const centre = g.project(x, y, z);
  for (const drop of drops) {
    if (t < drop.born) continue;
    const pose = lootPose(drop, t, steady);
    const height = drop.kind === 'medkit' || drop.kind === 'ammo' ? beams[supplyTier(drop.tier)] : 0.6;
    const half = (height + ridge[drop.kind]) * 0.5;
    const screen = g.project(pose.x, pose.y + half, pose.z);
    const radius = half + 0.88;
    if (screen.depth < -radius || screen.k < 5) continue;
    if (screen.depth > radius) {
      const pad = screen.k * radius * 2;
      if (Math.abs(screen.x - centre.x) > centre.x + pad || Math.abs(screen.y - centre.y) > centre.y + pad) continue;
    }
    const color = lootColor(drop);
    footprint(g, drop, pose, color, steady, floor);
    if (screen.k < 22) distant(g, pose, drop, color);
    else hardware(g, pose, drop, color, screen.k > 49);
    light(g, drop, pose, color, height, screen.k, steady);
  }
}
