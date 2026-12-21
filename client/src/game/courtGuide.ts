import type { City } from '../gpu/raumData.ts';
import { envoyApproach } from '../gpu/districtAlley.ts';
import { LOOKOUT_REACH, onLookout } from '../gpu/courtLookout.ts';
import { avenues, courtBoundary } from '../gpu/districts.ts';

/** Sol Court's authored obstructions. The room still owns the commander's persistent location. */
export function clear(blocks: City['blocks'], x: number, z: number) {
  if (!courtBoundary(x, z)) return false;
  return !blocks.some((b) => {
    const alongX = x - b.x,
      alongZ = z - b.z;
    return (
      Math.abs(alongX * b.c - alongZ * b.s) < b.w / 2 + 0.34 && Math.abs(alongX * b.s + alongZ * b.c) < b.d / 2 + 0.34
    );
  });
}
// Room-scale coordinates, in metres. The four destination indices follow the faction entrances.
export interface CourtPoint {
  x: number;
  z: number;
}
export function wardAt(x: number, z: number) {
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
type Clear = (x: number, z: number) => boolean;
export interface Guidance {
  angle: number;
  distance: number;
  arrived: boolean;
}
/** Lazily bake a half-metre occupancy map from the same swept-body test as walking.
 *  A destination owns a reverse path tree, so walking off course needs no rebuild. */
export class CourtGuide {
  private readonly clear: Clear;
  private tiles?: Uint8Array;
  private readonly next = new Int32Array(count);
  private active = -1;
  private anchor: CourtPoint | undefined;
  private turn: CourtPoint | undefined;
  private tail = 0;
  constructor(clear: Clear) {
    this.clear = clear;
  }
  private prepare(goal: CourtPoint) {
    if (!this.tiles) {
      const map = new Uint8Array(count);
      for (let index = 0; index < count; index++) {
        const { x, z } = point(index);
        map[index] = Number(this.clear(x, z));
      }
      this.tiles = map;
    }
    const next = this.next,
      open = this.tiles;
    next.fill(-1);
    const start = cell(goal.x, goal.z);
    if (!open[start]) return;
    const queue = new Int32Array(count);
    queue[0] = start;
    next[start] = start;
    let end = 1;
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
    const steps = Math.ceil(distance(a, b) * 10);
    for (let j = 1; j <= steps; j++) {
      if (!this.clear(a.x + ((b.x - a.x) * j) / steps, a.z + ((b.z - a.z) * j) / steps)) return false;
    }
    return true;
  }
  private route(start: CourtPoint) {
    // A player can stand close enough to a corner that the rounded grid cell is inside the wall.
    let index = -1,
      best = Infinity;
    const seed = cell(start.x, start.z);
    for (let x = -3; x <= 3; x++)
      for (let z = -3; z <= 3; z++) {
        const candidate = seed + x + z * width;
        if ((this.next[candidate] ?? -1) < 0) continue;
        const spot = point(candidate),
          range = distance(start, spot);
        if (range < best && this.free(start, spot)) {
          best = range;
          index = candidate;
        }
      }
    if (index === -1) return [];
    const path = [start, point(index)];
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
  follow(player: CourtPoint & { yaw: number }, destination: number): Guidance | null {
    const goal = goals[destination];
    if (!goal || !Number.isFinite(player.x + player.z + player.yaw)) return null;
    if (destination !== this.active) {
      this.active = destination;
      this.prepare(goal);
      this.anchor = undefined;
    }
    if (distance(player, goal) < 1.15) return { angle: 0, distance: 0, arrived: true };
    if (!this.anchor || distance(player, this.anchor) > 0.16 || !this.turn || distance(player, this.turn) < 0.25) {
      const turns = this.route(player);
      this.anchor = { x: player.x, z: player.z };
      this.turn = turns[1];
      this.tail = 0;
      for (let i = 2; i < turns.length; i++) this.tail += distance(turns[i - 1]!, turns[i]!);
    }
    if (!this.turn) return null;
    const relative = Math.atan2(this.turn.x - player.x, player.z - this.turn.z) - player.yaw;
    return {
      angle: Math.atan2(Math.sin(relative), Math.cos(relative)),
      distance: this.tail + distance(player, this.turn),
      arrived: false,
    };
  }
}
