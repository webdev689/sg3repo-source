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
/** Places kept at once: a mission's jobs, the cell's cradle, a camp's nests and the way out. */
const kept = 9;
/** What is known of the ways to a place, which spreads out from it: how far each sample is, and those next in turn. */
interface Flood {
  readonly far: Int32Array;
  readonly rings: number[][];
  ring: number;
}

export class Ways {
  private readonly ground: OpenGround;
  /** 2 wherever whoever goes there has room. */
  private readonly room: OpenGround['room'];
  private readonly floods = new Map<number, Flood>();
  /** The last way found to each place, and the sample it set out from. */
  private readonly last = new Map<number, { from: number; way: Way }>();

  constructor(ground: OpenGround, room = ground.room) {
    [this.ground, this.room] = [ground, room];
  }

  /** The corners of the way between two points, the last of them where it goes; straight there if there is no way, or
   *  none is found yet: a place is looked for over so many samples of the ground at a time, `most`. */
  between(from: XZ, to: XZ, most = Infinity): Way {
    const [here, there] = [this.open(from), this.open(to)];
    const end: Way[number] = [to.x, to.z];
    if (here < 0 || there < 0) return [end];
    const known = this.last.get(there);
    if (known?.from === here) return [...known.way.slice(0, -1), end];
    const field = this.reach(there, here, most);
    if (!field || field[here]! < 0) return [end];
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

  /** How far every sample is from one, in fifths of a step, out to `here` at least: -1 where there is no way. Nothing
   *  while it has not come so far yet. */
  private reach(there: number, here: number, most: number): Int32Array | undefined {
    const known = this.floods.get(there),
      flood = known ?? { far: new Int32Array(this.ground.room.length).fill(-1), rings: [[there]], ring: 0 },
      { far, rings } = flood;
    if (!known) far[there] = 0;
    // The place asked for longest ago is the first let go.
    this.floods.delete(there);
    this.floods.set(there, flood);
    if (this.floods.size > kept) {
      const [oldest] = this.floods.keys();
      this.floods.delete(oldest!);
      this.last.delete(oldest!);
    }
    for (let left = most; flood.ring < rings.length; flood.ring++) {
      if (far[here]! >= 0 && far[here]! <= flood.ring) break;
      if (left <= 0) return undefined;
      const { ring } = flood,
        due = rings[ring] ?? [];
      left -= due.length;
      for (const id of due) {
        if (far[id] !== ring) continue;
        for (const [i, j, cost] of steps) {
          const next = this.go(id, i, j);
          if (next < 0 || (far[next]! >= 0 && far[next]! <= ring + cost)) continue;
          far[next] = ring + cost;
          (rings[ring + cost] ??= []).push(next);
        }
      }
      rings[ring] = [];
    }
    return far;
  }
}

export const length = (from: XZ, way: Way) =>
  way.reduce(({ x, z, far }, [u, v]) => ({ x: u, z: v, far: far + Math.hypot(u - x, v - z) }), {
    x: from.x,
    z: from.z,
    far: 0,
  }).far;
