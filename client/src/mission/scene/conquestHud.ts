// What the player is told of a fight for command posts: who has which, what each army has left, how the post they stand
// at goes, and the way out once the field is won.
import { fieldMotion } from '../hudMotion.ts';
import { battles, phases } from '../../platform/battle.ts';
import { duty, fleetImpact, locked, objective, postAdvice, rallyHint, signal, transmission } from './battleOrders.ts';
import { RELAY_POST } from '../../../../shared/rooms/rally.ts';
import { type FleetTask, MARKS } from '../../../../shared/war/fleet.ts';
import { exposed } from '../ordnance/observer.ts';
import { inkOf, letters, postMark, sideInk } from '../../platform/postMark.ts';
import { doctrine } from '../../platform/warWords.ts';
import type { ConquestState } from '../../rules/operation.ts';
import { frameName, type VehicleState } from '../../rules/vehicles.ts';
import type { StrikeWork } from '../../rules/ordnance.ts';
import { fireMission } from './strikeCue.ts';
import type { Waypoint } from './compass.ts';
import { postsWanted, trendOf, type InFight } from './conquestTasks.ts';
import { C } from '../arms/painter.ts';
import { nameOf } from './calledVehicles.ts';
import { stripRow } from './strip.ts';
import { gold, rect, text, white } from './draw.ts';
import { foundLine, takes } from './finds.ts';
import { ctx, edge, field, g, near, run as live } from './frame.ts';
import { relief } from './level.ts';
import { clamp } from './shared.ts';
import type { Orders } from './watchOrders.ts';
import { far, pin, stop, wayHint, wayOrders, wayStrip, type Prompt, type Seen } from './wayHud.ts';

type Sent = Seen &
  Omit<Partial<InFight>, 'p' | 'conquest'> & {
    readonly conquest?: ConquestState<unknown> | undefined;
    readonly vehicles?: readonly VehicleState[];
  };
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
    .filter(({ post }) => far(run, post) >= post.radius)
    .map(({ post, letter, first }) => pin(run, post, first, { letter, side: post.holder }));
}

interface Line {
  readonly label: string;
  /** A side holding every post, or the flag at one post, signed as it is on the map. */
  readonly sweep?: number;
  /** Time to impact follows the observer’s clock, independent of control of a post. */
  readonly progress?: number;
  readonly hold?: number;
  readonly tone: string;
}

/** The very same relay shown in the briefing. The position never shifts as other posts change hands. */
function relay(fight: InFight['conquest'], task?: FleetTask) {
  if (!task || task.ours >= MARKS || task.faction !== fight.ours) return;
  const post = fight.posts[RELAY_POST];
  if (!post) return;
  const duty = task.job === 'raid' ? 'Fleet raid' : 'Fleet guard';
  const held = post.holder === 'ours';
  if (locked(fight, RELAY_POST)) return { held, label: duty + ' · ' + letters[RELAY_POST] + ' locked' };
  const act = held ? 'Hold' : post.holder ? 'Retake' : 'Take';
  return { held, label: duty + ' · ' + act + ' ' + letters[RELAY_POST] };
}

/** What the line under the tally says: a field about to be won or lost, a vehicle coming down, the post the player
 *  stands at, or the last to have changed hands. */
