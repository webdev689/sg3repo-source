// Timing shared by the listener and the outdoor scene. Positions are in world space, even when
// the ships themselves are out of view. Nothing here advances the simulation.
import type { ConquestPost, ConquestState } from '../../rules/operation.ts';
import { cl, cos, min, sin, sm } from '../field/kit.ts';

type Field = Pick<ConquestState<unknown>, 'posts' | 'theater' | 't' | 'won'>;

export const contested = (post: ConquestPost) => post.near[0] > 0 && post.near[1] > 0;

/** The sky changes slowly as the fight wears on. Damage persists after victory, but contested
 * ground and the heat of an incident stop contributing. No per-soldier or per-section count. */
export function pressureOf({ theater, posts, t, won }: Field): number {
  if (!theater) return 0;
  let fires = 0,
    contact = 0;
  for (let i = 0; i < posts.length; i++) {
    const post = posts[i]!;
    if (theater.damaged & (1 << i)) fires++;
    if (contested(post)) contact++;
    else if (post.changed !== null && post.changed <= t) contact += sm(1 - (t - post.changed) / 22);
  }
  const incident = theater.event ? sm((t - theater.started) / 3) * sm((theater.ends - t) / 3) : 0;
  const battle = 0.12 * theater.phase + 0.1 * min(3, contact) + 0.24 * incident;
  return cl(0.12 * fires + battle * (won === null ? 1 : sm(1 - (t - won) / 16)));
}

/** The three escort ships' lead, relative to the central post. */
export function screenAt(t: number) {
  const side = Math.floor((t + 8) / 21) % 2 ? 1 : -1;
  const course = ((t + 8) % 21) - 10.5;
  return { side, x: side * course * 112, y: 87 + 6 * sin(t * 0.4), z: -side * 43 };
}

/** Position and firing clock on the line of battle, relative to that same post. */
export function cruiserAt(t: number, side: number, phase: number) {
  const swing = t * 0.047 + side;
  const cycle = 8.4 - min(4, phase) * 1.02;
  return {
    x: side * (170 + 34 * cos(swing)),
    y: 135 + 24 * side,
    z: side * 91 + 106 * sin(swing),
    heading: 0.34 * cos(swing),
    salvo: (t + (side < 0 ? 0 : cycle * 0.47)) % cycle,
  };
}
