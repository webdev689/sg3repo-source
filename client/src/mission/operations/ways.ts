// The way on foot over a mission's open ground, for the wrist map and the compass. The rules steer nobody by it: it
// only tells a player where to go round a mountain. One field of distances is kept for each place asked for.
// shortcut: a wall blown open on the way is not taken as a way through, until players are led round one that is down.
import { distance, type XZ } from './land.ts';
import type { OpenGround } from './sortiePlan.ts';

export type Way = [x: number, z: number][];
const steps = [
  [1, 0, 5],
  [-1, 0, 5],
  [0, 1, 5],
  [0, -1, 5],
  [1, 1, 7],
  [1, -1, 7],
  [-1, 1, 7],
  [-1, -1, 7],
] as const;
/** Places kept at once: a mission's jobs, its cell on the move and its way out. */
const kept = 8;

export class Ways {
  private readonly ground: OpenGround;
  /** 2 wherever whoever goes there has room. */
  private readonly room: OpenGround['room'];
  private readonly fields = new Map<number, Int32Array>();
  /** The last way found to each place, and the sample it set out from. */
  private readonly last = new Map<number, { from: number; way: Way }>();

  constructor(ground: OpenGround, room = ground.room) {
    [this.ground, this.room] = [ground, room];
  }

  /** The corners of the way between two points, the last of them where it goes; straight there if there is no way. */
  between(from: XZ, to: XZ): Way {
    const [here, there] = [this.open(from), this.open(to)];
    const end: Way[number] = [to.x, to.z];
    if (here < 0 || there < 0) return [end];
    const known = this.last.get(there);
    if (known?.from === here) return [...known.way.slice(0, -1), end];
    const field = this.field(there);
    if (field[here]! < 0) return [end];
    const line = [here];
    for (let at = here; at !== there;) {
      let [next, least] = [-1, Infinity];
      for (const [i, j, cost] of steps) {
        const id = this.go(at, i, j);
        if (id >= 0 && field[id]! >= 0 && field[id]! + cost < least) [next, least] = [id, field[id]! + cost];
      }
      line.push((at = next));
    }
    // Only the corners: as far along the line as can be walked straight to, again and again.
    const way: Way = [];
    for (let at = 0; at < line.length - 1;) {
      let reach = at + 1;
      for (let step = 16; step; step >>= 1)
        while (reach + step < line.length && this.clear(line[at]!, line[reach + step]!)) reach += step;
      const { x, z } = this.ground.place(line[(at = reach)]!);
      way.push([x, z]);
    }
    way.splice(-1, 1, end);
    this.last.set(there, { from: here, way });
    return way;
  }

  /** The nearest sample to a point that can be walked on, within a few steps of it. */
  private open(at: XZ) {
    const { ground, room } = this,
      id = ground.near(at);
    if (id < 0 || room[id] === 2) return id;
    let [best, least] = [-1, Infinity];
    for (let j = -4; j <= 4; j++)
      for (let i = -4; i <= 4; i++) {
        const next = ground.step(id, i, j);
        if (next < 0 || room[next] !== 2) continue;
        const far = distance(ground.place(next), at);
        if (far < least) [best, least] = [next, far];
      }
    return best;
  }

  /** The sample a step away, or -1 where a body cannot go, or would have to squeeze past a corner. */
  private go(id: number, i: number, j: number) {
    const { ground, room } = this,
      next = ground.step(id, i, j),
      walks = (at: number) => at >= 0 && room[at] === 2;
    if (!walks(next) || !ground.clear(id, i, j)) return -1;
    return !i || !j || (walks(ground.step(id, i, 0)) && walks(ground.step(id, 0, j))) ? next : -1;
  }

  /** Whether a body can walk straight from one sample to another. */
  private clear(from: number, to: number) {
    const { ground } = this,
      [a, b] = [ground.place(from), ground.place(to)],
      parts = Math.ceil(distance(a, b) / 0.25),
      { side } = ground;
    let last = from;
    for (let n = 1; n <= parts; n++) {
      const at = ground.near({ x: a.x + ((b.x - a.x) * n) / parts, z: a.z + ((b.z - a.z) * n) / parts }),
        [i, j] = [(at % side) - (last % side), Math.floor(at / side) - Math.floor(last / side)];
      if ((i || j) && this.go(last, i, j) < 0) return false;
      last = at;
    }
    return true;
  }

  /** How far every sample is from one, in fifths of a step; -1 where there is no way. */
  private field(there: number) {
    const known = this.fields.get(there);
    if (known) return known;
    if (this.fields.size >= kept) {
      const [oldest] = this.fields.keys();
      this.fields.delete(oldest!);
      this.last.delete(oldest!);
    }
    const far = new Int32Array(this.ground.room.length).fill(-1),
      rings: number[][] = [[there]];
    far[there] = 0;
    for (let ring = 0; ring < rings.length; ring++)
      for (const id of rings[ring] ?? []) {
        if (far[id] !== ring) continue;
        for (const [i, j, cost] of steps) {
          const next = this.go(id, i, j);
          if (next < 0 || (far[next]! >= 0 && far[next]! <= ring + cost)) continue;
          far[next] = ring + cost;
          (rings[ring + cost] ??= []).push(next);
        }
      }
    this.fields.set(there, far);
    return far;
  }
}

export const length = (from: XZ, way: Way) =>
  way.reduce(({ x, z, far }, [u, v]) => ({ x: u, z: v, far: far + Math.hypot(u - x, v - z) }), {
    x: from.x,
    z: from.z,
    far: 0,
  }).far;