export function postLine(
  run: InFight & { readonly works?: readonly StrikeWork[] | undefined },
  task?: FleetTask,
): Line | undefined {
  const { posts, armies, armour, t } = run.conquest,
    [ours, theirs] = armies;
  const theater = run.conquest.theater;
  const bulletin = transmission(run.conquest);
  const player = exposed(run);
  let nearest = 90;
  let urgent = Infinity;
  let radio: Line | undefined;
  for (const work of run.works ?? []) {
    const call = fireMission(work, player);
    if (!call) continue;
    const off = Math.hypot(player.x - call.x, player.z - call.z);
    // In overlapping fire the escape arrow selects the earliest dangerous round, even over a closer allied call.
    if (call.danger) {
      if (call.left >= urgent) continue;
      urgent = call.left;
    } else if (urgent < Infinity || off >= nearest) continue;
    nearest = off;
    radio = { label: `${call.label}   ${Math.ceil(off)} m`, tone: sideInk[call.side], progress: call.progress };
  }
  const crash = fleetImpact(run.conquest, player);
  if (crash && crash.gap <= 45 && (urgent === Infinity || (crash.danger && crash.left <= urgent)))
    return { label: bulletin, tone: sideInk.theirs, progress: crash.progress };
  if (urgent < Infinity) return radio;
  if (theirs.sweep > 0) return { label: 'They hold every post', sweep: theirs.sweep, tone: sideInk.theirs };
  if (radio) return radio;
  if (bulletin) return { label: bulletin, tone: gold };
  const fall = armour.falls.at(-1);
  if (fall)
    return {
      label: `${fall.side === 'ours' ? 'Your' : 'Enemy'} ${fall.arms ? nameOf(fall.arms) : frameName[fall.frame]} lands`,
      tone: sideInk[fall.side],
    };
  const at = posts.findIndex((post) => far(run, post) < post.radius);
  if (at >= 0) {
    const post = posts[at]!,
      name = theater ? `${letters[at]} · ${duty(run.conquest, at)}` : `post ${letters[at]}`,
      trend = trendOf(run, post),
      whole = Math.abs(post.hold) >= 1;
    if (theater && (theater.blocked & (1 << at) || (theater.required && locked(run.conquest, at))))
      return {
        label: `${letters[at]} blocked · ` + (locked(run.conquest, at) ? objective(run.conquest) : 'Clear the Lattice'),
        tone: gold,
      };
    if (theater?.required && post.holder === 'ours' && whole && !ours.sweep) {
      if (post.near[1]) return { label: `Clear post ${letters[at]}`, tone: sideInk.theirs };
      return { label: objective(run.conquest), tone: theater.held ? sideInk.ours : gold };
    }
    if (theater?.held && post.holder === 'ours' && !ours.sweep)
      return { label: objective(run.conquest), tone: sideInk.ours };
    if (whole && post.holder === 'ours' && trend !== 'theirs')
      return ours.sweep > 0
        ? { label: 'Hold every post', sweep: ours.sweep, tone: sideInk.ours }
        : { label: `Post ${letters[at]} is yours`, tone: sideInk.ours };
    if (whole && post.holder === 'theirs' && trend !== 'ours')
      return { label: `Clear post ${letters[at]}`, tone: sideInk.theirs };
    const says = trend === 'ours' ? 'Taking' : trend === 'theirs' ? 'Losing' : 'Fight for';
    const tone = trend === 'even' || !trend ? white : sideInk[trend];
    return { label: `${says} ${name}`, hold: post.hold, tone };
  }
  if (ours.sweep > 0) return { label: 'Hold every post', sweep: ours.sweep, tone: sideInk.ours };
  const [last] = posts
    .map(({ changed, holder }, n) => ({ since: t - (changed ?? -Infinity), holder, letter: letters[n]! }))
    .filter(({ since, holder }) => since < told && holder)
    .sort((a, b) => a.since - b.since);
  if (!last) {
    if (theater && (t < 8 || t % 16 >= 10 || theater.held > 0)) return { label: objective(run.conquest), tone: gold };
    const help = run.conquest.maneuvers
      ?.filter((order) => order.task === 'support' && far(run, order) < 120)
      .sort((a, b) => far(run, a) - far(run, b))[0];
    if (help) return { label: `Section ${help.section + 1} in contact   ${Math.ceil(far(run, help))} m`, tone: gold };
    const pool = armour.pool;
    const post = pool && posts[pool.post];
    if (pool && post?.holder && pool.wait <= 12 && pool.wait > 0) {
      const side = post.holder === 'ours' ? 'Allied' : 'Enemy';
      return {
        label: `Post ${letters[pool.post]}   ${side} Panther in ${Math.ceil(pool.wait)} s`,
        tone: inkOf(post.holder),
      };
    }
    // Briefly repeat the fleet order between urgent calls. Leave the rest of the time for section orders.
    const order = relay(run.conquest, task);
    if (order && (t < 8 || t % 16 < 4)) return { label: order.label, tone: order.held ? sideInk.ours : gold };
    const { directive, ours: faction } = run.conquest;
    if (directive && posts[directive.post] && letters[directive.post]) {
      const label = `Section ${directive.section + 1} ${doctrine[faction].order} ${letters[directive.post]}`;
      return { label, tone: sideInk.ours };
    }
    if (pool && post && !post.holder && !locked(run.conquest, pool.post))
      return { label: `Post ${letters[pool.post]}   Take the motor pool`, tone: gold };
    if (theater) return { label: battles[theater.variant]!.name + ' · ' + phases[theater.phase], tone: white };
    return;
  }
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
    wide = 56,
    x = out < 0 ? -half + 5 : half - 5 - wide,
    long = wide * clamp(strength / full);
  text(
    String(left),
    out < 0 ? x + 1 : x + wide - 1,
    13.5,
    11.5,
    left <= few ? gold : white,
    out < 0 ? 'left' : 'right',
  );
  text(out < 0 ? 'YOURS' : 'ENEMY', out < 0 ? x + wide : x, 13, 8.5, tone, out < 0 ? 'right' : 'left', 'Space');
  rect(x, 15.5, wide, 2.5, C.steel);
  rect(out < 0 ? x : x + wide - long, 15.5, long, 2.5, tone);
}

