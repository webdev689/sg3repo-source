// A field recovery is a physical object. The room fixes the flight, landing point and
// lifetime. Its light uses the same depth buffer as the object and never takes the
// world's only point light away from a muzzle flash, explosion or orbital strike.
import { lootColor, type FieldDrop } from '../loot.ts';
import { supplyTier } from '../../platform/supplyGrades.ts';
import { moulded, shining, woven } from '../operations/siteKit.ts';
import { drawStore } from './stores.ts';
import type { G, Point } from '../render/g.ts';

// The room lets a pilot collect at 0.55 s. Both impacts fit in that window.
/** How long a drop is in the air, seconds. */
export const flight = 0.39;
const clamp = (v: number) => Math.max(0, Math.min(1, v));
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
  let lift = 0.005;
  if (!steady) {
    const bounce = land < 0.1 ? clamp(land / 0.1) : clamp((land - 0.1) / 0.06);
    lift = 0.005 + (1 - f) * (0.34 + 1.96 * f) + bounce * (1 - bounce) * (land < 0.1 ? 0.22 : 0.063);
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
  chalk = '#ede6ce',
  olive = '#4a5128';
const sides = [-1, 1] as const;
// Model coordinates in centimetres. +Z is the stamped face. Both sides of a
// recovery carry the same markings. At a distance keep its outline and band.
function hardware(g: G, pose: Pose, kind: 'medkit' | 'ammo', tier: number, color: string, detail: boolean) {
  const { x, y, z, yaw } = pose;
  const c = Math.cos(yaw) * 0.01,
    s = Math.sin(yaw) * 0.01;
  const at = (u: number, v: number, d: number): Point => [x + c * u + s * d, y + 0.01 * v, z - s * u + c * d];
  const box = (u: number, v: number, d: number, w: number, h: number, depth: number, tint: string | number) =>
    g.box(...at(u, v, d), w * 0.01, h * 0.01, depth * 0.01, tint, yaw);
  const mark = (u: number, v: number, d: number, w: number, h: number, tint: string) =>
    g.quad(at(u, v, d), at(u + w, v, d), at(u + w, v + h, d), at(u, v + h, d), tint);
  const patch = shining(parseInt(color.slice(1), 16));
  switch (kind) {
    case 'medkit': {
      // Sealed field dressing with the grade repeated on the crimp and tabs.
      box(0, 14, 0, 35.5, 25, 7, '#263e3c');
      box(0, 14, 0, 31, 22, 7.8, '#426059');
      box(0, 26.4, 0, 36, 3.2, 6.1, patch);
      box(0, 1.3, 0, 36, 2.6, 6.1, iron);
      for (const side of sides) {
        const d = side * 4.12;
        mark(-8, 11.35, d, 16, 5.3, chalk);
        mark(-2.65, 6, d, 5.3, 16, chalk);
        if (!detail) continue;
        box(side * 16.4, 14, 0, 2.8, 21, 8.2, '#5b7970');
        box(side * 16.45, 14, 0, 2.9, 5, 8.5, color);
        mark(-10, 4, side * 4, 20, 20, '#1a3334');
        for (let k = 0; k <= supplyTier(tier); k++) mark(side * 11.7 - 1.2, 5 + k * 3.3, d, 2.4, 1.9, color);
        for (let k = 0; k < 5; k++) mark(side * -12.6 - 0.85, 17 + k * 1.35, d, 1.7, 0.65, trim);
        mark(-14, 1, side * 3.16, 28, 0.8, trim);
      }
      break;
    }
    case 'ammo': {
      // A rigid ammunition can with two clasps and a folding carry handle.
      box(0, 8, 0, 33, 13, 17, moulded(olive));
      box(0, 1.4, 0, 36, 2.8, 19, iron);
      box(0, 15, 0, 36, 3, 19, trim);
      box(0, 16.9, -5.1, 23, 0.9, 3, patch);
      if (detail) {
        for (const side of sides) box(side * 7, 18, 1.2, 1.6, 4, 2.6, iron);
        box(0, 20, 1.2, 15.5, 2, 2.6, moulded(iron));
      }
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

// A distant bag keeps the same fabric, silhouette and reflective patch at a few pixels across.
function distant(g: G, pose: Pose, drop: FieldDrop, color: string) {
  const { x, y, z, yaw } = pose;
  const patch = shining(parseInt(color.slice(1), 16));
  switch (drop.kind) {
    case 'medkit':
      g.box(x, y + 0.135, z, 0.36, 0.27, 0.08, '#426059', yaw);
      g.box(x, y + 0.264, z, 0.36, 0.032, 0.085, patch, yaw);
      break;
    case 'ammo':
      g.box(x, y + 0.07, z, 0.35, 0.14, 0.18, olive, yaw);
      g.box(x, y + 0.15, z, 0.36, 0.03, 0.19, patch, yaw);
      break;
    case 'credits':
    case 'shards':
    case 'weapon':
    case 'alloy':
      g.box(x, y + 0.09, z, 0.42, 0.18, 0.28, woven(0x656549), yaw);
      g.box(x, y + 0.183, z, 0.16, 0.012, 0.08, patch, yaw);
  }
}
type Surface = (x: number, z: number) => number;

// Grounded contact shadow. On an incline the
// outside of the shadow samples the same slope as the deck, including seams.
function footprint(g: G, drop: FieldDrop, pose: Pose, floor?: Surface) {
  const { x, z, yaw } = pose;
  // Only project onto the soil when the item actually landed there. A contact shadow
  // beneath an upstairs pickup belongs on its deck, even with another player directly below.
  const soil = floor && Math.abs(floor(x, z) - drop.y) < 0.08 ? floor : undefined;
  const c = Math.cos(yaw),
    s = Math.sin(yaw);
  const cut = (a: number, b: number): Point => {
    const u = x + c * a + s * b,
      w = z - s * a + c * b;
    return [u, (soil?.(u, w) ?? drop.y) + 0.008, w];
  };
  const r = drop.kind === 'credits' ? 0.216 : 0.18;
  const d = drop.kind === 'medkit' ? 0.046 : drop.kind === 'ammo' ? 0.1 : 0.142;
  g.quad(cut(-r, -d), cut(r, -d), cut(r, d), cut(-r, d), '#101318');
}

/** A single package per successful room roll. No projected icon, beam or second roll. */
export function drawFieldLoot(g: G, drops: readonly FieldDrop[], t: number, steady = false, floor?: Surface) {
  if (!drops.length) return;
  const { x, y, z } = g.cam;
  const centre = g.project(x, y, z);
  for (const drop of drops) {
    if (t < drop.born) continue;
    const pose = lootPose(drop, t, steady);
    const screen = g.project(pose.x, pose.y + 0.13, pose.z);
    if (screen.depth < -0.5 || screen.k < 5) continue;
    if (screen.depth > 0.5) {
      const pad = screen.k * 0.8;
      if (Math.abs(screen.x - centre.x) > centre.x + pad || Math.abs(screen.y - centre.y) > centre.y + pad) continue;
    }
    const color = lootColor(drop);
    if (steady || pose.land >= 0) footprint(g, drop, pose, floor);
    if (screen.k < 22) distant(g, pose, drop, color);
    else if (drop.kind === 'ammo' || drop.kind === 'medkit')
      hardware(g, pose, drop.kind, drop.tier, color, screen.k > 49);
    else {
      drawStore(g, { x: pose.x, z: pose.z, yaw: pose.yaw, container: 'satchel', taken: null }, pose.y, true, 0, false, {
        ink: color,
        scale: 0.65,
        pixels: screen.k,
      });
      continue;
    }
    const top = drop.kind === 'medkit' ? 0.26 : 0.17;
    const flash = steady ? 0 : 0.25 * Math.max(0, 1 - Math.abs(pose.land) * 5);
    g.glow(pose.x, pose.y + top, pose.z, 0.37, color, 0.42 + flash);
  }
}
