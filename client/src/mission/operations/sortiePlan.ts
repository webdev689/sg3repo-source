// A mission over open country: which 800 m of a region it is played on, and what is there. Its jobs stand at the
// region's own places; the enemy's camps and posts are spaced as Helldivers 2 spaces its bases. Where the squad lands
// is theirs to choose, on any ground a pad's light can set four soldiers down on.
import { searchPlaces } from './searchPlaces.ts';
import { type Find, findsAt, pile } from '../../../../shared/missionPay.ts';
import { standsWhole, type FieldPart } from './fieldDamage.ts';
import { footing } from './footing.ts';
import { distance, random, shuffled, type XZ } from './land.ts';
import { partsWithin, pitch, Samples } from './missionGround.ts';
import { orders } from './provinces.ts';
import { landmarkNames, type Region } from './regions.ts';
import { yardNames } from './townPlan.ts';

/** How far a mission reaches from its middle, metres. */
export const radius = 400;
/** The squad goes no further than this, inside the ground the rules are given. */
export const edge = radius - 6;

export interface Spot extends XZ {
  readonly name: string;
}
/** Three shapes a job can take, stand-ins until the owner says what the jobs are. */
export type Job =
  | (Spot & { readonly task: 'machine' })
  | (XZ & { readonly task: 'nest'; readonly camp: number })
  | (Spot & { readonly task: 'carry'; readonly to: Spot });
/** From a post, which is only guards, to the camp with the most nests. */
export const sizes = ['post', 'light', 'medium', 'heavy'] as const;
export type CampSize = (typeof sizes)[number];
export interface Camp extends XZ {
  readonly size: CampSize;
  readonly nests: readonly XZ[];
}
/** How far out a camp's guards stand, as `camps.rs` has them. */
export const campRadius: Record<CampSize, number> = { post: 8, light: 12, medium: 17, heavy: 22 };

export interface SortiePlan {
  readonly region: Region;
  readonly parts: readonly FieldPart[];
  readonly ground: OpenGround;
  readonly centre: XZ;
  readonly level: number;
  readonly jobs: readonly Job[];
  readonly camps: readonly Camp[];
  readonly caches: readonly XZ[];
  readonly finds: readonly Find[];
  readonly containers: readonly Find[];
  readonly exit: Spot;
}

/** The camps of each difficulty beside the one to be cleared, light and medium and heavy, then its posts. */
const held = [
  [1, 1, 0, 1],
  [2, 1, 0, 2],
  [2, 2, 0, 2],
  [2, 2, 1, 2],
  [2, 3, 1, 3],
] as const;
/** Metres between two camps, from a camp to a job that is not its own, and to the way out: Helldivers 2's. */
const between = 155,
  fromJob = 100,
  fromExit = 120;
/** From a post to anything else of the mission's. */
const post = 65;
const caches = 4;
/** From a crate of supplies to a nest or another crate, and from a find to either and to whatever else use is for. */
const crate = 6;
/** How near a place a find lies beside it, and how far off by themselves the Shards are kept: this much of the way of
 *  the loneliest ground there is. */
const strewn = [8, 26] as const,
  lonely = 0.7;
/** How many ways of setting out its camps are tried on one part of a region, for one that holds all of them. */
const tries = 12;
/** The most a pad's ground rises or falls across it, metres, and how far round it is clear, samples. */
const level = 2.8,
  clear = 2;
/** How far above the mission's highest place a squad may land: never on top of a mountain. */
const above = 16;
/** Samples per side of a terrain-height tile. */
const tile = 8;
/** A body's half width and the heights it takes up, a little over the rules' own. */
const body = 0.45,
  shin = 0.3,
  head = 1.85;

const round: readonly (readonly [number, number])[] = Array.from({ length: (2 * clear + 1) ** 2 }, (_, n) => {
  const wide = 2 * clear + 1;
  return [(n % wide) - clear, Math.floor(n / wide) - clear] as const;
}).filter(([i, j]) => Math.hypot(i, j) <= clear + 0.2);

