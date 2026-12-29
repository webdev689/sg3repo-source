// A mission over open country as the rules are given it: the plan's ground, and the orders `sortie.rs` reads.
import type { FieldOrder } from '../../../../shared/war/cause.ts';
import { foundations, type Outpost } from './conquestWorks.ts';
import { fieldOrders } from './fieldOrders.ts';
import { lineWorks } from './lineWorks.ts';
import { arrivals } from '../../platform/difficulty.ts';
import { distance, type XZ } from './land.ts';
import { bearing, Bytes, type MissionGround } from './missionGround.ts';
import { edge, sizes, type SortiePlan } from './sortiePlan.ts';

const form = 2;
/** The mission's edge is a circle, in as many sides as the rules take. */
const sides = 64;

export interface SortieGround extends MissionGround {
  readonly plan: SortiePlan;
  readonly field: FieldOrder;
  readonly positions: readonly XZ[];
  readonly works: {
    readonly parts: SortiePlan['parts'];
    readonly posts: readonly XZ[];
    readonly outposts: readonly Outpost[];
    readonly region: SortiePlan['region'];
    readonly key: string;
  };
  /** Where the squad lands. */
  readonly drop: XZ;
}

/** The edge of a mission over open country, as `Samples.survey` takes it. */
export const roundEdge = (centre: XZ) =>
  Array.from({ length: sides }, (_, n) => {
    const turn = (n * 2 * Math.PI) / sides,
      way = { x: Math.sin(turn), z: -Math.cos(turn) };
    return [turn, way.x * centre.x + way.z * centre.z + edge] as const;
  });

/** The mission a squad lands on at `drop`. */
export function sortieGround(survey: SortiePlan, seed: number, drop: XZ): SortieGround {
  const { plan, posts, outposts } = lineWorks(survey, drop, seed),
    { field, region, parts, ground, centre, level, jobs, camps, caches, finds, exit } = plan,
    out = new Bytes();
  out.whole(form, seed | 0, arrivals[level]!, level).point(drop);
  // They face the nearest job.
  const first = jobs.reduce((a, b) => (distance(b, drop) < distance(a, drop) ? b : a));
  const facing = bearing({ x: first.x - drop.x, z: first.z - drop.z });
  out.turn(facing).point(exit);
  out.whole(camps.length);
  for (const { size, x, z, nests } of camps) {
    out.whole(sizes.indexOf(size)).metres(x, z).whole(nests.length);
    for (const nest of nests) out.point(nest);
  }
  if (plan.order) out.whole(0x4f524452, plan.order);
  out.whole(jobs.length);
  for (const job of jobs)
    if (job.task === 'machine') out.whole(0).point(job);
    else if (job.task === 'nest') out.whole(1, job.camp);
    else if (job.task === 'station') out.whole(3).point(job);
    else out.whole(2).point(job).point(job.to);
  if (plan.order === 5) out.point(plan.bunker!.entry);
  out.whole(caches.length);
  for (const cache of caches) out.point(cache);
  out.finds([...finds, ...plan.containers]);
  return {
    region,
    field,
    plan,
    drop,
    facing,
    positions: posts,
    works: {
      region,
      posts,
      outposts,
      parts,
      key: [seed, level, field.ours, field.region, field.after ?? 0, plan.order ?? 0, drop.x, drop.z].join('-'),
    },
    ...ground.survey(roundEdge(centre), parts, foundations(ground, outposts)),
    orders: fieldOrders(out, field, posts),
  };
}
