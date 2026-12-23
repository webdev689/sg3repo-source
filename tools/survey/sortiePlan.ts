// The mission prototype's plan: a circle of a region, with its jobs, its extras, its way out and where the squad lands,
// from a seed. A stand-in until the owner says what the jobs are: nothing here ships with the game.
import type { Stand } from './holdPlan.ts';
import { fieldParts, type FieldPart } from '../../client/src/mission/operations/fieldDamage.ts';
import { footing, pace } from '../../client/src/mission/operations/footing.ts';
import { distance, random, type XZ } from '../../client/src/mission/operations/land.ts';
import { orders } from '../../client/src/mission/operations/provinces.ts';
import { landmarkNames, type Region } from '../../client/src/mission/operations/regions.ts';

export type Eye = XZ & { y: number };
/** Three shapes a job can take: run a machine and hold beside it, clear a nest, or carry a cell to another place. */
export type JobKind = 'machine' | 'nest' | 'carry';
export interface Spot extends XZ {
  name: string;
}
export interface Job extends Spot {
  kind: JobKind;
  /** Where a carried cell goes. */
  to?: Spot;
}
export interface Plan {
  seed: number;
  centre: XZ;
  radius: number;
  landing: XZ;
  jobs: Job[];
  extras: Spot[];
  exit: Spot;
  ground: Ground;
  /** The cells a soldier can reach from the landing. */
  reach: Flow;
  /** What a hold is held with, where the mission is one. */
  hold?: Stand;
}
/** The way a soldier faces who has just landed: toward the jobs, or out from what is to be held. */
export function facing({ landing, centre, hold }: Plan) {
  const [x, z] = [centre.x - landing.x, centre.z - landing.z];
  return hold ? Math.atan2(-x, z) : Math.atan2(x, -z);
}
export const cell = pace;
/** How wide a mission is, in metres. */
export const across = 800;
const wade = -0.5,
  bucket = 16;

/** What a body meets in a region: its mountains, its water and the walls that stand when a mission starts. */
export class Ground {
  readonly region: Region;
  readonly steep: (x: number, z: number) => boolean;
  private readonly walls = new Map<string, FieldPart[]>();
  private readonly walks = new Map<number, boolean>();

  constructor(region: Region) {
    this.region = region;
    this.steep = footing(region);
    for (const part of fieldParts(region)) {
      const far = Math.hypot(part.w, part.d) / 2 + 1,
        at = (v: number) => Math.floor(v / bucket);
      for (let i = at(part.x - far); i <= at(part.x + far); i++)
        for (let j = at(part.z - far); j <= at(part.z + far); j++) {
          const key = i + '/' + j,
            held = this.walls.get(key);
          if (held) held.push(part);
          else this.walls.set(key, [part]);
        }
    }
  }
  floor = (x: number, z: number) => Math.max(0, this.region.height(x, z));
  /** Whether a wall stands within `r` of a point, over the heights from `low` to `high`. */
  private meets(x: number, z: number, r: number, low: number, high: number) {
    const near = this.walls.get(Math.floor(x / bucket) + '/' + Math.floor(z / bucket));
    return !!near?.some((part) => {
      if (part.y + part.h / 2 <= low || part.y - part.h / 2 >= high) return false;
      const [dx, dz, cos, sin] = [x - part.x, z - part.z, Math.cos(part.yaw), Math.sin(part.yaw)],
        along = Math.max(0, Math.abs(dx * cos - dz * sin) - part.w / 2),
        deep = Math.max(0, Math.abs(dx * sin + dz * cos) - part.d / 2);
      return along * along + deep * deep < r * r;
    });
  }
  /** Whether a body of radius `r` cannot stand here: a wall, a mountainside, or water over its knees. */
  blocked(x: number, z: number, r = 0.38) {
    const y = this.region.height(x, z);
    return y < wade || this.steep(x, z) || this.meets(x, z, r, y + 0.35, y + 1.7);
  }
  /** Whether the ground is level for three metres round a point. */
  level(at: XZ) {
    const y = this.region.height(at.x, at.z);
    return (
      y > 0.4 &&
      around.every(([i, j]) => {
        const [x, z] = [at.x + i * 3, at.z + j * 3];
        return !this.blocked(x, z, 0.6) && Math.abs(this.region.height(x, z) - y) < 1.1;
      })
    );
  }
  /** Whether a squad can land here: level ground with no mountainside within 16 m, and no higher than the mission's own
   * places, so never on top of a mountain. */
  lands(at: XZ, places: XZ[]) {
    if (this.floor(at.x, at.z) > Math.max(...places.map(({ x, z }) => this.floor(x, z))) + 5) return false;
    for (let k = 0; k < 16; k++)
      for (const r of [8, 16])
        if (this.steep(at.x + r * Math.sin((k * Math.PI) / 8), at.z + r * Math.cos((k * Math.PI) / 8))) return false;
    return this.level(at);
  }
  /** Whether nothing stands between two eyes. */
  clear(a: Eye, b: Eye) {
    const steps = Math.ceil(Math.hypot(b.x - a.x, b.y - a.y, b.z - a.z) / 0.6);
    for (let i = 1; i < steps; i++) {
      const t = i / steps,
        [x, y, z] = [a.x + (b.x - a.x) * t, a.y + (b.y - a.y) * t, a.z + (b.z - a.z) * t];
      if (this.floor(x, z) > y || this.meets(x, z, 0.05, y, y)) return false;
    }
    return true;
  }
  /** Whether a body can walk straight from one point to another. */
  straight(a: XZ, b: XZ) {
    const steps = Math.ceil(distance(a, b));
    for (let i = 1; i <= steps; i++)
      if (this.blocked(a.x + ((b.x - a.x) * i) / steps, a.z + ((b.z - a.z) * i) / steps, 0.5)) return false;
    return true;
  }
  /** Whether the grid's cell has room for a body to pass. Worked out once. */
  open(i: number, j: number) {
    const key = i * 4096 + j;
    let open = this.walks.get(key);
    if (open === undefined) this.walks.set(key, (open = !this.blocked(i * cell, j * cell, 0.9)));
    return open;
  }
}