/** Why nobody lands at a point. */
export type Refusal =
  | 'Past the edge'
  | 'Open water'
  | 'Open lava'
  | 'Mountainside'
  | 'No way in'
  | 'Too high'
  | 'No room to land'
  | 'Uneven ground';

/** A mission's ground, and where on it a soldier can get to. */
export class OpenGround extends Samples {
  readonly centre: XZ;
  /** 1 where a body has room to stand, and 2 where it can also be reached from the mission's own places. */
  readonly room: Uint8Array;
  /** Where something solid stands between two samples: 1 is on the way to the next one east, 2 to the next south. */
  private readonly parted: Uint8Array;
  private readonly peaks: Float64Array;
  private readonly across: number;

  /** Roofed spaces are walkable, but no pad, nest or vehicle lands in one. */
  private readonly covered: Uint8Array;
  constructor(region: Region, centre: XZ, parts: readonly FieldPart[], extent = radius) {
    super(region, centre, extent);
    this.covered = new Uint8Array(this.side * this.side);
    this.centre = centre;
    [this.room, this.parted] = [new Uint8Array(this.side * this.side), new Uint8Array(this.side * this.side)];
    this.across = Math.ceil(this.side / tile);
    this.peaks = new Float64Array(this.across ** 2).fill(-Infinity);
    for (let id = 0; id < this.room.length; id++) {
      this.room[id] = Number(!this.shut[id] && distance(this.place(id), centre) < extent - 8);
      const peak = Math.floor(id / this.side / tile) * this.across + Math.floor((id % this.side) / tile);
      this.peaks[peak] = Math.max(this.peaks[peak]!, this.heights[id]!);
    }
    // Repeated storeys often have identical slabs. Only the first projection adds cover to the street map.
    const roofs = new Set<string>();
    for (const part of parts) {
      if (!standsWhole(part)) continue;
      if (part.ceiling) {
        const key = [part.x, part.z, part.w, part.d, part.yaw].join('/');
        if (roofs.has(key)) continue;
        roofs.add(key);
      }
      this.block(part);
    }
  }
  /** An upper floor cannot block a street if its base clears the highest sample around its entire footprint.
   * Include the next sample in each direction so a rising stride can't get incorrectly cleared. */
  aboveStreet({ x, z, w, d, y, h }: FieldPart) {
    const radius = Math.hypot(w, d) / 2 + body + pitch * 2;
    const tileAt = (value: number) => Math.max(0, Math.min(this.across - 1, Math.floor(value / pitch / tile)));
    const left = tileAt(x - this.west - radius),
      right = tileAt(x - this.west + radius);
    const top = tileAt(z - this.north - radius),
      bottom = tileAt(z - this.north + radius);
    for (let j = top; j <= bottom; j++)
      for (let i = left; i <= right; i++) if (this.peaks[j * this.across + i]! + head >= y - h / 2) return false;
    return true;
  }
  /** Metres from the mission's edge, inside it. */
  readonly within = (x: number, z: number) => edge - Math.hypot(x - this.centre.x, z - this.centre.z);
  /** The samples a solid leaves no room on, and those it parts: a wall can be thinner than two are apart. */
  block(part: FieldPart) {
    const { x, y, z, w, h, d, yaw, ceiling } = part;
    if (!ceiling && this.aboveStreet(part)) return;
    const far = Math.hypot(w, d) / 2 + body + pitch,
      [cos, sin] = [Math.cos(yaw), Math.sin(yaw)],
      low = this.near({ x: Math.max(this.west, x - far), z: Math.max(this.north, z - far) });
    if (low < 0) return;
    const meets = (u: number, v: number, foot: number) => {
      if (y + h / 2 < foot + shin || y - h / 2 > foot + head) return false;
      const [dx, dz] = [u - x, v - z],
        along = Math.max(0, Math.abs(dx * cos - dz * sin) - w / 2),
        deep = Math.max(0, Math.abs(dx * sin + dz * cos) - d / 2);
      return along * along + deep * deep < body * body;
    };
    const wide = Math.ceil((2 * far) / pitch) + 1;
    for (let j = 0; j <= wide; j++)
      for (let i = 0; i <= wide; i++) {
        const id = this.step(low, i, j);
        if (id < 0 || !this.room[id]) continue;
        const at = this.place(id),
          foot = this.heights[id]!;
        if (ceiling) {
          const [dx, dz] = [at.x - x, at.z - z];
          if (Math.abs(dx * cos - dz * sin) <= w / 2 + body && Math.abs(dx * sin + dz * cos) <= d / 2 + body)
            this.covered[id] = 1;
          continue;
        }
        if (meets(at.x, at.z, foot)) this.room[id] = 0;
        // Points no further apart than a body is wide.
        else
          for (const [east, south, way] of [
            [1, 0, 1],
            [0, 1, 2],
          ] as const) {
            const next = this.step(id, east, south);
            if (next < 0 || !this.room[next]) continue;
            for (const t of [1 / 3, 2 / 3])
              if (meets(at.x + east * pitch * t, at.z + south * pitch * t, foot + (this.heights[next]! - foot) * t))
                this.parted[id]! |= way;
          }
      }
  }
  /** Whether nothing solid stands between a sample and one of the eight round it. */
  clear(id: number, east: number, south: number): boolean {
    if (east && south) {
      const [side, other] = [this.step(id, east, 0), this.step(id, 0, south)];
      return (
        this.clear(id, east, 0) && this.clear(side, 0, south) && this.clear(id, 0, south) && this.clear(other, east, 0)
      );
    }
    const low = east + south > 0 ? id : this.step(id, east, south);
    return low >= 0 && !(this.parted[low]! & (east ? 1 : 2));
  }
  /** The sample some steps east and south of one, or -1 off the square. */
  step(id: number, east: number, south: number) {
    const [i, j] = [(id % this.side) + east, Math.floor(id / this.side) + south];
    return Math.min(i, j) < 0 || Math.max(i, j) >= this.side ? -1 : j * this.side + i;
  }
  /** Marks what can be reached from a sample, and says how much that is. `mark` takes the place of `from`. */
  flood(start: number, from: number, mark: number, room = this.room) {
    const queue = [start];
    room[start] = mark;
    for (const id of queue)
      for (const [i, j] of [
        [1, 0],
        [-1, 0],
        [0, 1],
        [0, -1],
      ] as const) {
        const next = this.step(id, i, j);
        if (next < 0 || room[next] !== from || !this.clear(id, i, j)) continue;
        room[next] = mark;
        queue.push(next);
      }
    return queue.length;
  }
  /** Open to the sky and on the connected walk. Vehicles and new cover need both. */
  outdoors(id: number) {
    return this.room[id] === 2 && !this.covered[id];
  }
  /** Whether there is flat, clear ground right round a sample, whether or not anyone can get there. */
  flat(id: number) {
    let [low, high] = [Infinity, -Infinity];
    for (const [i, j] of round) {
      const next = this.step(id, i, j);
      if (next < 0 || !this.room[next] || this.parted[next] || this.covered[next]) return false;
      low = Math.min(low, this.heights[next]!);
      high = Math.max(high, this.heights[next]!);
    }
    return high - low < level && this.heights[id]! > 0.3;
  }
  /** Why nobody lands at a sample, or nothing where they can. */
  refuses(id: number, top: number): Refusal | undefined {
    if (id < 0 || distance(this.place(id), this.centre) > edge - 8) return 'Past the edge';
    if (this.shut[id] === 2) return this.region.province.terrain === 'cinder' ? 'Open lava' : 'Open water';
    if (this.shut[id] === 1) return 'Mountainside';
    if (!this.room[id] || this.covered[id]) return 'No room to land';
    if (this.room[id] !== 2) return 'No way in';
    if (this.heights[id]! > top + above) return 'Too high';
    if (this.flat(id)) return undefined;
    const about = round.map(([i, j]) => this.step(id, i, j));
    if (about.some((next) => this.shut[next] === 1)) return 'Mountainside';
    return about.some((next) => !this.shut[next] && (!this.room[next] || this.parted[next]))
      ? 'No room to land'
      : 'Uneven ground';
  }
}

