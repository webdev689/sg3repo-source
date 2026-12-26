// A fight for command posts: which part of a region it is over, which of its places are the posts, and what has been
// put up round them to fight from. Each side starts from an end of the field, with the middle still up for grabs.
import { type Find, findsAt } from '../../../../shared/missionPay.ts';
import type { Sides } from '../../../../shared/war/cause.ts';
import { fortify, type Outpost } from './conquestWorks.ts';
import { standsWhole, type FieldPart } from './fieldDamage.ts';
import { distance, random, shuffled, type XZ } from './land.ts';
import { buildings, pitch, solids } from './missionGround.ts';
import type { Region } from './regions.ts';
import {
  circles,
  edge,
  openGround,
  radius,
  spotsOf,
  strew,
  surveyLimit,
  type OpenGround,
  type Spot,
} from './sortiePlan.ts';
import { length, Ways } from './ways.ts';

export type Holder = 'ours' | 'theirs' | null;
export interface Post extends Spot {
  readonly holder: Holder;
}
export interface ConquestPlan {
  readonly region: Region;
  readonly seed: number;
  /** What stands on the region's own ground, then both armies’ fieldworks. */
  readonly parts: readonly FieldPart[];
  readonly outposts: readonly Outpost[];
  readonly ground: OpenGround;
  readonly centre: XZ;
  readonly level: number;
  readonly sides: Sides;
  /** From the squad's own end of the field to the other. */
  readonly posts: readonly Post[];
  /** Where the squad lands by each post, wherever that is held by its own side. */
  readonly landings: readonly XZ[];
  readonly exit: XZ;
  /** A surveyed corridor for vehicle deployment, wide enough for a Meerkat. Empty on broken ground. */
  readonly lane: readonly XZ[];
  readonly finds: readonly Find[];
}

/** How far from its middle a post is fought for, as `post.rs` has it, metres. */
export const postRadius = 12;
/** Who has each post as the squad lands, from its own end: a side that attacks has less. */
const held: Readonly<Record<'attacks' | 'defends', readonly Holder[]>> = {
  attacks: ['ours', null, null, 'theirs', 'theirs'],
  defends: ['ours', 'ours', null, null, 'theirs'],
};
const posts = 5;
/** Metres between two posts at the least, and beyond which more is no better; how long a field is at the least, and
 *  how long it is best. */
const apart = [95, 135] as const,
  long = [260, radius] as const;
/** The part of a post's circle there has to be room to stand in. */
const roomy = 0.62;
/** How much further than it is straight the way between two posts may be, times. */
const winding = 2.1;
/** How far from a post its stop on the vehicles' lane may be, samples, and how much the ground under a vehicle may rise
 *  or fall, metres. */
const reach = 14,
  steep = 2.6;
/** How near the lane anything is put up or lies, and how far what is put up is from the way out and where the squad
 *  lands; and how far the lane keeps from a post's flag and from the way out. */
const clearOf = { lane: 5, find: 3.5, exit: 9, landing: 5, flag: 7 };
/** Target spacing budget, then the hard limit including both ends in `Conquest::read`. */
const steps = 380,
  laneLimit = 400;

/** The part of the ground within a post's circle that a soldier can stand on. */
function room(ground: OpenGround, at: XZ) {
  const middle = ground.near(at),
    reach = postRadius / 2;
  let [all, open] = [0, 0];
  for (let j = -reach; j <= reach; j++)
    for (let i = -reach; i <= reach; i++) {
      if (Math.hypot(i, j) > reach) continue;
      all++;
      open += Number(ground.room[ground.step(middle, i, j)] === 2);
    }
  return open / all;
}

/** Every five of some places, best spread first. */
function fives(spots: readonly Spot[]) {
  const found: { five: readonly Spot[]; worth: number }[] = [],
    gaps = spots.map((spot) => spots.map((other) => distance(spot, other)));
  const pick = (from: number, five: readonly number[], near: number, far: number) => {
    if (five.length === posts) {
      if (far < long[0]) return;
      const plain = five.reduce((sum, n) => sum + (dull[spots[n]!.name] ?? 0), 0);
      const worth = Math.min(near, apart[1]) - 0.5 * Math.abs(far - long[1]) - plain;
      found.push({ five: five.map((n) => spots[n]!), worth });
      return;
    }
    for (let n = from; n < spots.length; n++) {
      const to = five.map((other) => gaps[n]![other]!),
        least = Math.min(near, ...to);
      if (least >= apart[0]) pick(n + 1, [...five, n], least, Math.max(far, ...to));
    }
  };
  pick(0, [], Infinity, 0);
  return found.sort((a, b) => b.worth - a.worth).map(({ five }) => five);
}

