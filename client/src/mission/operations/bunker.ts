// One earth-covered relay shelter, on the same grid as the field around it. The alternative
// is always the untouched survey: no order may require a place the squad cannot reach.
import { After } from '../../../../shared/war/aftermath.ts';
import type { Find } from '../../../../shared/missionPay.ts';
import { opening, type Cover, type Site } from './expeditionPlan.ts';
import type { FieldPart } from './fieldDamage.ts';
import { distance, gridOf, random, sample, step, type XZ } from './land.ts';
import { solids } from './missionGround.ts';
import { gapTo, type Region } from './regions.ts';
import { districts, elevation, lift, type Strata } from './shiftStrata.ts';
import { OpenGround, type SortiePlan } from './sortiePlan.ts';

export interface Bunker extends XZ, Strata {
  readonly site: Site;
  readonly camp: number;
  readonly entry: XZ;
  readonly floor: number;
  readonly powered: boolean;
  readonly walls: readonly FieldPart[];
  readonly stores: readonly Cover[];
  readonly sign: XZ;
}

const front = 12,
  approach = 28;
export const bunkerRise = (b: Bunker, z: number) => b.floor + elevation(b, z);
// The 4 m terrain faces, 2 m path samples and 16 m freight ramp have matching seams.
// Only this mission gets the excavation: Conquest and tomorrow's landing reuse the original Region.
function excavate(op: Region, b: Bunker): Region {
  const { count, extent } = gridOf(op);
  const heights = op.heights.slice();
  const detail = op.detail && { ...op.detail, lift: op.detail.lift.slice() };
  for (let v = -28; v <= 40; v += step)
    for (let u = -24; u <= 24; u += step) {
      const x = b.x + u,
        z = b.z + v;
      const i = ((z + extent) * count + x + extent) / step;
      const edge = Math.max(0, Math.abs(u) - 12, -16 - v, v - approach);
      // Retain the outside bank under solid walls. The army's point of view is the floor,
      // never the roof. A player on the lid keeps a separate overpass contact.
      const level = Math.abs(u) <= 8 && v >= -front ? bunkerRise(b, z) : b.floor + lift;
      heights[i] = level + ((heights[i]! - level) * edge) / 12;
      if (detail && u < 24 && v < 40) detail.lift[i] = 0;
    }
  const cut = (original: Region['height']) => (x: number, z: number) =>
    Math.abs(x - b.x) <= 24 && z >= b.z - 28 && z <= b.z + 40 ? sample(heights, x, z, count) : original(x, z);
  return { ...op, heights, ...(detail && { detail }), height: cut(op.height), bed: cut(op.bed), shelter: b };
}

function build(at: XZ, floor: number, seed: number, camp: number, powered: boolean): Bunker {
  const { x, z } = at;
  const walls: FieldPart[] = [];
  function block(u: number, v: number, w: number, d: number, h: number, low = 0, roof = false) {
    walls.push({
      id: 'shelter-' + walls.length,
      x: x + u,
      y: floor + low + h / 2,
      z: z + v,
      w,
      h,
      d,
      yaw: 0,
      paint: 0x434947,
      ...(roof ? { kind: 'deck', overhead: true, ceiling: true } : { kind: 'shell' }),
    });
  }
  const trim = (8 - opening / 2) / 2;
  for (const side of [-1, 1]) {
    block(side * 10, 6, 4, 44, lift + 0.25);
    block(side * (8 - trim), front - 0.5, 2 * trim, 1, lift);
  }
  block(0, -14, 16, 4, lift + 0.25);
  block(0, 0, 16, 24, 0.9, lift - 0.65, true);
  block(0, 11.5, opening, 1, 1.1, 3.25);
  // A dogleg through the pump room. The blast screen is tall enough to stop a shot
  // from the top of the ramp. Two wide lanes leave room to carry a casualty out.
  const hand = seed & 16 ? -1 : 1;
  const stores: Cover[] = [
    { kind: 'bank', x, z: z + 4, w: 6, d: 0.9, h: 3.65 },
    { kind: 'crate', x: x + hand * 6, z: z + 8, w: 2.35, d: 1.35, h: 1.46 },
    { kind: 'tank', x: x - hand * 6, z: z - 6, w: 2, d: 2, h: 2.88 },
    { kind: 'pipe', x: x + hand * 6, z: z - 0.5, w: 1.6, d: 3.66, h: 2.3 },
  ];
  const variant = (seed >>> 5) % 3;
  return {
    x,
    z,
    camp,
    floor,
    entry: { x, z: z + approach },
    walls,
    stores,
    powered,
    site: 'cave',
    district: districts.cave[variant]!,
    variant,
    descending: true,
    rises: [z + approach, z + front],
    sign: { x: x - 2, z: z - 11.55 },
  };
}

const jobSites = (jobs: SortiePlan['jobs']) =>
  jobs.flatMap<XZ>((job) => (job.task === 'carry' ? [job, job.to] : [job]));

