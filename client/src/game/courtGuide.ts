import { counter, onAvenue, unionStop, unionmaster } from '../gpu/unionAvenue.ts';
import { terminalFace } from './courtUse.ts';
import { terminals } from '../gpu/courtMonument.ts';
import type { View } from '../gpu/raumPath.ts';
import type { City } from '../gpu/raumData.ts';
import { envoyApproach } from '../gpu/districtAlley.ts';
import { LOOKOUT_REACH, onLookout } from '../gpu/courtLookout.ts';
import { avenues, courtBoundary } from '../gpu/districts.ts';
import { envoyIndex } from '../platform/envoys.ts';
import { messTarget, galleryTarget, memorialTarget, unionTarget } from './courtDirectory.ts';

type Block = City['blocks'][number];
const shoulder = 0.34;

/** The same round body walks the court and tests a sweep for the guide.
 * Resolve each corner from the nearest point on the actual turned box. */
function overlaps(b: Block, x: number, z: number, halfX = 0, halfZ = 0) {
  const alongX = x - b.x,
    alongZ = z - b.z,
    width = b.w / 2,
    depth = b.d / 2,
    across = Math.abs(alongX * b.c - alongZ * b.s) - width - Math.abs(halfX * b.c) - Math.abs(halfZ * b.s),
    down = Math.abs(alongX * b.s + alongZ * b.c) - depth - Math.abs(halfX * b.s) - Math.abs(halfZ * b.c);
  if (across >= shoulder || down >= shoulder) return false;
  if (across > 0 && down > 0 && across * across + down * down >= shoulder * shoulder) return false;
  if (!halfX && !halfZ) return true;
  // A diagonal wall can touch the projected step without crossing its path.
  return (
    Math.abs(alongX) < width * Math.abs(b.c) + depth * Math.abs(b.s) + shoulder + Math.abs(halfX) &&
    Math.abs(alongZ) < width * Math.abs(b.s) + depth * Math.abs(b.c) + shoulder + Math.abs(halfZ)
  );
}

/** Sol Court's authored obstructions. The room still owns the commander's persistent location. */
export function clear(blocks: City['blocks'], x: number, z: number, halfX = 0, halfZ = 0) {
  if (!courtBoundary(x, z)) return false;
  if (
    (halfX || halfZ) &&
    (!courtBoundary(x - halfX, z - halfZ) ||
      !courtBoundary(x - halfX, z + halfZ) ||
      !courtBoundary(x + halfX, z - halfZ) ||
      !courtBoundary(x + halfX, z + halfZ))
  )
    return false;
  return !blocks.some((b) => overlaps(b, x, z, halfX, halfZ));
}

/** One substep of at most 8.5 cm. Carry the tangent of a glancing step
 * along a counter, even when the stick points straight up a world axis. */
export function courtStep(blocks: City['blocks'], player: CourtPoint, stepX: number, stepZ: number) {
  if (!stepX && !stepZ) return;
  const x = player.x + stepX,
    z = player.z + stepZ;
  const b = blocks.find((box) => overlaps(box, x, z));
  if (!b && courtBoundary(x, z)) {
    player.x = x;
    player.z = z;
    return;
  }
  if (b) {
    const localX = (player.x - b.x) * b.c - (player.z - b.z) * b.s,
      localZ = (player.x - b.x) * b.s + (player.z - b.z) * b.c;
    const gapX = localX - Math.max(-b.w / 2, Math.min(b.w / 2, localX)),
      gapZ = localZ - Math.max(-b.d / 2, Math.min(b.d / 2, localZ));
    const normalX = gapX * b.c + gapZ * b.s,
      normalZ = gapZ * b.c - gapX * b.s;
    const into = stepX * normalX + stepZ * normalZ;
    if (into < 0) {
      const scale = into / (normalX * normalX + normalZ * normalZ);
      const slideX = x - normalX * scale,
        slideZ = z - normalZ * scale;
      if (Math.abs(slideX - player.x) + Math.abs(slideZ - player.z) < 1e-9) return;
      if (clear(blocks, slideX, slideZ)) {
        player.x = slideX;
        player.z = slideZ;
        return;
      }
    }
  }
  // At the shore or a meeting of two walls, keep only a clear component.
  if (clear(blocks, x, player.z)) player.x = x;
  if (clear(blocks, player.x, z)) player.z = z;
}
// Room-scale coordinates, in metres. The four destination indices follow the faction entrances.
export interface CourtPoint {
  x: number;
  z: number;
}
export function wardAt(x: number, z: number) {
  if (onAvenue(x, z)) return unionTarget;
  if (z <= -74 && Math.abs(x) > 9.5) return x < 0 ? messTarget : galleryTarget;
  if (z < -25.11 && onLookout(x, z)) return 5;
  return Math.abs(z) < 24.5 || (Math.abs(z) < 25.2 && Math.abs(Math.abs(x) - 15.5) > 3)
    ? 4
    : (z < 0 ? 0 : 2) + (x > 0 ? 1 : 0);
}
export const goals: readonly CourtPoint[] = [
  ...Array.from(avenues.keys(), envoyApproach),
  { x: 0, z: 8 },
  { x: 0, z: 2 - LOOKOUT_REACH },
];
const width = 109,
  north = 2 * (LOOKOUT_REACH + 2),
  rows = north + 147,
  count = width * rows;