/** What ground is called that is nobody's place, and what each is worth less than a place of its own. */
const open = 'Open ground';
const dull: Readonly<Record<string, number>> = { Roadside: 14, [open]: 24 };

/** Five places in the order the fight runs over them, from one of the two that are furthest apart. */
function inOrder(five: readonly Spot[], turned: boolean) {
  let [from, to] = [five[0]!, five[1]!];
  for (const a of five) for (const b of five) if (distance(a, b) > distance(from, to)) [from, to] = [a, b];
  if (turned) [from, to] = [to, from];
  const along = ({ x, z }: XZ) => (x - from.x) * (to.x - from.x) + (z - from.z) * (to.z - from.z);
  return five.toSorted((a, b) => along(a) - along(b));
}

/** The fight `seed` makes of a region between two sides at a difficulty, 0 to 4. The same four make the same one. */
export function planConquest(region: Region, seed: number, level: number, sides: Sides): ConquestPlan {
  const r = random(seed ^ region.seed ^ 0x6c0e);
  let selected: ReturnType<typeof fill>;
  for (const centre of circles(region, r).slice(0, surveyLimit)) {
    const field = fill(region, centre, level, sides, r);
    if (!field) continue;
    // A connected infantry route can strand the reserves. Prefer a surveyed drive through at least three posts.
    if (!selected || field.lane.length) selected = field;
    if (field.lane.length) break;
  }
  if (!selected) throw new Error(`No fight fits region ${region.seed}`);
  const { places, ...rest } = selected,
    holders = held[sides.attacks ? 'attacks' : 'defends'];
  return { ...rest, seed, posts: places.map((spot, n) => ({ ...spot, holder: holders[n]! })), level, sides };
}

function fill(region: Region, centre: XZ, level: number, sides: Sides, r: () => number) {
  const found = openGround(region, centre);
  if (!found) return undefined;
  const { parts, ground, stands } = found,
    inside = stands.filter((at) => distance(at, centre) < edge - 34 && room(ground, at) >= roomy),
    spots = spotsOf(region, centre, inside, r).slice(0, 13);
  // Country with too few places of its own has some of its open ground fought for as well.
  for (const at of shuffled(inside, r)) {
    if (spots.length >= 13) break;
    if (spots.every((spot) => distance(spot, at) > apart[0] + 10)) spots.push({ name: open, ...at });
  }
  const ways = new Ways(ground),
    turned = r() < 0.5;
  const walks = (order: readonly Spot[]) =>
    order.slice(1).every((to, n) => length(order[n]!, ways.between(order[n]!, to)) < distance(order[n]!, to) * winding);
  const places = fives(spots)
    .slice(0, 8)
    .map((five) => inOrder(five, turned))
    .find(walks);
  if (!places) return undefined;

  // The way out is a run from the middle of the field, off by itself.
  const middle = places[2]!,
    alone = (at: XZ) => Math.min(...places.map((other) => distance(other, at))),
    exits = stands.filter((at) => alone(at) > 62 && distance(at, centre) < edge - 30),
    exit = exits.reduce<XZ | undefined>(
      (a, b) => (a && Math.abs(distance(a, middle) - 120) <= Math.abs(distance(b, middle) - 120) ? a : b),
      undefined,
    );
  // The squad comes down on the far side of its post from the other's end.
  const landings = places.map((at, n) => {
    const from = n > 2 ? places[0]! : places[4]!,
      by = stands.filter((spot) => distance(spot, at) > 5 && distance(spot, at) < postRadius + 16);
    return by.reduce<XZ | undefined>((a, b) => (a && distance(a, from) >= distance(b, from) ? a : b), undefined);
  });
  if (!exit || landings.some((at) => !at)) return undefined;
  const lane = laneOf(ground, places, exit),
    keeps = { lane, exit, landings: landings as XZ[] },
    clear = approaches(places, keeps),
    works = fortify(ground, places, sides, clear, solids - parts.length, r);
  if (!works) return undefined;
  const { parts: cover, outposts } = works;
  for (const part of cover) if (standsWhole(part)) ground.block(part);
  for (let id = 0; id < ground.room.length; id++) if (ground.room[id] === 2) ground.room[id] = 1;
  ground.flood(ground.near(places[0]!), 1, 2);
  if (![...places, ...keeps.landings, exit].every((at) => ground.room[ground.near(at)] === 2)) return undefined;
  const free = stands.filter(
    (at) => ground.room[ground.near(at)] === 2 && (!lane.length || fromLine(lane, at) > clearOf.find),
  );
  // The enemy's own end, which a fight can be won without: the case is there for a squad that goes that far.
  const far = places[4]!,
    occupied = [...places, ...keeps.landings, exit];
  const finds = strew(places, far, occupied, shuffled(free, r), findsAt(level));
  // Defences can occupy the last of the broad landing pads. A case only needs a soldier's room, so try
  // the finer walking grid before choosing another patch of the region.
  const weapon = finds.findIndex((find) => find.kind === 'weapon');
  if (weapon < 0) return undefined;
  if (distance(finds[weapon]!, far) >= 26) {
    const by = ground.near(far),
      others = [...occupied, ...finds.filter((find) => find.kind !== 'weapon')];
    let placed = false;
    for (let j = -12; j <= 12 && !placed; j++)
      for (let i = -12; i <= 12; i++) {
        const id = ground.step(by, i, j);
        if (id < 0 || ground.room[id] !== 2 || !ground.clear(id, 1, 1) || !ground.clear(id, -1, -1)) continue;
        const point = ground.place(id),
          away = distance(far, point);
        if (
          away < 8 ||
          away >= 26 ||
          others.some((p) => distance(point, p) < 6.1) ||
          fromLine(lane, point) < clearOf.find
        )
          continue;
        finds[weapon] = { ...finds[weapon]!, ...point };
        placed = true;
        break;
      }
    if (!placed) return undefined;
  }
  if (found.groups + outposts.length > buildings) return undefined;
  return { region, centre, ground, parts: [...parts, ...cover], outposts, places, ...keeps, finds };
}