const capital = (word: string) => word[0]!.toUpperCase() + word.slice(1);
/** The region's own places within `far` metres of a point, by name, and how far from its middle each has room beside
 * it. */
function placesOf({ sites, landmarks, outskirts }: Region, centre: XZ, far: number) {
  const found: { name: string; at: XZ; from: number; to: number }[] = [];
  const add = (name: string, { x, z }: XZ, from: number, to: number) => {
    if (distance({ x, z }, centre) < far) found.push({ name, at: { x, z }, from, to });
  };
  for (const site of sites) add(orders[site.kind][0], site, 21, 44);
  for (const mark of landmarks) {
    if (mark.kind === 'platform') continue;
    if (!mark.city) {
      const lived = mark.kind === 'village' || mark.kind === 'overrun';
      add(landmarkNames[mark.kind], mark, lived ? 0 : mark.radius * 0.55, mark.radius + 14);
      continue;
    }
    const { plan, world } = mark.city;
    add('City plaza', world(plan.centre), 0, 40);
    for (const gate of plan.gates) add(`${capital(gate.name)} gate`, world(gate), 0, 24);
  }
  for (const yard of outskirts) add(yardNames[yard.kind], yard, 0, yard.radius);
  return found;
}

/** The 800 m circles of a region with the most ground to walk, of those with a place for every job, best first. */
export function circles(region: Region, r: () => number): XZ[] {
  const grain = 24,
    count = Math.floor(region.radius / grain),
    wide = 2 * count + 1,
    steep = footing(region),
    walks = new Uint8Array(wide * wide),
    limit = region.radius - radius;
  for (let id = 0; id < walks.length; id++) {
    const [x, z] = [((id % wide) - count) * grain, (Math.floor(id / wide) - count) * grain];
    walks[id] = Number(region.height(x, z) > 0.3 && !steep(x, z));
  }
  const found: { at: XZ; open: number; places: number }[] = [];
  for (let x = -limit; x <= limit; x += 48)
    for (let z = -limit; z <= limit; z += 48) {
      let [all, open] = [0, 0];
      const [i, j, far] = [x / grain, z / grain, radius / grain];
      for (let u = Math.ceil(i - far); u <= i + far; u++)
        for (let v = Math.ceil(j - far); v <= j + far; v++) {
          if (Math.hypot(u - i, v - j) > far) continue;
          all++;
          open += walks[(v + count) * wide + u + count] ?? 0;
        }
      found.push({ at: { x, z }, open: open / all, places: placesOf(region, { x, z }, edge - 40).length });
    }
  const enough = Math.min(5, Math.max(...found.map(({ places }) => places))),
    fit = found.filter(({ places }) => places >= enough),
    best = Math.max(...fit.map(({ open }) => open));
  // Any circle close to the best will do, so that one region holds more than one mission.
  const near = ({ open }: { open: number }) => Number(open > best * 0.92);
  return shuffled(fit, r)
    .sort((a, b) => near(b) - near(a) || (near(a) ? 0 : b.open - a.open))
    .map(({ at }) => at);
}