/** The way to one point from every cell within `reach` of it, by steps of the grid. */
export class Flow {
  private readonly steps: Int32Array;
  private readonly wide: number;
  private readonly from: [number, number];
  private readonly half: number;
  readonly target: XZ;

  constructor(ground: Ground, target: XZ, reach: number, within = (_x: number, _z: number) => true) {
    this.target = target;
    this.half = Math.ceil(reach / cell);
    this.wide = this.half * 2 + 1;
    this.steps = new Int32Array(this.wide * this.wide).fill(-1);
    this.from = [Math.round(target.x / cell), Math.round(target.z / cell)];
    const queue = [this.half * this.wide + this.half];
    this.steps[queue[0]!] = 0;
    for (const at of queue) {
      const [i, j] = [at % this.wide, Math.floor(at / this.wide)],
        [x, z] = this.place(i, j),
        y = ground.region.height(x, z);
      for (const [di, dj] of around) {
        const [a, b] = [i + di, j + dj],
          next = b * this.wide + a;
        if (a < 0 || b < 0 || a >= this.wide || b >= this.wide || this.steps[next]! >= 0) continue;
        const [u, v] = this.place(a, b);
        if (!within(u, v) || !ground.open(u / cell, v / cell)) continue;
        if (Math.abs(ground.region.height(u, v) - y) > cell * 0.9) continue;
        this.steps[next] = this.steps[at]! + 1;
        queue.push(next);
      }
    }
  }
  private place(i: number, j: number): [number, number] {
    return [(this.from[0] + i - this.half) * cell, (this.from[1] + j - this.half) * cell];
  }
  /** The steps from a point to the target, or -1. */
  far(x: number, z: number) {
    const [i, j] = [Math.round(x / cell) - this.from[0] + this.half, Math.round(z / cell) - this.from[1] + this.half];
    return i < 0 || j < 0 || i >= this.wide || j >= this.wide ? -1 : this.steps[j * this.wide + i]!;
  }
  /** The next cell on the way, or nothing where there is none. */
  next(x: number, z: number): XZ | undefined {
    const here = this.far(x, z);
    if (here >= 0 && here < 2) return this.target;
    let best: XZ | undefined,
      least = here < 0 ? Infinity : here;
    for (const di of [-1, 0, 1])
      for (const dj of [-1, 0, 1]) {
        const at = { x: (Math.round(x / cell) + di) * cell, z: (Math.round(z / cell) + dj) * cell },
          far = this.far(at.x, at.z);
        // Never cut the corner of a wall.
        if (di && dj && (this.far(at.x, z) < 0 || this.far(x, at.z) < 0)) continue;
        if (far >= 0 && far < least) [best, least] = [at, far];
      }
    return best;
  }
}
const around = [
  [1, 0],
  [-1, 0],
  [0, 1],
  [0, -1],
] as const;

/** Level, open ground nearest to `from` metres out from a point, and no further than `to`. */
export function stand(ground: Ground, at: XZ, from: number, to: number, land?: Flow): XZ | undefined {
  for (let r = from; r <= to; r += 3)
    for (let k = 0; k < 12; k++) {
      const spot = { x: at.x + r * Math.sin((k * Math.PI) / 6), z: at.z + r * Math.cos((k * Math.PI) / 6) };
      if (ground.level(spot) && (!land || land.far(spot.x, spot.z) >= 0)) return spot;
      if (!r) break;
    }
  return undefined;
}

const capital = (word: string) => word[0]!.toUpperCase() + word.slice(1);
/** The places of a region a job can be at, each with ground beside it to stand on. */
export function spotsOf(ground: Ground): Spot[] {
  const { sites, landmarks, outskirts } = ground.region,
    found: Spot[] = [];
  const add = (name: string, at: XZ, from: number, to: number) => {
    const spot = stand(ground, at, from, to);
    if (spot && found.every((other) => distance(other, spot) > 45)) found.push({ name, ...spot });
  };
  for (const site of sites) add(orders[site.kind][0], site, 21, 42);
  for (const mark of landmarks) {
    if (mark.kind === 'platform') continue;
    if (!mark.city) {
      const lived = mark.kind === 'village' || mark.kind === 'overrun';
      add(landmarkNames[mark.kind], mark, lived ? 0 : mark.radius * 0.55, mark.radius + 12);
      continue;
    }
    const { plan, world } = mark.city;
    add('City plaza', world(plan.centre), 0, 40);
    for (const gate of plan.gates) add(`${capital(gate.name)} gate`, world(gate), 0, 24);
  }
  for (const yard of outskirts) add(`${capital(yard.kind)} yard`, yard, 0, yard.radius);
  return found;
}