/** Whether a Meerkat has room at a sample, on ground it can drive over. */
function drives(ground: OpenGround, id: number) {
  let [low, high] = [Infinity, -Infinity];
  for (let j = -1; j <= 1; j++)
    for (let i = -1; i <= 1; i++) {
      const by = ground.step(id, i, j);
      if (by < 0 || ground.room[by] !== 2 || !ground.clear(id, i, j)) return false;
      [low, high] = [Math.min(low, ground.heights[by]!), Math.max(high, ground.heights[by]!)];
    }
  return high - low < steep;
}

/** The lane with room to spare on both sides where that takes it past as many posts as squeezing through would. */
function laneOf(ground: OpenGround, places: readonly XZ[], exit: XZ): XZ[] {
  const tight = ground.room.map((room, id) => Number(room === 2 && drives(ground, id)));
  const spare = tight.map((open, id) => {
    for (let j = -1; j <= 1; j++) for (let i = -1; i <= 1; i++) if (!tight[ground.step(id, i, j)]) return 0;
    return open;
  });
  const [roomy, narrow] = [spare, tight].map((wide) => laneOver(ground, wide, places, exit));
  return roomy!.stops >= narrow!.stops ? roomy!.lane : narrow!.lane;
}

/** The way past as many of the posts as can be got to over ground that is 1 in `open`, in order, as near each as there
 *  is room, and how many that is. */
function laneOver(ground: OpenGround, open: Uint8Array, places: readonly XZ[], exit: XZ) {
  // 1 where it can drive, and from 3 on, the number of the stretch that can all be got to. It keeps off the flags.
  const flags = [...places, exit],
    off = (id: number) => flags.every((flag) => distance(ground.place(id), flag) > clearOf.flag);
  const wide = open.map((free, id) => Number(free && off(id)));
  const by = (at: XZ, mark: number) => {
    const middle = ground.near(at);
    let [best, least] = [-1, reach + 0.5];
    for (let j = -reach; j <= reach; j++)
      for (let i = -reach; i <= reach; i++) {
        const id = ground.step(middle, i, j),
          far = Math.hypot(i, j);
        if (id >= 0 && wide[id] === mark && far < least) [best, least] = [id, far];
      }
    return best;
  };
  let stretch = 2;
  for (const place of places)
    for (let id = by(place, 1); id >= 0 && stretch < 250; id = by(place, 1)) ground.flood(id, 1, ++stretch, wide);
  const along = (mark: number) => places.flatMap((place) => (by(place, mark) < 0 ? [] : [by(place, mark)]));
  let best: number[] = [];
  let mark = 0;
  for (let n = 3; n <= stretch; n++) if (along(n).length > best.length) [best, mark] = [along(n), n];
  if (best.length < 3) return { lane: [], stops: 0 };
  const ways = new Ways(
      ground,
      wide.map((of) => (of === mark ? 2 : 0)),
    ),
    stops = best.map((id) => ground.place(id));
  const corners = [
    stops[0]!,
    ...stops.slice(1).flatMap((to, n) => ways.between(stops[n]!, to).map(([x, z]) => ({ x, z }))),
  ];
  const clear = (a: XZ, b: XZ) =>
    flags.every((flag) => offSegment(a, b, flag) > clearOf.flag) && crosses(ground, wide, mark, a, b);
  const lane = eased(corners, clear);
  return { lane, stops: lane.length ? best.length : 0 };
}