/** The flag lowers to neutral before the other side can raise theirs. Each side fills toward its own tally.
 *  A sweep, by contrast, is one clock across the full width. */
function situation({ label, tone, hold, sweep, progress }: Line) {
  const share = hold ?? sweep ?? progress;
  if (share === undefined) return text(label, 0, 11.5, 10, tone, 'center', 'Space');
  const reach = half - 6,
    level = clamp(Math.abs(share)),
    ink = hold === undefined ? tone : hold > 0 ? sideInk.ours : hold < 0 ? sideInk.theirs : white;
  text(label, -reach, 10, 9.5, tone, 'left', 'Space');
  if (hold) text(hold > 0 ? 'YOURS' : 'ENEMY', reach - 31, 10, 9, ink, 'right', 'Space');
  text(Math.floor(level * 100) + '%', reach, 10, 10, ink, 'right');
  rect(-reach, 12.5, reach * 2, 2, C.steel);
  if (hold === undefined) rect(-reach, 12.5, reach * 2 * level, 2, tone);
  else {
    rect(hold > 0 ? -reach * level : 0, 12.5, reach * level, 2, ink);
    rect(-0.5, 12, 1, 3, white);
  }
}

// Settlement freezes these counters when the transmitter unlocks. Use the same priority
// as the room if a wipe and a sweep happen on the same tick.
function victory(fight: InFight['conquest']) {
  if (fight.armies[1].strength <= 0) return ['ENEMY DEFEATED', 'Enemy out of reinforcements'] as const;
  if (fight.armies[0].sweep >= 1) return ['CLEAN SWEEP', 'All posts secured'] as const;
  const battle = fight.theater && battles[fight.theater.variant];
  return battle
    ? (['ORDER COMPLETE', battle.name + ' complete'] as const)
    : (['CONQUEST WON', 'Conquest won'] as const);
}

/** Under the compass: what both armies have left with the posts between them, and the line for what matters now. */
export function conquestStrips(run: Sent, tracked = -1) {
  if (!fighting(run) || run.conquest.outcome) return;
  const { posts, armies, exit } = run.conquest;
  const task = field?.fleetOrder;
  if (exit.phase !== 'locked') {
    const order = relay(run.conquest, task);
    return wayStrip(run, exit, order ? (order.held ? 'RELAY HELD' : 'RELAY LOST') : victory(run.conquest)[0]);
  }
  stripRow(half, 36, 21, () => {
    army('ours', armies[0]);
    army('theirs', armies[1]);
    for (const [n, post] of posts.entries()) {
      const x = (n - (posts.length - 1) / 2) * 21;
      postMark(ctx, x, 10, { ...post, letter: letters[n]! }, 0.86);
      if (n === tracked) rect(x - 7, 18.5, 14, 2, gold);
      if (n === RELAY_POST && relay(run.conquest, task)) rect(x - 4, 0, 8, 2, gold);
    }
  });
  const line = postLine(run, task);
  if (line) stripRow(half, 58, 16, () => situation(line));
}