export function shuffled<T>(from: readonly T[], r: () => number): T[] {
  const deck = from.map((item) => [r(), item] as const);
  return deck.sort((a, b) => a[0] - b[0]).map(([, item]) => item);
}

/** A mission. The same region and seed always make the same one. */
export function planSortie(ground: Ground, seed: number, spots = spotsOf(ground)): Plan {
  const { region } = ground,
    radius = across / 2,
    r = random(seed ^ region.seed ^ 0x5a17),
    edge = region.radius - radius - 8;
  const inside = (centre: XZ) => spots.filter((spot) => distance(spot, centre) < radius - 30);
  // Every circle that holds a job at each of several places, the fullest first, in an order the seed shuffles.
  const circles: { centre: XZ; count: number }[] = [];
  for (let x = -edge; x <= edge; x += 40)
    for (let z = -edge; z <= edge; z += 40) circles.push({ centre: { x, z }, count: inside({ x, z }).length });
  const full = shuffled(
    circles.filter(({ count }) => count),
    r,
  ).sort((a, b) => Math.min(5, b.count) - Math.min(5, a.count));
  for (const { centre } of full.slice(0, 240)) {
    const within = (x: number, z: number) => Math.hypot(x - centre.x, z - centre.z) < radius - 4,
      held = inside(centre),
      joined = (land: Flow) => held.filter((spot) => land.far(spot.x, spot.z) >= 0);
    // Water or a cliff can part a circle: the side with the most places is the mission's.
    const land = held
        .slice(0, 3)
        .map((spot) => new Flow(ground, spot, across, within))
        .reduce((a, b) => (joined(b).length > joined(a).length ? b : a)),
      here = joined(land);
    // A thin circle takes stops beside its roads as well.
    for (const { x, z } of shuffled(
      region.roads.flatMap(({ line }) => line),
      r,
    )) {
      if (here.length >= 6) break;
      if (distance({ x, z }, centre) > radius - 30) continue;
      if (here.some((spot) => distance(spot, { x, z }) < radius * 0.35)) continue;
      const spot = stand(ground, { x, z }, 9, 18);
      if (spot && land.far(spot.x, spot.z) >= 0) here.push({ name: 'Roadside stop', ...spot });
    }
    if (here.length < 5) continue;
    const landing = shore(ground, land, here, centre, radius);
    if (!landing) continue;
    const exit = here.reduce((a, b) => (distance(b, landing) > distance(a, landing) ? b : a)),
      rest = shuffled(
        here.filter((spot) => spot !== exit),
        r,
      );
    const kinds = shuffled<JobKind>(['machine', 'nest', 'carry'], r),
      jobs = kinds.map((kind, i): Job => ({ ...rest[i]!, kind }));
    const cargo = jobs.find(({ kind }) => kind === 'carry')!;
    // The cell goes to the nearest place that is a real walk away.
    cargo.to = [...here]
      .filter((spot) => distance(spot, cargo) > 60)
      .sort((a, b) => distance(a, cargo) - distance(b, cargo))[0]!;
    return { seed, centre, radius, landing, jobs, extras: rest.slice(3, 5), exit, ground, reach: land };
  }
  throw new Error(`No mission fits region ${region.seed}`);
}
/** Landing ground by the circle's edge, as far as can be from every place. */
function shore(ground: Ground, land: Flow, spots: Spot[], centre: XZ, radius: number): XZ | undefined {
  let best: XZ | undefined,
    most = 40;
  for (const out of [18, 40, 70, 110])
    for (let k = 0; k < 48; k++) {
      const [sin, cos] = [Math.sin((k * Math.PI) / 24), Math.cos((k * Math.PI) / 24)],
        at = { x: centre.x + (radius - out) * sin, z: centre.z + (radius - out) * cos };
      const near = Math.min(...spots.map((spot) => distance(spot, at)));
      if (near > most && land.far(at.x, at.z) >= 0 && ground.lands(at, spots)) [best, most] = [at, near];
    }
  return best;
}
/** The plan with the squad landing where it was asked to, or on the nearest ground that will do. */
export function landAt(plan: Plan, at: XZ): Plan {
  const places = [...plan.jobs, ...plan.extras, plan.exit];
  for (let r = 0; r < plan.radius; r += 4)
    for (let k = 0; k < (r ? 24 : 1); k++) {
      const landing = { x: at.x + r * Math.sin((k * Math.PI) / 12), z: at.z + r * Math.cos((k * Math.PI) / 12) };
      if (plan.reach.far(landing.x, landing.z) >= 0 && plan.ground.lands(landing, places)) return { ...plan, landing };
    }
  return plan;
}
