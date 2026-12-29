// A fight for command posts as the rules are given it: the plan's ground, and the orders `conquest.rs` reads.
import { battleVariant } from '../../platform/battle.ts';
import { arrivals } from '../../platform/difficulty.ts';
import { FACTIONS } from '../../../../shared/war/war.ts';
import { landsBy, type ConquestPlan } from './conquestPlan.ts';
import { foundations } from './conquestWorks.ts';
import type { XZ } from './land.ts';
import { bearing, Bytes, type MissionGround } from './missionGround.ts';
import { roundEdge } from './sortieGround.ts';

const form = 3;
const whose = (side: 'ours' | 'theirs' | null) => (side === null ? 0 : side === 'ours' ? 1 : 2);

export interface ConquestGround extends MissionGround {
  readonly conquest: ConquestPlan;
  /** Where the squad lands. */
  readonly drop: XZ;
}

/** The fight for a squad that asked to land at a point, or anywhere. */
export function conquestGround(
  plan: ConquestPlan,
  seed: number,
  asked: XZ | null,
  variant = battleVariant(plan.seed, plan.level, plan.sides.after),
): ConquestGround {
  const { region, parts, ground, centre, level, sides, posts, exit, lane, finds } = plan,
    drop = landsBy(plan, asked),
    out = new Bytes();
  out.whole(form, seed | 0, arrivals[level]!, level, FACTIONS.indexOf(sides.ours), FACTIONS.indexOf(sides.theirs));
  out.whole(Number(sides.attacks), whose(sides.garrison)).point(drop);
  // They face the post they land by.
  const by = posts[drop.post]!,
    facing = bearing({ x: by.x - drop.x, z: by.z - drop.z });
  out.turn(facing).point(exit).whole(posts.length);
  for (const post of posts) out.point(post).whole(whose(post.holder));
  out.whole(lane.length);
  for (const at of lane) out.point(at);
  out.finds([...finds, ...plan.containers]);
  out.whole(0x435101, variant, sides.scars ?? 0);
  const field = ground.survey(roundEdge(centre), parts, foundations(ground, plan.outposts));
  return { region, ...field, conquest: plan, drop, facing, orders: out.done() };
}
