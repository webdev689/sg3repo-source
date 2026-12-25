// What the player is told of a fight for command posts: who has which, what each army has left, how the post they stand
// at goes, and the way out once the field is won. The words are stand-ins.
import { inkOf, letters, postMark, sideInk } from '../../platform/postMark.ts';
import type { ConquestState } from '../../rules/operation.ts';
import type { Waypoint } from './compass.ts';
import { postsWanted, trendOf, type InFight } from './conquestTasks.ts';
import { gold, ink, rect, text, white } from './draw.ts';
import { foundLine, takes } from './finds.ts';
import { ctx, edge, g, near, run as live } from './frame.ts';
import { relief } from './level.ts';
import { clamp } from './shared.ts';
import type { Orders } from './watchOrders.ts';
import { far, pin, stop, wayHint, wayOrders, wayStrip, type Prompt, type Seen } from './wayHud.ts';

type Sent = Seen &
  Omit<Partial<InFight>, 'p' | 'conquest'> & { readonly conquest?: ConquestState<unknown> | undefined };
const fighting = (run: Sent): run is Sent & InFight => !!run.conquest;

/** Seconds a post that has changed hands is told of, wherever the player is. */
const told = 4;
/** How long into the mission the player is told how a post is taken, seconds. */
const taught = 14;
/** How few reinforcements are few. */
const few = 20;

/** Where the compass points: every post by its letter, the most wanted first, or the way out once the field is won. */
export function conquestPins(run: Sent, tracked = -1): Waypoint[] {
  if (!fighting(run) || run.conquest.outcome) return [];
  const { exit } = run.conquest;
  if (exit.phase !== 'locked') return [pin(run, exit, true)];
  return postsWanted(run, tracked)
    .map(({ post, letter }, n) => ({ post, letter, first: n === 0 }))
    .filter(({ post }) => far(run, post) > post.radius)
    .map(({ post, letter, first }) => pin(run, post, first, { letter, side: post.holder }));
}

interface Line {
  readonly label: string;
  /** How far along it is, from 0 to 1, and whether its middle is marked. */
  readonly share?: number;
  readonly half?: boolean;
  readonly tone: string;
}

/** What the line under the tally says: a field about to be won or lost, a vehicle coming down, the post the player
 *  stands at, or the last to have changed hands. */
export function postLine(run: InFight): Line | undefined {
  const { posts, armies, armour, t } = run.conquest,
    [ours, theirs] = armies;
  if (theirs.sweep > 0) return { label: 'They hold every post', share: theirs.sweep, tone: sideInk.theirs };
  const fall = armour.falls.at(-1);
  if (fall)
    return {
      label: `${fall.side === 'ours' ? 'Your' : 'Enemy'} ${fall.frame === 'panther' ? 'Panther' : 'Meerkat'} lands`,
      tone: sideInk[fall.side],
    };
  const at = posts.findIndex((post) => far(run, post) < post.radius);
  if (at >= 0) {
    const post = posts[at]!,
      name = `post ${letters[at]}`,
      trend = trendOf(run, post),
      whole = Math.abs(post.hold) >= 1;
    if (whole && post.holder === 'ours' && trend !== 'theirs')
      return ours.sweep > 0
        ? { label: 'Hold every post', share: ours.sweep, tone: sideInk.ours }
        : { label: `Post ${letters[at]} is yours`, tone: sideInk.ours };
    if (whole && post.holder === 'theirs' && trend !== 'ours')
      return { label: `Clear post ${letters[at]}`, tone: sideInk.theirs };
    const says = trend === 'ours' ? 'Taking' : trend === 'theirs' ? 'Losing' : 'Fight for';
    const tone = trend === 'even' || !trend ? white : sideInk[trend];
    return { label: `${says} ${name}`, share: (post.hold + 1) / 2, half: true, tone };
  }
  if (ours.sweep > 0) return { label: 'Hold every post', share: ours.sweep, tone: sideInk.ours };
  const [last] = posts
    .map(({ changed, holder }, n) => ({ since: t - (changed ?? -Infinity), holder, letter: letters[n]! }))
    .filter(({ since, holder }) => since < told && holder)
    .sort((a, b) => a.since - b.since);
  if (!last) return undefined;
  // It may never have been the player's side's, so it is not said to be lost.
  const label = last.holder === 'ours' ? `Post ${last.letter} taken` : `Enemy took post ${last.letter}`;
  return { label, tone: inkOf(last.holder) };
}

const half = 118;
/** One army's part of the tally: what it has left, over a bar that empties towards the outside. */
function army(side: 'ours' | 'theirs', { strength, full }: ConquestState['armies'][number]) {
  const out = side === 'ours' ? -1 : 1,
    left = Math.ceil(strength),
    tone = sideInk[side],
    wide = 50,
    x = out < 0 ? -half + 5 : half - 5 - wide,
    long = wide * clamp(strength / full);
  text(
    String(left),
    out < 0 ? x + 1 : x + wide - 1,
    12,
    12,
    left <= few ? gold : white,
    out < 0 ? 'left' : 'right',
    'Space',
  );
  text(out < 0 ? 'YOURS' : 'ENEMY', out < 0 ? x + wide : x, 11, 7.5, tone, out < 0 ? 'right' : 'left');
  rect(x, 15.5, wide, 2.5, '#363f42');
  rect(out < 0 ? x : x + wide - long, 15.5, long, 2.5, tone);
}