/** The mission `seed` makes of a region at a difficulty, 0 to 4. The same three always make the same one. */
export function planSortie(region: Region, seed: number, difficulty: number): SortiePlan {
  const r = random(seed ^ region.seed ^ (difficulty * 0x9e37) ^ 0x5a17),
    all = camped(difficulty);
  let fullest: SortiePlan | undefined;
  for (const centre of circles(region, r).slice(0, 12)) {
    const plan = fill(region, centre, difficulty, r);
    if (!plan || (fullest && camped(plan) <= camped(fullest))) continue;
    fullest = plan;
    if (camped(plan) === all) break;
  }
  if (!fullest) throw new Error(`No mission fits region ${region.seed}`);
  return fullest;
}
/** How many camps with nests a plan holds, or a difficulty asks for. */
const camped = (of: Pick<SortiePlan, 'camps'> | number) =>
  typeof of === 'number'
    ? 1 + held[of]![0] + held[of]![1] + held[of]![2]
    : of.camps.filter(({ size }) => size !== 'post').length;

/** A circle's ground with what stands on it, and all of it a squad could come down on, a few metres apart; nothing
 *  where too little of it can be walked. */
export function openGround(region: Region, centre: XZ) {
  const parts = partsWithin(region, (at) => distance(at, centre) < radius + 8),
    ground = new OpenGround(region, centre, parts);
  // Water or a cliff can part a circle: the mission's is the widest part of it.
  let [widest, most] = [-1, 0];
  for (let id = 0; id < ground.room.length; id++) {
    if (ground.room[id] !== 1) continue;
    const size = ground.flood(id, 1, 3);
    if (size > most) [widest, most] = [id, size];
  }
  for (let id = 0; id < ground.room.length; id++) if (ground.room[id] === 3) ground.room[id] = 1;
  if (most * pitch * pitch < 60_000) return undefined;
  ground.flood(widest, 1, 2);

  const stands: XZ[] = [];
  for (let j = 0; j < ground.side; j += 4)
    for (let i = 0; i < ground.side; i += 4) {
      const id = j * ground.side + i;
      if (ground.room[id] === 2 && distance(ground.place(id), centre) < edge - 24 && ground.flat(id))
        stands.push(ground.place(id));
    }
  return { parts, ground, stands };
}