const does = { call: 'Call transmat', man: 'Drive and fire', leave: 'Get out' } as const;
export function conquestHint(run: Sent, use: string): Prompt | undefined {
  if (!fighting(run) || run.conquest.outcome) return;
  const { use: offer, exit, finds, t, posts } = run.conquest;
  if (offer) {
    let what = offer.does === 'take' ? takes(run.p, finds) : does[offer.does];
    const board = run.conquest.combined?.board;
    if (board && (offer.does === 'man' || offer.does === 'leave')) {
      const car = run.vehicles?.find(({ id }) => id === board.id);
      const arms =
        car?.roam?.arms ?? run.conquest.armour.crews.find(({ id }) => id === board.id)?.gear?.arms ?? car?.arms;
      const model = arms
        ? nameOf(arms)
        : board.model === 'panther' || board.model === 'meerkat' || board.model === 'mastiff'
          ? frameName[board.model]
          : board.model;
      const action =
        offer.does === 'leave'
          ? 'Get out of'
          : board.capture
            ? 'Capture'
            : arms === 'rack'
              ? 'Drive'
              : 'Drive and fire';
      const room = board.seats ? ` · ${board.seats - board.aboard}/${board.seats} seats free` : '';
      what = `${action} ${model}${room}`;
    }
    return [`${use}   Hold · ${what}`, { progress: offer.held / offer.seconds }];
  }
  if (exit.phase === 'locked' && t < taught && !posts.some((post) => post.changed !== null))
    return ['Stand in a ring to take its post'];
  return wayHint(run, exit);
}

/** The wrist's tasks: the two posts most wanted, while the map marks them all. */
export function conquestOrders(run: Sent, use: string, tracked = -1, task = field?.fleetOrder): Orders {
  if (!fighting(run)) return ['', [], '', ''];
  const { exit, posts } = run.conquest;
  const order = relay(run.conquest, task);
  if (exit.phase !== 'locked') {
    const route = wayOrders(run, exit, use);
    if (order && exit.phase === 'ready')
      route[3] = order.held ? 'Relay held. Extract for a mark.' : 'Relay lost. Extract anyway.';
    else if (exit.phase === 'ready' && run.conquest.won !== null) {
      const elapsed = Math.floor(run.conquest.won);
      route[3] = victory(run.conquest)[1] + ' · ' + Math.floor(elapsed / 60) + 'm ' + (elapsed % 60) + 's';
    }
    return route;
  }
  const fieldState = run.conquest.theater;
  const held = posts.filter(({ holder }) => holder === 'ours').length;
  const relayLine =
    order && (locked(run.conquest, RELAY_POST) ? order.label : order.label + ' at victory, then extract.');
  return [
    fieldState ? `${phases[fieldState.phase]} · ${held}/${posts.length}` : `Posts ${held} / ${posts.length}`,
    postsWanted(run, tracked)
      .slice(0, 2)
      .map(({ post, letter, index }) => {
        const says = postAdvice(run.conquest, index);
        return stop(run, post, fieldState ? `${letter} · ${duty(run.conquest, index)}` : `Post ${letter}`, says, {
          mark: letter,
        });
      }),
    fieldState
      ? objective(run.conquest)
      : relayLine
        ? relayLine
        : run.conquest.armour.pool
          ? `Post ${letters[run.conquest.armour.pool.post]} has the motor pool.`
          : 'Hold more posts than they do.',
    signal(run.conquest) ||
      (fieldState && relayLine) ||
      foundLine(run.conquest) ||
      rallyHint(run.conquest) ||
      'Each soldier lost costs that side 1 reinforcement.',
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
    const key = 'post-' + n;
    const visible = off >= post.radius && off <= shown;
    if (!fieldMotion.needsProjection(key, visible)) continue;
    const { x, y: top, depth } = g.project(post.x, relief(post.x, post.z) + floats, post.z);
    if (depth <= 0.4 || x < edge.l + 12 || x > 756 + edge.r || top > 420 + edge.b) continue;
    const alpha = fieldMotion.marker(key, visible);
    if (!alpha) continue;
    // Clear of the compass and the tally under it.
    const y = Math.max(top, edge.t + (Math.abs(x - 384 - edge.x) < half + 14 ? 92 : 16)),
      middle = Math.hypot(x - 384 - edge.x, y - 216 - edge.y);
    ctx.save();
    // Out of the way of whatever the player takes aim at.
    ctx.globalAlpha *= alpha * (aim > 0.5 ? clamp(middle / 90, 0.15, 1) : clamp(middle / 40, 0.45, 1)) * 0.92;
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
    const role = duty(conquest, n).toUpperCase();
    const roleAlpha = fieldMotion.marker('pool-' + n, !!role && off < 200 && aim < 0.5);
    if (roleAlpha && role) {
      ctx.globalAlpha *= roleAlpha;
      ctx.strokeText(role, x, y + 28);
      ctx.fillStyle = gold;
      ctx.fillText(role, x, y + 28);
    }
    ctx.restore();
  }
}
