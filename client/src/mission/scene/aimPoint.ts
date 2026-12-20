// Converge an offset camera at the depth of the sight line from the pilot's eyes.
// This predicts only a distance. The room still supplies every shot and hit, including
// any displacement to a pod or weak point. Never rotate the pilot to track a target.
import { Hostiles } from '../hostiles/hostiles.ts';
import { runs } from '../passages.ts';
import type { Point } from '../render/g.ts';
import type { Host, Run } from '../run.ts';
import { shotClearance } from './cameraClearance.ts';
import { depthOf } from './destruction.ts';
import { outside } from './frame.ts';
import { bays } from './guidance.ts';
import { abs, cos, ease, enemySize, hypot, max, min, sin, stores } from './shared.ts';

// Silhouettes are at the hostile's depth, including the same ground reference
// and optional aim margin as mission/fire.rs. Never centre on the body itself.
function silhouette(run: Run, foe: Host, side: number, height: number, distance: number, assist: boolean) {
  if (foe.kind === 'bulwark') {
    const tall = enemySize.bulwark;
    return side < tall * Hostiles.aspect.bulwark! * 0.45 && height > 0 && height < tall * 0.94;
  }
  const depth = depthOf(run.craters ?? [], foe.x, foe.z);
  const raised = height - (foe.lift ?? 0);
  if (foe.kind === 'soldier') {
    const floor = hypot(foe.x, foe.z + 101) < 1.83 ? 0.121 : -depth;
    const h = raised - floor - 0.018;
    const margin = assist ? 0.06 + min(17, distance) * 0.009 : 0;
    const width = h > 1.53 ? 0.19 : h > 0.87 ? 0.39 : 0.28;
    return side < width + margin && h >= 0 && h <= enemySize.soldier + margin;
  }
  const h = raised + depth;
  const bug = foe.kind === 'skitter';
  const margin = assist ? 0.085 + min(16, distance) * 0.025 : 0;
  const tall = bug ? 0.86 + (assist ? 0.5 : 0) : 1.88;
  return side < (bug ? 0.49 : 0.41) + margin && h >= -0.08 - margin && h < tall + margin;
}

function soilRange(run: Run, dx: number, dy: number, dz: number) {
  if (dy >= -0.01) return Infinity;
  const { x, y, z } = run.p;
  let near = y / -dy;
  if (near >= 60 || !run.craters?.length) return near;
  const depth = (at: number) => depthOf(run.craters, x + at * dx, z + at * dz);
  if (!depth(near)) return near;
  let far = near;
  while (far < 60 && y + far * dy + depth(far) > 0) {
    near = far;
    far += 0.1;
  }
  for (let i = 0; i < 10; i++) {
    const mid = (near + far) / 2;
    if (y + mid * dy + depth(mid) > 0) near = mid;
    else far = mid;
  }
  return far;
}

function hullHalf(z: number) {
  if (z < -79.74) return 2.13;
  if (z < -52.4) return 7.45;
  return bays.some((bay) => z >= bay.far && z <= bay.near) ? 29 : 2.7;
}

// The clearance sweep already clipped the exact cross-sections. Only the
// longitudinal spans are needed to skip the room's simpler hull test here.
function corridor(z: number) {
  for (const stops of runs) if (z <= stops[0]!.z && z >= stops[stops.length - 1]!.z) return true;
  return false;
}

export function aimPoint(run: Run, assist = false, drill = false): Point {
  const { p } = run;
  const dx = sin(p.yaw),
    dy = Math.tan(p.pitch),
    dz = -cos(p.yaw);
  const point = (at: number): Point => [p.x + at * dx, p.y + at * dy, p.z + at * dz];
  const ahead = (x: number, z: number) => (x - p.x) * dx + (z - p.z) * dz;
  const side = (x: number, z: number) => abs((z - p.z) * dx - (x - p.x) * dz);
  const field = outside(run);
  let range = Infinity;
  for (const foe of run.host ?? []) {
    if (foe.hp <= 0 || foe.t < 0 || (typeof foe.broodId === 'number' && foe.appearance < 0.42)) continue;
    const at = ahead(foe.x, foe.z);
    if (at <= 0 || at >= range) continue;
    const offset = side(foe.x, foe.z);
    if (offset > at * Math.tan(1.32)) continue;
    if (silhouette(run, foe, offset, p.y + dy * at, hypot(offset, at), assist)) range = at;
  }
  for (const pod of run.brood ?? []) {
    if (pod.cancelled !== null || pod.hatched !== null || run.t - pod.born < 0.18) continue;
    const at = ahead(pod.x, pod.z);
    if (at <= 0 || at >= range) continue;
    const h = p.y + dy * at,
      margin = assist ? 0.11 : 0;
    if (side(pod.x, pod.z) < min(0.54 + margin, at * Math.tan(1.32)) && h >= -0.04 && h <= 0.87 + margin) range = at;
  }

  const ground = soilRange(run, dx, dy, dz);
  if (!Number.isFinite(range)) range = min(60, ground);
  else if (field) range = min(range, ground);
  for (const store of stores) {
    if (store.type !== 'cell' || store.out !== field || run.used?.[store.id] !== undefined) continue;
    const offset = side(store.x, store.z);
    if (offset > 0.343) continue;
    const reach = Math.sqrt(0.343 ** 2 - offset ** 2);
    const at = ahead(store.x, store.z);
    const top = (1.39 - p.y) / (dy || 1e-12),
      bottom = (0.09 - p.y) / (dy || 1e-12);
    const entry = max(0.04, at - reach, min(bottom, top));
    if (entry <= min(at + reach, max(bottom, top))) range = min(range, entry);
  }

  const [x, y, z] = point(range);
  range *= shotClearance(run, p, { x, y, z }, drill);
  if (!field) {
    // The room samples the remaining hull limits at this exact spacing.
    for (let at = 0.08; at < range; at += 0.18) {
      const z = p.z + dz * at;
      const barrier = z > (drill ? 4.9 : 434.9) || (z < -80 && run.door < 0.8);
      if (!barrier && !drill && corridor(z)) continue;
      if (barrier || abs(p.x + dx * at) > hullHalf(z) + 0.3 || p.y + dy * at > (z < -52.2 ? 9.05 : 4.6)) {
        range = at;
        break;
      }
    }
  }
  // A kill or rupture can remove the target on the same tick as the flash.
  // Hold its confirmed depth through that exposure, releasing with any turn.
  const hit = run.trace;
  if (hit?.impact && run.action === 'fire') {
    const age = run.t - hit.born;
    const at = ahead(hit.x, hit.z);
    if (age >= 0 && age < 0.14 && at > 0 && at < range) {
      const delta = hypot(side(hit.x, hit.z), hit.y - p.y - dy * at) / at;
      const weight = (1 - ease((age - 0.065) / 0.075)) * (1 - ease(delta / 0.015));
      // Interpolate parallax (inverse distance) so the reticle settles evenly.
      range = 1 / (weight / at + (1 - weight) / range);
    }
  }
  return point(range);
}