/** Visit every sample crossed by the segment, including a short diagonal cut through a blocked bend. */
function crosses(ground: OpenGround, wide: Uint8Array, mark: number, a: XZ, b: XZ) {
  let id = ground.near(a);
  const end = ground.near(b),
    dx = Math.abs(b.x - a.x),
    dz = Math.abs(b.z - a.z),
    east = Math.sign(b.x - a.x),
    south = Math.sign(b.z - a.z),
    start = ground.place(id);
  let x = (pitch / 2 + (start.x - a.x) * east) * dz,
    z = (pitch / 2 + (start.z - a.z) * south) * dx;
  while (wide[id] === mark) {
    if (id === end) return true;
    const i = id % ground.side === end % ground.side ? Infinity : x,
      j = Math.floor(id / ground.side) === Math.floor(end / ground.side) ? Infinity : z;
    id = ground.step(id, i <= j ? east : 0, j <= i ? south : 0);
    if (i <= j) x += pitch * dz;
    if (j <= i) z += pitch * dx;
  }
  return false;
}

/** A line with its corners rounded off, wherever that leaves it on ground it `can` take. */
function eased(corners: readonly XZ[], can: (a: XZ, b: XZ) => boolean): XZ[] {
  if (corners.length > laneLimit) return [];
  const step = Math.max(
    3,
    length(
      corners[0]!,
      corners.slice(1).map(({ x, z }) => [x, z]),
    ) / steps,
  );
  const line = [corners[0]!];
  for (const [n, to] of corners.slice(1).entries()) {
    const from = corners[n]!,
      parts = Math.max(1, Math.round(distance(from, to) / step));
    for (let k = 1; k <= parts; k++)
      line.push({ x: from.x + ((to.x - from.x) * k) / parts, z: from.z + ((to.z - from.z) * k) / parts });
  }
  // Rounding every stretch separately can exceed the packet even at the target spacing. Keep all the bends.
  if (line.length > laneLimit) return corners.every((b, i) => !i || can(corners[i - 1]!, b)) ? [...corners] : [];
  for (let pass = 0; pass < 8; pass++)
    for (let n = 1; n < line.length - 1; n++) {
      const [a, b, c] = [line[n - 1]!, line[n]!, line[n + 1]!],
        at = { x: (a.x + 2 * b.x + c.x) / 4, z: (a.z + 2 * b.z + c.z) / 4 };
      if (can(a, at) && can(at, c)) line[n] = at;
    }
  return line.every((b, i) => !i || can(line[i - 1]!, b)) ? line : [];
}

function offSegment(from: XZ, to: XZ, { x, z }: XZ) {
  const [dx, dz] = [to.x - from.x, to.z - from.z],
    t = Math.max(0, Math.min(1, ((x - from.x) * dx + (z - from.z) * dz) / (dx * dx + dz * dz || 1)));
  return Math.hypot(from.x + dx * t - x, from.z + dz * t - z);
}

/** Metres from a point to a line of others. */
export function fromLine(line: readonly XZ[], at: XZ) {
  let least = Infinity;
  for (const [n, to] of line.entries()) least = Math.min(least, offSegment(line[Math.max(0, n - 1)]!, to, at));
  return least;
}

/** A six metre opening from the nearest vehicle route into the circle. Wherever the road cannot reach,
 * leave a deployment approach from the squad's pad. Each army can still come in off road. */
function approaches(places: readonly XZ[], { lane, exit, landings }: Pick<ConquestPlan, 'lane' | 'exit' | 'landings'>) {
  const entries = places.map((post, n) => {
    const near = lane.reduce((a, b) => (distance(post, a) < distance(post, b) ? a : b), landings[n]!);
    return [post, near];
  });
  return (at: XZ, radius: number) =>
    distance(at, exit) > clearOf.exit + radius &&
    landings.every((by) => distance(at, by) > clearOf.landing + radius) &&
    entries.every((line) => fromLine(line, at) > 3.2 + radius) &&
    fromLine(lane, at) > clearOf.lane + radius;
}

/** Which of its side's posts a squad that asked for a point lands by. */
export function landsBy({ posts, landings }: ConquestPlan, asked: XZ | null) {
  const own = posts.flatMap(({ holder }, n) => (holder === 'ours' ? [n] : []));
  // The nearest to the other side, unless they say.
  const by = asked
    ? own.reduce((a, b) => (distance(posts[b]!, asked) < distance(posts[a]!, asked) ? b : a))
    : own.at(-1)!;
  return { ...landings[by]!, post: by };
}