/** The nearest of `stands` to a point, between `from` and `to` metres of it. */
export const beside = (stands: readonly XZ[], at: XZ, from: number, to: number) =>
  stands
    .filter((spot) => distance(spot, at) >= from - 4 && distance(spot, at) <= to)
    .reduce<XZ | undefined>((a, b) => (a && distance(a, at) <= distance(b, at) ? a : b), undefined);

/** Ground beside each of a circle's own places, no two of them close together. */
export function spotsOf(region: Region, centre: XZ, stands: readonly XZ[], r: () => number): Spot[] {
  const spots: Spot[] = [];
  const add = (name: string, at: XZ | undefined) => {
    if (at && spots.every((other) => distance(other, at) > 45)) spots.push({ name, ...at });
  };
  for (const { name, at, from, to } of shuffled(placesOf(region, centre, edge - 30), r))
    add(name, beside(stands, at, from, to));
  // Thin country takes stops beside its roads as well.
  for (const { x, z } of shuffled(
    region.roads.flatMap(({ line }) => line),
    r,
  )) {
    if (spots.length >= 7) break;
    if (distance({ x, z }, centre) < edge - 40 && spots.every((spot) => distance(spot, { x, z }) > 120))
      add('Roadside', beside(stands, { x, z }, 9, 24));
  }
  return spots;
}