const cell = (x: number, z: number) => Math.round(x * 2) + 54 + (Math.round(z * 2) + north) * width;
const point = (index: number) => ({ x: ((index % width) - 54) * 0.5, z: (Math.floor(index / width) - north) * 0.5 });
const distance = (a: CourtPoint, b: CourtPoint) => Math.hypot(a.x - b.x, a.z - b.z);
type Clear = (x: number, z: number, halfX?: number, halfZ?: number) => boolean;
interface Stop {
  goal: CourtPoint;
  speaker?: CourtPoint;
  approaches?: readonly CourtPoint[];
}
const landmarks: readonly Stop[] = goals.map((goal) => ({ goal }));

/** Bind the guide after the workshops have moved to their playable positions.
 * The first pose faces the public side of a desk, as in the conversation camera. */
export function cityGuide(city: Pick<City, 'blocks' | 'people'>): CourtGuide {
  // Bucket static walls by half-metre row once. Half the sum of the sides
  // bounds every rotation; 1 m also covers body, sweep and row rounding.
  const walls = Array.from({ length: rows }, (_empty, row) =>
    city.blocks.filter((b) => Math.abs((row - north) / 2 - b.z) <= (b.w + b.d) / 2 + 1),
  );
  const walkable: Clear = (x, z, halfX, halfZ) =>
    clear(walls[Math.round(2 * z) + north] ?? city.blocks, x, z, halfX, halfZ);
  const stops = landmarks.slice();
  if (city.people.some((person) => person.id === unionmaster) && walkable(unionStop.x, unionStop.z))
    stops[unionTarget] = { goal: unionStop, speaker: counter };
  for (const person of city.people) {
    const index = envoyIndex(person.id);
    const pose = person.track[0];
    if (index < 0 || !pose) continue;
    const [x, z, heading] = pose;
    if (!Number.isFinite(x + z + heading) || !courtBoundary(x, z)) continue;
    const goal = goals[index]!;
    if (walkable(goal.x, goal.z)) stops[index] = { goal, speaker: { x, z } };
  }
  for (const [index, x, z] of [
    [messTarget, -21.5, -76.5],
    [galleryTarget, 22, -76.5],
  ] as const)
    if (walkable(x, z)) stops[index] = { goal: { x, z } };
  // Seed one reverse path tree from all eight stations. A visitor from the north
  // gallery can use the nearest open face without crossing the square first.
  const approaches = terminals.map(({ nx, nz }) => point(cell(nx * 7, nz * 7))).filter(({ x, z }) => walkable(x, z));
  if (approaches.length) stops[memorialTarget] = { goal: approaches[0]!, approaches };
  return new CourtGuide(walkable, stops);
}

function bearing(player: CourtPoint & { yaw: number }, target: CourtPoint) {
  const relative = Math.atan2(target.x - player.x, player.z - target.z) - player.yaw;
  return Math.atan2(Math.sin(relative), Math.cos(relative));
}

export interface Guidance {
  angle: number;
  distance: number;
  arrived: boolean;
  turn?: boolean;
}
/** Lazily bake a half-metre occupancy map from the same swept-body test as walking.
 *  A destination owns a reverse path tree, so walking off course needs no rebuild. */
