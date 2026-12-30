// The rules have already placed objectives and chosen routes. Only the decoration yields to them.
import { postRadius } from '../../platform/battle.ts';
import { cutsInto, depthOf } from '../scene/fragments.ts';
import type { ConquestPlan } from './conquestPlan.ts';
import type { Cut } from './fieldDamage.ts';
import type { HoldPlan } from './holdGround.ts';
import type { XZ } from './land.ts';
import type { SortiePlan } from './sortiePlan.ts';

/** Point for a plant. A leaning crystal also projects its entire stem to the tip, in world metres. */
type Projection = XZ & { radius: number };
export type Cleared = (x: number, z: number, tip?: Projection) => boolean;
export type Orders = {
  plan?: Pick<SortiePlan, 'jobs' | 'camps' | 'caches' | 'exit' | 'finds' | 'bunker'>;
  conquest?: Pick<ConquestPlan, 'posts' | 'landings' | 'lane' | 'exit' | 'finds'>;
  hold?: Pick<HoldPlan, 'core' | 'gates' | 'landing' | 'exit' | 'finds'>;
};

/** Feet cut the survey grid's corners. Both the marker posts and the clearing follow the same line. */
export function footpath(trail: readonly XZ[]) {
  return trail.map((v, j) => {
    const span = trail.slice(Math.max(0, j - 2), j + 3);
    return span.length < 5
      ? v
      : { x: span.reduce((sum, p) => sum + p.x, 0) / 5, z: span.reduce((sum, p) => sum + p.z, 0) / 5 };
  });
}

/** Keep the exact glade circles and the round ends of each path, without visiting the entire
 *  mission or all the trails per blade. Index only the occupied 16 m squares. */