function fill(region: Region, centre: XZ, difficulty: number, r: () => number): SortiePlan | undefined {
  const open = openGround(region, centre);
  if (!open) return undefined;
  const { parts, ground, stands } = open,
    spots = spotsOf(region, centre, stands, r);
  if (spots.length < 4) return undefined;

  // The way out stands off by itself: where the nearest other place is furthest.
  const alone = (spot: Spot) =>
      Math.min(...spots.filter((other) => other !== spot).map((other) => distance(other, spot))),
    exit = spots.reduce((a, b) => (alone(b) > alone(a) ? b : a)),
    [machine, cell, ...rest] = spots.filter((spot) => spot !== exit);
  // A cell goes to the nearest place that is a real walk away, never the pad they leave from.
  const far = (spot: XZ) => Math.abs(distance(spot, cell!) - 130),
    to = rest.reduce((a, b) => (far(b) < far(a) ? b : a));
  const work = [machine!, cell!, to];

  let camps: Camp[] = [],
    free: XZ[] = [];
  const camp = (size: CampSize): boolean => {
    const small = size === 'post',
      at = free.find(
        (spot) =>
          distance(spot, exit) > (small ? post : fromExit) &&
          work.every((other) => distance(spot, other) > (small ? post : fromJob)) &&
          camps.every((other) => distance(spot, other) > (small || other.size === 'post' ? post : between)),
      );
    if (!at) return false;
    const nests = nestsOf(ground, at, size, stands);
    if (nests.length < sizes.indexOf(size)) {
      free.splice(free.indexOf(at), 1);
      return camp(size);
    }
    camps.push({ size, nests, x: at.x, z: at.z });
    return true;
  };
  const [light, medium, heavy, posts] = held[difficulty]!;
  let fullest: Camp[] = [];
  for (let n = 0; n < tries && fullest.length < camped(difficulty); n++) {
    [camps, free] = [[], shuffled(stands, r)];
    // The one to be cleared comes first, while there is room for it: a harder mission's has more nests.
    if (!camp(difficulty > 1 ? 'heavy' : 'medium') && !camp('light')) return undefined;
    for (const [size, count] of [
      ['heavy', heavy],
      ['medium', medium],
      ['light', light],
    ] as const)
      for (let one = 0; one < count; one++) camp(size);
    if (camps.length > fullest.length) fullest = camps;
  }
  [camps, free] = [fullest, shuffled(stands, r)];
  // Supplies lie at the places no job is at, and every other post stands over some.
  const stores: XZ[] = [];
  const store = (at: XZ) => {
    const others = [...stores, ...camps.flatMap(({ nests }) => nests)];
    if (others.every((other) => distance(other, at) > crate)) stores.push(at);
  };
  for (const spot of rest) if (spot !== to && stores.length < caches - 2) store(spot);
  for (let n = 0; n < posts && camp('post'); n++) {
    const by = stores.length < caches && n % 2 === 0 ? beside(stands, camps.at(-1)!, 8, 12) : undefined;
    if (by) store(by);
  }
  const { x, z } = camps[0]!,
    // The first of the strongest that no job sends the squad to.
    best = camps.slice(1).reduce((one, other) => (campRadius[other.size] > campRadius[one.size] ? other : one)),
    things = [...spots, ...camps.flatMap(({ nests }) => nests), ...stores];
  // Somebody holds each place of the other two jobs from the start.
  const garrisons = work.map(({ x, z }): Camp => ({ size: 'post', nests: [], x, z }));
  const finds = strew([...camps, ...stores, ...spots], best, things, shuffled(stands, r), findsAt(difficulty), camps);
  return {
    ...{ region, parts, ground, centre, level: difficulty, camps: [...camps, ...garrisons], exit, caches: stores },
    finds,
    containers: searchPlaces(
      ground,
      parts,
      [...spots, ...camps, ...region.sites, ...region.outskirts],
      [...things, ...finds],
      region.seed ^ difficulty,
    ),
    jobs: [
      { task: 'machine', ...machine! },
      { task: 'nest', camp: 0, x, z },
      { task: 'carry', ...cell!, to },
    ],
  };
}

/** What there is to find: Alloy beside the places a squad has reason to go to, one at each as far as they go round,
 *  the Shards out where none do, and the first weapon beside the one that is `best` guarded. All of it is clear of the
 *  `things` there. `free` is the ground anyone can stand on, in no order. */