export class CourtGuide {
  private readonly clear: Clear;
  private readonly stops: readonly Stop[];
  private tiles?: Uint8Array;
  private readonly next = new Int32Array(count);
  private active = -1;
  private anchor: CourtPoint | undefined;
  private turn: CourtPoint | undefined;
  private tail = 0;
  constructor(clear: Clear, stops: readonly Stop[] = landmarks) {
    this.clear = clear;
    this.stops = stops;
  }
  goal(index: number): Readonly<CourtPoint> | undefined {
    return this.stops[index]?.goal;
  }
  private occupancy() {
    if (!this.tiles) {
      const map = new Uint8Array(count);
      for (let index = 0; index < count; index++) {
        const { x, z } = point(index);
        map[index] = Number(this.clear(x, z));
      }
      this.tiles = map;
    }
    return this.tiles;
  }
  private prepare(goals: readonly CourtPoint[]) {
    const next = this.next,
      open = this.occupancy();
    next.fill(-1);
    const queue = new Int32Array(count);
    let end = 0;
    for (const goal of goals) {
      const start = cell(goal.x, goal.z);
      if (!open[start]) continue;
      next[start] = start;
      queue[end++] = start;
    }
    for (let read = 0; read < end; read++) {
      const here = queue[read]!;
      for (const step of [1, -1, width, -width]) {
        const candidate = here + step;
        if (!open[candidate] || next[candidate] !== -1) continue;
        next[candidate] = here;
        queue[end++] = candidate;
      }
    }
  }
  private free(a: CourtPoint, b: CourtPoint) {
    // Walking uses steps of at most 8.5 cm. Overlap the
    // swept boxes by 10 cm so a stride across a sample boundary also fits.
    const steps = Math.max(2, Math.floor(distance(a, b) * 10));
    const stepX = (b.x - a.x) / steps,
      stepZ = (b.z - a.z) / steps;
    for (let j = 1; j < steps; j++) {
      if (!this.clear(a.x + stepX * j, a.z + stepZ * j, stepX, stepZ)) return false;
    }
    return true;
  }
  /** A 74 cm service gap in the Casting House leaves 6 cm after shoulder
   * clearance, between two rows of the district grid. When there is no
   * clear line back to that grid, walk a local quarter-metre patch to it.
   * Every edge sweeps the full body, even across a thin partition. */
  private aisle(start: CourtPoint) {
    const radius = 32,
      side = radius * 2 + 1,
      west = Math.round(start.x * 4) - radius,
      top = Math.round(start.z * 4) - radius;
    const spot = (id: number) => ({ x: (west + (id % side)) / 4, z: (top + Math.floor(id / side)) / 4 });
    const parent = new Int32Array(side * side).fill(-1);
    const queue: number[] = [];
    for (let i = radius - 1; i <= radius + 1; i++)
      for (let j = radius - 1; j <= radius + 1; j++) {
        const id = j * side + i;
        if (!this.free(start, spot(id))) continue;
        parent[id] = id;
        queue.push(id);
      }
    for (let read = 0; read < queue.length; read++) {
      const here = queue[read]!;
      const { x, z } = spot(here);
      const join = cell(x, z);
      if (Number.isInteger(x * 2) && Number.isInteger(z * 2) && this.next[join]! >= 0) {
        const steps = [];
        for (let id = here; ; id = parent[id]!) {
          steps.push(spot(id));
          if (parent[id] === id) break;
        }
        return { join, steps: steps.reverse() };
      }
      for (const step of [1, -1, side, -side]) {
        const id = here + step;
        if (parent[id] !== -1) continue;
        const next = spot(id);
        const halfX = (next.x - x) / 2,
          halfZ = (next.z - z) / 2;
        if (Math.abs(halfX) > 0.125 || !this.clear(x + halfX, z + halfZ, halfX, halfZ)) continue;
        parent[id] = here;
        queue.push(id);
      }
    }
    return undefined;
  }
  private route(start: CourtPoint) {
    // Search outwards. The closest grid cell can sit inside a wall, and
    // some narrow workshop aisles open onto the connected grid several metres away.
    let index = -1,
      best = Infinity;
    const seed = cell(start.x, start.z);
    for (let ring = 0; ring <= 8 && ring * 0.5 - 0.25 < best; ring++)
      for (let x = -ring; x <= ring; x++)
        for (let z = -ring; z <= ring; z++) {
          if (Math.max(Math.abs(x), Math.abs(z)) !== ring) continue;
          const candidate = seed + x + z * width;
          if ((this.next[candidate] ?? -1) < 0) continue;
          const spot = point(candidate),
            range = distance(start, spot);
          if (range < best && this.free(start, spot)) {
            best = range;
            index = candidate;
          }
        }
    const path = [start];
    if (index === -1) {
      const aisle = this.aisle(start);
      if (!aisle) return [];
      path.push(...aisle.steps);
      index = aisle.join;
    } else path.push(point(index));
    let prior = 0;
    while (this.next[index] !== index) {
      const step = this.next[index]! - index;
      index += step;
      if (step === prior) path.pop();
      path.push(point(index));
      prior = step;
    }
    // Shorten the grid path only where a body can travel the entire diagonal.
    const turns = [start];
    for (let from = 0; from < path.length - 1;) {
      let to = path.length - 1;
      while (to > from + 1 && !this.free(path[from]!, path[to]!)) to--;
      turns.push(path[to]!);
      from = to;
    }
    return turns;
  }
  /** The open half-metre tile nearest `from` that a body there can step to. */
  private tile(from: CourtPoint) {
    const open = this.occupancy(),
      here = cell(from.x, from.z);
    let [best, range] = [from, Infinity];
    for (let x = -2; x <= 2; x++)
      for (let z = -2; z <= 2; z++) {
        const spot = point(here + x + z * width),
          away = distance(from, spot);
        if (open[here + x + z * width] && away < range && this.free(from, spot)) [best, range] = [spot, away];
      }
    return best;
  }
  /** One reverse tree from `origin` serves every walk that sets off there. Use a separate guide so these lookups never
   * change the player's active destination, cursor or last corner. */
  pathsFrom(origin: CourtPoint) {
    const guide = new CourtGuide(this.clear, this.stops);
    guide.tiles = this.occupancy();
    guide.prepare([this.tile(origin)]);
    return (goal: CourtPoint, start?: CourtPoint): CourtPoint[] => {
      if (!this.clear(goal.x, goal.z)) return [];
      const path = guide.route(goal);
      // The player's local step handles narrow obstacles. Visitors sample whole segments, so verify even the short
      // edges between neighbouring grid centres, and in the route's own direction: grazing a rail can fail in reverse.
      for (let i = 1; i < path.length; i++) if (!this.free(path[i - 1]!, path[i]!)) return [];
      path.reverse();
      // Leave each landing mark in its own lane where the first corner is reachable. Otherwise
      // go by the tree root. Validate both alternatives with the same sweep used on the street.
      if (start && path.length) {
        if (!this.clear(start.x, start.z)) return [];
        if (path[1] && this.free(start, path[1])) path[0] = start;
        else if (this.free(start, path[0]!)) path.unshift(start);
        else return [];
      }
      return path;
    };
  }
  // Moving along an already swept segment cannot change its remaining turns.
  // Replan at the corner, off course, or as soon as a side step loses clearance.
  private onRoute(player: CourtPoint) {
    const a = this.anchor,
      b = this.turn;
    if (!a || !b || distance(player, b) < 0.25) return false;
    const x = player.x - a.x,
      z = player.z - a.z;
    const deltaX = b.x - a.x,
      deltaZ = b.z - a.z;
    const along = x * deltaX + z * deltaZ;
    const span = deltaX * deltaX + deltaZ * deltaZ;
    if (!span || along < 0 || along > span) return false;
    const deviation = Math.abs(x * deltaZ - z * deltaX) / Math.sqrt(span);
    if (deviation < 0.00001) return true;
    return deviation <= 0.16 && this.free(player, b);
  }
  follow(player: CourtPoint & { yaw: number }, destination: number, view?: View): Guidance | null {
    const goal = this.goal(destination);
    if (!goal || !Number.isFinite(player.x + player.z + player.yaw)) return null;
    const speaker = this.stops[destination]?.speaker;
    // Any terminal completes this route, even if the visitor picked the reverse approach.
    if (destination === memorialTarget) {
      const panel = terminalFace(player, view);
      if (panel)
        return { angle: panel.aimed ? 0 : bearing(player, panel), distance: 0, arrived: true, turn: !panel.aimed };
    }
    if (distance(player, goal) < 1.15 && this.free(player, goal)) {
      return { angle: speaker ? bearing(player, speaker) : 0, distance: 0, arrived: true };
    }
    if (destination !== this.active) {
      this.active = destination;
      this.prepare(this.stops[destination]?.approaches ?? [goal]);
      this.anchor = undefined;
    }
    if (!this.onRoute(player)) {
      const turns = this.route(player);
      this.anchor = { x: player.x, z: player.z };
      this.turn = turns[1];
      this.tail = 0;
      for (let i = 2; i < turns.length; i++) this.tail += distance(turns[i - 1]!, turns[i]!);
    }
    if (!this.turn) return null;
    return {
      angle: bearing(player, this.turn),
      distance: this.tail + distance(player, this.turn),
      arrived: false,
    };
  }
}
