// Which of a fight's command posts want the squad, and in what order the compass and the wrist show them. A post keeps
// its letter from the briefing's map to the end.
import { locked, priority } from './battleOrders.ts';
import { letters } from '../../platform/postMark.ts';
import type { ConquestPost, ConquestState } from '../../rules/operation.ts';
import type { SquadState } from '../../rules/squad.ts';
import type { Place } from './sortieTasks.ts';

export type InFight = {
  readonly p: Place;
  readonly conquest: ConquestState<unknown>;
  readonly squad?: Pick<SquadState, 'mates' | 'fall'> | undefined;
};
export interface PostTask {
  readonly post: ConquestPost;
  /** Its place among the mission's, from 0. */
  readonly index: number;
  readonly letter: string;
}

const far = ({ x, z }: Place, to: Place) => Math.hypot(to.x - x, to.z - z);

/** What one of the squad counts for at a post against any other soldier's one (`conquest/post.rs`). */
export const weight = 2;

/** How a post goes: whether the squad's side gains on it, loses it, or neither can. */
export function trendOf({ p, squad, conquest }: InFight, post: ConquestPost): 'ours' | 'theirs' | 'even' | null {
  const mates = (squad?.mates ?? []).filter((mate) => !mate.out && !mate.fall).map((mate) => mate.p),
    up = squad?.fall ? mates : [p, ...mates],
    ours = post.near[0] + weight * up.filter((at) => far(at, post) < post.radius).length,
    [, theirs] = post.near;
  if (conquest.won !== null || (!ours && !theirs)) return null;
  if (conquest.theater) {
    const id = conquest.posts.indexOf(post);
    if (conquest.theater.blocked & (1 << id)) return 'even';
    if (conquest.theater.required && ours > theirs && locked(conquest, id)) return 'even';
  }
  return ours > theirs ? 'ours' : ours < theirs ? 'theirs' : 'even';
}

/** Whether the squad's side is losing a post it has. */
const slips = (post: ConquestPost) => post.holder === 'ours' && post.near[1] > 0 && post.hold < 1;

/** Every post, the most wanted first: the one tracked, then those the enemy or nobody has and those being lost, the
 *  nearest first, and last those that are safe. */
export function postsWanted({ p, conquest }: InFight, tracked = -1): PostTask[] {
  const { posts } = conquest;
  const rank = ({ post, index }: PostTask) =>
    index === tracked ? -10 : (post.holder !== 'ours' || slips(post) ? 1 : 2) - priority(conquest, index);
  return posts
    .map((post, index) => ({ post, index, letter: letters[index]! }))
    .sort((a, b) => rank(a) - rank(b) || far(p, a.post) - far(p, b.post));
}