export function strew(
  places: readonly XZ[],
  best: XZ,
  things: readonly XZ[],
  free: readonly XZ[],
  count: ReturnType<typeof findsAt>,
  guarded: readonly XZ[] = places,
) {
  const finds: Find[] = [],
    clear = (at: XZ) => [...things, ...finds].every((other) => distance(other, at) > crate),
    lay = (kind: Find['kind'], at: XZ | undefined) => at && finds.push({ kind, count: pile[kind], x: at.x, z: at.z });
  const apart = (at: XZ) => Math.min(...[...places, ...finds].map((other) => distance(other, at)));
  for (let n = 0; n < count.shards; n++) {
    const gaps = free.map((at) => (clear(at) ? apart(at) : -1)),
      least = Math.max(0, lonely * Math.max(...gaps));
    lay(
      'shards',
      free.find((_at, i) => gaps[i]! >= least),
    );
  }
  const [from, to] = strewn;
  const beside = (by: XZ) =>
    free.find((at) => distance(at, by) > from && distance(at, by) < to && clear(at)) ?? free.find(clear);
  for (let n = 0; n < count.alloy; n++) lay('alloy', beside(places[n % places.length]!));
  // Keep the best-guarded find in place. Spread the other guns across other camps or contested posts.
  const guards = [
    best,
    ...guarded
      .slice(1)
      .filter((at) => at !== best)
      .reverse(),
  ];
  for (let n = 0; n < count.weapon; n++) lay('weapon', beside(guards[n % guards.length]!));
  return finds;
}

/** Where a camp's nests stand: as many as its size, each with room to walk round it. */
function nestsOf(ground: OpenGround, at: XZ, size: CampSize, stands: readonly XZ[]): XZ[] {
  const found: XZ[] = [],
    reach = campRadius[size] * 0.8;
  for (const { x, z } of stands) {
    if (found.length === sizes.indexOf(size)) break;
    if (distance({ x, z }, at) > reach || found.some((nest) => distance(nest, { x, z }) < 9)) continue;
    // Nobody is shut in by one: it stands a sample clear of the camp's middle.
    if (distance({ x, z }, at) > 4 && ground.room[ground.near({ x, z })] === 2) found.push({ x, z });
  }
  return found;
}

/** Where a squad comes down that asked for a point, and what moved it if it could not be there. */
export interface Drop extends XZ {
  readonly asked: XZ;
  readonly moved: number;
  readonly why?: Refusal;
  /** Metres to the nearest camp or post, and which of them it is. */
  readonly near: number;
  readonly camp: number;
}

/** The highest any of a mission's places is. */
const topOf = ({ ground, jobs, exit }: SortiePlan) =>
  Math.max(...[...jobs, exit].map((spot) => ground.heights[ground.near(spot)]!));

/** The nearest ground to a point that a squad can come down on. */
export function dropAt(plan: SortiePlan, asked: XZ): Drop {
  const { ground, camps } = plan,
    top = topOf(plan),
    why = ground.refuses(ground.near(asked), top);
  let [best, least] = [-1, Infinity];
  if (!why) best = ground.near(asked);
  else
    for (let id = 0; id < ground.room.length; id++) {
      if (ground.room[id] !== 2) continue;
      const far = distance(ground.place(id), asked);
      if (far < least && !ground.refuses(id, top)) [best, least] = [id, far];
    }
  // The plan's own places can all be landed on, so there is always one.
  const at = ground.place(best),
    gaps = camps.map((other) => distance(other, at)),
    near = Math.min(...gaps);
  return { ...at, asked, moved: distance(at, asked), ...(why && { why }), near, camp: gaps.indexOf(near) };
}

/** Where the map's marker starts: the quietest ground within a fair walk of a job. */
export function firstDrop(plan: SortiePlan): Drop {
  const { ground, jobs, exit, camps, centre } = plan,
    top = topOf(plan),
    near = (at: XZ, others: readonly XZ[]) => Math.min(...others.map((other) => distance(other, at)));
  let [best, most] = [centre, -Infinity];
  for (let j = 0; j < ground.side; j += 8)
    for (let i = 0; i < ground.side; i += 8) {
      const id = j * ground.side + i,
        at = ground.place(id);
      if (ground.room[id] !== 2) continue;
      const worth =
        Math.min(160, near(at, camps)) - Math.abs(near(at, jobs) - 60) * 0.3 + Math.min(200, distance(at, exit)) * 0.1;
      if (worth > most && !ground.refuses(id, top)) [best, most] = [at, worth];
    }
  return dropAt(plan, best);
}
