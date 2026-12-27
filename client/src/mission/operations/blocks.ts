// What is left of a drawn piece once a block of space is cut out of it.
import type { Point } from '../render/g.ts';

/** An upright block by its least corner and its greatest. A flat piece has no length one way. */
export type Block = readonly [number, number, number, number, number, number];
export const axes = [0, 1, 2] as const;
export type Order = readonly (0 | 1 | 2)[];
/** Two faces nearer than this only touch. */
export const TOUCH = 0.004;

/** `b` with one of its six sides moved. */
export const moved = (b: Block, side: number, to: number) => b.map((v, k) => (k === side ? to : v)) as unknown as Block;
/** The block round some points. */
export function around(points: readonly Point[]): Block {
  const [x, y, z] = points[0]!,
    b: [number, number, number, number, number, number] = [x, y, z, x, y, z];
  for (const p of points)
    for (const k of axes) {
      if (p[k] < b[k]) b[k] = p[k];
      if (p[k] > b[k + 3]!) b[k + 3] = p[k];
    }
  return b;
}

/** The block round a box turned about its own middle, as a kit turns one. */
export function turned([x, y, z]: Point, [w, h, d]: Point, spin: number, pitch: number, roll: number): Block {
  const [cy, sy] = [Math.cos(spin), -Math.sin(spin)],
    [cx, sx] = [Math.cos(pitch), Math.sin(pitch)],
    [cz, sz] = [Math.cos(roll), Math.sin(roll)];
  const half = (a: number, b: number, c: number) => (Math.abs(a) * w + Math.abs(b) * h + Math.abs(c) * d) / 2;
  const u = half(cz * cy + sz * sx * sy, cz * sx * sy - sz * cy, cx * sy),
    v = half(sz * cx, cz * cx, sx),
    r = half(sz * sx * cy - cz * sy, cz * sx * cy + sz * sy, cx * cy);
  return [x - u, y - v, z - r, x + u, y + v, z + r];
}

/** Written out, as a painter's every piece asks it of each opening. */
export const meets = (a: Block, b: Block) =>
  a[0] < b[3] - TOUCH &&
  a[3] > b[0] + TOUCH &&
  a[1] < b[4] - TOUCH &&
  a[4] > b[1] + TOUCH &&
  a[2] < b[5] - TOUCH &&
  a[5] > b[2] + TOUCH;

/** What of `a` lies outside `b`, but for what is thinner than `least`, or `a` itself where they do not meet. The parts
 *  beyond it along the first axis of `order` keep their whole size. */
export function outside(a: Block, b: Block, order: Order, least: number): Block[] {
  if (!meets(a, b)) return [a];
  const left: Block[] = [];
  let rest = a;
  for (const k of order) {
    const [from, to] = [rest[k], rest[k + 3]!],
      [low, high] = [b[k], b[k + 3]!];
    if (low - from > least) left.push(moved(rest, k + 3, low));
    if (to - high > least) left.push(moved(rest, k, high));
    rest = moved(moved(rest, k, Math.max(from, low)), k + 3, Math.min(to, high));
  }
  return left;
}

/** A flat piece cut in two where it crosses a plane square to axis `k`: what lies past `at` on `side`, and the rest. */
function halves(points: readonly Point[], k: 0 | 1 | 2, at: number, side: 1 | -1): [Point[], Point[]] {
  const [beyond, rest]: [Point[], Point[]] = [[], []],
    past = (p: Point) => (p[k] - at) * side > TOUCH;
  let prev = points.at(-1)!;
  for (const p of points) {
    if (past(prev) !== past(p)) {
      const t = Math.min(1, Math.max(0, (at - prev[k]) / (p[k] - prev[k]))),
        seam = axes.map((i) => prev[i] + (p[i] - prev[i]) * t) as unknown as Point;
      beyond.push(seam);
      rest.push(seam);
    }
    (past(p) ? beyond : rest).push(p);
    prev = p;
  }
  return [beyond, rest];
}
/** The same of a flat piece, however it slants. */
export function trimmed(points: readonly Point[], b: Block, order: Order): (readonly Point[])[] {
  if (!meets(around(points), b)) return [points];
  const left: Point[][] = [];
  let rest = points;
  for (const k of order)
    for (const side of [-1, 1] as const) {
      const [beyond, within] = halves(rest, k, b[side < 0 ? k : k + 3]!, side);
      if (within.length < 3) return [points];
      if (beyond.length > 2) left.push(beyond);
      rest = within;
    }
  return left;
}

/** Where a bar from `a` to `b` is within `r` of a block, as shares of its length. */
export function within(a: Point, b: Point, r: number, block: Block): readonly [number, number] | null {
  let [from, to] = [0, 1];
  for (const k of axes) {
    const run = b[k] - a[k],
      low = block[k] - r - a[k],
      high = block[k + 3]! + r - a[k];
    if (Math.abs(run) < 1e-9) {
      if (low >= 0 || high <= 0) return null;
      continue;
    }
    from = Math.max(from, Math.min(low / run, high / run));
    to = Math.min(to, Math.max(low / run, high / run));
  }
  return to > from ? [from, to] : null;
}