export function clearances(
  trails: readonly (readonly XZ[])[],
  landings: readonly XZ[],
  { plan, conquest, hold }: Orders = {},
) {
  const bins = new Map<number, Cleared[]>();
  const tile = (x: number) => Math.floor(x / 16);
  const orders: { x0: number; x1: number; z0: number; z1: number; id: string }[] = [];
  let paths = false;
  function reserve(a: XZ, radius: number, b = a) {
    const dx = b.x - a.x,
      dz = b.z - a.z,
      length2 = dx * dx + dz * dz;
    const touches = (u: number, v: number, limit: number) => {
      const t = length2 ? Math.min(1, Math.max(0, (u * dx + v * dz) / length2)) : 0;
      return (u - t * dx) ** 2 + (v - t * dz) ** 2 <= limit;
    };
    const near: Cleared = (x, z, tip) => {
      const u = x - a.x,
        v = z - a.z;
      if (!tip) return touches(u, v, radius * radius);
      // Two thick segments meet if their lines cross, or an end is close to the other segment.
      // This also covers a point objective, a vertical spike and a repeated point in a lane.
      const limit = (radius + tip.radius) ** 2;
      if (touches(u, v, limit) || touches(tip.x - a.x, tip.z - a.z, limit)) return true;
      const sx = tip.x - x,
        sz = tip.z - z,
        span = sx * sx + sz * sz;
      if (!span) return false;
      const beside = (p: number, q: number) => {
        const t = Math.min(1, Math.max(0, (p * sx + q * sz) / span));
        return (p - t * sx) ** 2 + (q - t * sz) ** 2 <= limit;
      };
      if (beside(-u, -v) || beside(dx - u, dz - v)) return true;
      const cross = dx * sz - dz * sx;
      if (!cross) return false;
      const t = (u * sz - v * sx) / cross,
        s = (u * dz - v * dx) / cross;
      return t >= 0 && t <= 1 && s >= 0 && s <= 1;
    };
    for (let i = tile(Math.min(a.x, b.x) - radius); i <= tile(Math.max(a.x, b.x) + radius); i++)
      for (let j = tile(Math.min(a.z, b.z) - radius); j <= tile(Math.max(a.z, b.z) + radius); j++) {
        const k = i + j * 512;
        const bin = bins.get(k);
        if (bin) bin.push(near);
        else bins.set(k, [near]);
      }
    if (!paths)
      orders.push({
        x0: Math.min(a.x, b.x) - radius,
        x1: Math.max(a.x, b.x) + radius,
        z0: Math.min(a.z, b.z) - radius,
        z1: Math.max(a.z, b.z) + radius,
        id: [a.x, a.z, radius, b.x, b.z].join(),
      });
  }
  const route = (path: readonly XZ[], radius: number) => {
    for (let i = 1; i < path.length; i++) reserve(path[i - 1]!, radius, path[i]);
  };
  for (const at of landings) reserve(at, 12);
  const mission = plan ?? conquest ?? hold;
  if (mission) {
    reserve(mission.exit, 6);
    for (const find of mission.finds) reserve(find, 1.5);
  }
  if (plan) {
    if (plan.bunker) reserve(plan.bunker, 21, plan.bunker.entry);
    for (const job of plan.jobs) {
      reserve(job, 4);
      if (job.task === 'carry') reserve(job.to, 4);
    }
    for (const camp of plan.camps) {
      reserve(camp, 3);
      for (const nest of camp.nests) reserve(nest, 3);
    }
    for (const cache of plan.caches) reserve(cache, 2.5);
  }
  if (conquest) {
    for (const post of conquest.posts) reserve(post, postRadius);
    for (const drop of conquest.landings) reserve(drop, 5);
    route(conquest.lane, 3.5);
  }
  if (hold) {
    reserve(hold.landing, 12);
    reserve(hold.core, 5);
    for (const gate of hold.gates) reserve(gate, 6);
  }
  // The region seed already identifies the trails. Different orders can use the very same region.
  const keyAt = (x: number, z: number, span: number, overhang = 0) => {
    let stamp = '';
    for (const { x0, x1, z0, z1, id } of orders)
      if (x0 <= x + span + overhang && x1 >= x - overhang && z0 <= z + span + overhang && z1 >= z - overhang)
        stamp += '/' + id;
    return stamp;
  };
  let key = 0;
  for (const { id } of orders) for (const ch of '/' + id) key = (Math.imul(key, 31) + ch.charCodeAt(0)) | 0;
  paths = true;
  for (const trail of trails) route(footpath(trail), 1.15);
  const cleared: Cleared = (x, z, tip) => {
    if (tip) {
      const endX = tile(Math.max(x, tip.x) + tip.radius),
        endZ = tile(Math.max(z, tip.z) + tip.radius);
      for (let i = tile(Math.min(x, tip.x) - tip.radius); i <= endX; i++)
        for (let j = tile(Math.min(z, tip.z) - tip.radius); j <= endZ; j++) {
          const bin = bins.get(i + 512 * j);
          if (bin) for (const near of bin) if (near(x, z, tip)) return true;
        }
      return false;
    }
    const bin = bins.get(tile(x) + 512 * tile(z));
    if (bin) for (const near of bin) if (near(x, z)) return true;
    return false;
  };
  return { cleared, key, keyAt };
}

/** A cut can move the corners of the supporting 40 cm triangle even if the mathematical
 *  crater narrowly misses the root. Include the lip and the full length of a furrow. */
export function disturbed(cuts: readonly Cut[] | undefined, x: number, z: number) {
  // Most plants have no cut near them. The triangle's corners lie within half a metre of the root.
  if (!cuts?.some((cut) => cutsInto(cut, x - 0.5, z - 0.5, x + 0.5, z + 0.5))) return false;
  if (depthOf(cuts, x, z) !== 0) return true;
  const u = Math.floor(x * 2.5) * 0.4,
    v = Math.floor(z * 2.5) * 0.4;
  const end = x - u + z - v > 0.4 ? 0.4 : 0;
  return depthOf(cuts, u + end, v + end) !== 0 || depthOf(cuts, u + 0.4, v) !== 0 || depthOf(cuts, u, v + 0.4) !== 0;
}
