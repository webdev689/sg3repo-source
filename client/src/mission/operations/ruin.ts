// The shape a building comes down to: a stump of it on one side, a low bank of what slid off beside that, and past the
// bank a clear strip from front to back, so a way opens where a wall was. The rules' solids and the painters both read
// it from here, each in the building's own frame.
import type { Building } from './cityPlan.ts';
import { hash } from './facades.ts';

/** `[x, z, width, depth, height]`, standing on the ground. */
export type Heap = readonly [number, number, number, number, number];
export interface Ruin {
  /** The side its floors slid to: 1 to +x, -1 to -x. */
  readonly lean: 1 | -1;
  readonly stump: Heap;
  /** Low enough to fire over. */
  readonly bank: Heap;
}
const side = (seed: number) => (hash(seed, 30) < 0.5 ? -1 : 1);

/** How many storeys of a city building are left at its stump: never more than half of them. */
export const kept = ({ seed, floors }: Building) =>
  Math.min(1 + Math.floor(hash(seed, 31) * 2.6), Math.max(1, Math.floor(floors / 2)));

export function cityRuin(b: Building, storey: number): Ruin {
  const lean = side(b.seed);
  return {
    lean,
    stump: [-lean * b.w * 0.2, -b.d * 0.06, b.w * 0.56, b.d * 0.84, kept(b) * storey],
    bank: [lean * b.w * 0.18, -b.d * 0.05, b.w * 0.2, b.d * 0.76, 1.1],
  };
}

/** How much of a home's height is left once it is torn open. */
export const TORN = 0.6;
/** What is left of a lot `w` by `d` and `tall`. */
export function lotRuin(seed: number, [w, d, tall]: readonly [number, number, number]): Ruin {
  const lean = side(seed);
  return {
    lean,
    stump: [-lean * w * 0.2, 0, w * 0.6, d * 0.96, Math.min(2.3, tall * 0.42)],
    bank: [lean * w * 0.225, -d * 0.12, w * 0.25, d * 0.65, 1],
  };
}
/** What is left of a light frame: its own sheets in a heap. */
export const heap = ([w, d]: readonly [number, number, number]): Heap => [0, 0, w * 0.7, d * 0.6, 0.7];