// A seeded sweep over connected land. Do not excavate a road, another objective, a
// searchable house or its approach. Try isolated ground before the more crowded sites.
function shelves(plan: SortiePlan, seed: number, camp: number, required: boolean) {
  const { ground, region, centre, exit, jobs, camps, finds, caches, containers } = plan;
  const goals = jobSites(jobs);
  const keep = [...goals, ...caches, ...containers, ...finds];
  const viable: { x: number; z: number; floor: number; score: number }[] = [];
  const roll = random(seed ^ 0x42554e4b);
  for (let j = 16; j < ground.side - 24; j += 4)
    for (let i = 12; i < ground.side - 12; i += 4) {
      const id = j * ground.side + i;
      if (ground.room[id] !== 2 || ground.floors[id]! < 2) continue;
      const p = ground.place(id);
      if (distance(p, centre) > 342 || distance(p, exit) <= 120 || goals.some((other) => distance(other, p) <= 100))
        continue;
      if (camps.some((c, n) => n !== camp && distance(c, p) <= (c.size === 'post' ? 65 : 155))) continue;
      if (finds.some((f) => f.kind === 'shards' && distance(f, p) <= 40)) continue;
      const x = p.x,
        z = p.z;
      if (keep.some((q) => Math.abs(x - q.x) < 29 && q.z > z - 33 && q.z < z + 45)) continue;
      if (
        region.sites.some((s) => Math.hypot(s.x - x, s.z - z - 6) < 80) ||
        region.landmarks.some((s) => gapTo(s, x, z + 6) < 45) ||
        region.outskirts.some((s) => gapTo(s, x, z + 6) < 45) ||
        region.roadDistance(x, z + 6) < 50
      )
        continue;
      let low = Infinity,
        high = -Infinity;
      for (let u = -20; u <= 20; u += 8)
        for (let v = -24; v <= 40; v += 8) {
          const h = region.height(x + u, z + v);
          low = Math.min(h, low);
          high = Math.max(h, high);
        }
      if (low < 0.3 || high - low > (required ? 24 : 12)) continue;
      const level = Math.max(lift + 0.8, (low + high) / 2);
      const score = high - low + Math.abs(level - region.height(x, z + 28)) * 2 + roll() * 5;
      viable.push({ x, z, floor: Math.round((level - lift) * 100) / 100, score });
    }
  const clear: typeof viable = [];
  for (const at of viable.sort((a, b) => a.score - b.score)) {
    const { x, z } = at;
    if (
      plan.parts.some(
        (part) =>
          Math.abs(part.x - x) < 26 + (part.w + part.d) / 2 && Math.abs(part.z - z - 6) < 36 + (part.w + part.d) / 2,
      ) ||
      region.trails.some((path) => path.some((p) => Math.abs(p.x - x) < 26 && Math.abs(p.z - z - 6) < 36))
    )
      continue;
    clear.push(at);
    if (clear.length === 3) break;
  }
  return clear;
}

export function digBunker(plan: SortiePlan, seed: number, required = false): SortiePlan {
  const powered = !!((plan.field.after ?? 0) & After.power);
  if (plan.bunker || plan.parts.length > solids - 32 || (!required && !powered && (seed & 3) !== 2)) return plan;
  // A sparse island may have room for only its main camp on the original ground.
  // Use a new slot only when the excavation itself makes space for a required objective.
  const spare = plan.camps.findIndex((c, id) => id > 0 && c.size === 'light');
  if (spare < 0 && (!required || plan.camps.length >= 32)) return plan;
  const camp = spare < 0 ? plan.camps.length : spare;
  for (const { x, z, floor } of shelves(plan, seed, camp, required)) {
    const bunker = build({ x, z }, floor, seed, camp, powered);
    const region = excavate(plan.region, bunker);
    const parts = [
      ...plan.parts,
      ...bunker.walls,
      ...bunker.stores.map(({ x, z, w, d, h }, i): FieldPart => ({
        id: 'shelter-store-' + i,
        kind: 'shell',
        x,
        z,
        w,
        h,
        d,
        y: floor + h / 2,
        yaw: 0,
        paint: 0x333c41,
      })),
    ];
    const ground = new OpenGround(region, plan.centre, parts);
    ground.flood(ground.near(plan.exit), 1, 2);
    const nests = [{ x: x + (seed & 16 ? -4 : 4), z: z - 6 }];
    const camps = plan.camps.slice();
    camps[camp] = { x, z, nests, size: 'light' };
    const supply: Find = {
      x: x + (seed & 16 ? 5 : -5),
      z: z + 8,
      kind: 'alloy',
      count: 1,
      cache: 'engineering',
      container: 'crate',
      yaw: 0,
    };
    const reachable = [bunker, bunker.entry, ...nests, supply, { x: x - 2, z: z - 10 }];
    const keep = [
      ...jobSites(plan.jobs),
      ...camps,
      ...camps.flatMap((c) => c.nests),
      ...plan.caches,
      ...plan.finds,
      ...plan.containers,
    ];
    if (
      reachable.some((p) => ground.room[ground.near(p)] !== 2) ||
      keep.some((p) => plan.ground.room[plan.ground.near(p)] === 2 && ground.room[ground.near(p)] !== 2)
    )
      continue;
    return {
      ...plan,
      bunker,
      parts,
      region,
      ground,
      camps,
      containers: powered ? [...plan.containers, supply] : plan.containers,
    };
  }
  return plan;
}