/** Under the compass: what both armies have left with the posts between them, and the line for what matters now. */
export function conquestStrips(run: Sent) {
  if (!fighting(run) || run.conquest.outcome) return;
  const { posts, armies, exit } = run.conquest;
  if (exit.phase !== 'locked') return wayStrip(exit, 'FIELD WON');
  ctx.save();
  ctx.translate(384 + (edge.l + edge.r) * 0.5, edge.t + 36);
  rect(-half, 0, half * 2, 21, '#081320d9');
  army('ours', armies[0]);
  army('theirs', armies[1]);
  for (const [n, post] of posts.entries())
    postMark(ctx, (n - (posts.length - 1) / 2) * 22, 10, { ...post, letter: letters[n]! }, 0.86);
  const line = postLine(run);
  if (line) {
    rect(-half, 22, half * 2, 15, '#081320d9');
    text(line.label, 0, 32, 9, line.tone, 'center');
    if (line.share !== undefined) {
      rect(-half + 2, 35, half * 2 - 4, 2, '#363f42');
      rect(-half + 2, 35, (half * 2 - 4) * clamp(line.share), 2, line.tone);
      if (line.half) rect(-0.5, 34, 1, 3, ink);
    }
  }
  ctx.restore();
}

const does = { call: 'Call transmat', man: 'Take the gun', leave: 'Get out' } as const;
export function conquestHint(run: Sent, use: string): Prompt | undefined {
  if (!fighting(run) || run.conquest.outcome) return;
  const { use: offer, exit, finds, t, posts } = run.conquest;
  if (offer) {
    const what = offer.does === 'take' ? takes(run.p, finds) : does[offer.does];
    return [`${use}   Hold · ${what}`, { progress: offer.held / offer.seconds }];
  }
  if (exit.phase === 'locked' && t < taught && !posts.some((post) => post.changed !== null))
    return ['Stand in a ring to take its post'];
  return wayHint(run, exit);
}

/** The wrist's tasks: the two posts most wanted, while the map marks them all. */
export function conquestOrders(run: Sent, use: string, tracked = -1): Orders {
  if (!fighting(run)) return ['', [], '', ''];
  const { exit, posts } = run.conquest;
  if (exit.phase !== 'locked') return wayOrders(run, exit, use);
  const held = posts.filter(({ holder }) => holder === 'ours').length;
  return [
    `Posts ${held} / ${posts.length}`,
    postsWanted(run, tracked)
      .slice(0, 2)
      .map(({ post, letter }) => {
        const says =
          post.holder === 'theirs'
            ? 'Enemy post'
            : !post.holder
              ? 'Nobody has it'
              : post.hold < 1
                ? 'Defend it'
                : 'Yours';
        return stop(run, post, `Post ${letter}`, says, { mark: letter });
      }),
    'Hold more posts than they do.',
    foundLine(run.conquest) || 'Every soldier lost costs their side one.',
  ];
}

/** How far off a post's mark still shows, and the height it floats at, metres. */
const shown = 600,
  floats = 11.4;
/** Every post marked over its mast, through whatever stands between, and the soldiers who fight beside the squad. */
export function drawPosts() {
  const { conquest, aim } = live;
  if (!conquest || conquest.outcome || conquest.exit.phase !== 'locked') return;
  for (const [n, post] of conquest.posts.entries()) {
    const off = near(post.x, post.z);
    if (off < post.radius || off > shown) continue;
    const { x, y: top, depth } = g.project(post.x, relief(post.x, post.z) + floats, post.z);
    if (depth <= 0.4 || x < edge.l + 12 || x > 756 + edge.r || top > 420 + edge.b) continue;
    // Clear of the compass and the tally under it.
    const y = Math.max(top, edge.t + (Math.abs(x - 384 - edge.x) < half + 14 ? 92 : 16)),
      middle = Math.hypot(x - 384 - edge.x, y - 216 - edge.y);
    ctx.save();
    // Out of the way of whatever the player takes aim at.
    ctx.globalAlpha *= (aim > 0.5 ? clamp(middle / 90, 0.15, 1) : clamp(middle / 40, 0.45, 1)) * 0.92;
    postMark(ctx, x, y, { ...post, letter: letters[n]! }, 0.92);
    ctx.font = '8px DM, sans-serif';
    [ctx.textAlign, ctx.lineJoin, ctx.lineWidth, ctx.strokeStyle, ctx.fillStyle] = [
      'center',
      'round',
      3,
      '#050911c9',
      white,
    ];
    ctx.strokeText(`${Math.ceil(off)} M`, x, y + 18);
    ctx.fillText(`${Math.ceil(off)} M`, x, y + 18);
    ctx.restore();
  }
}
