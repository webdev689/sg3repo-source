// How a thing is set down where a mission's ground slopes, so that none of it is under the ground: what is built
// stands level on the highest ground under it, on a footing down to the lowest, and what was dropped lies as the
// ground does.
import type { Colour, Point } from '../render/g.ts';
import { g } from './frame.ts';
import { grade } from './level.ts';
import { cos, max, min, sin } from './shared.ts';

const sides = [-1, 0, 1] as const;

/** The lowest and the highest ground under what is built `half` a width each way of a point, as the rules have it
 *  (`Land::under`). */
export function seat(x: number, z: number, half: number): { readonly low: number; readonly high: number } {
  const under = sides.flatMap((i) => sides.map((j) => grade(x + i * half, z + j * half)));
  return { low: min(...under), high: max(...under) };
}

/** The footing under what stands level at a point, from its base down into the lowest ground; nothing on the level. */
export function footing(x: number, z: number, half: number, { low, high }: ReturnType<typeof seat>, color: Colour) {
  const deep = high - low;
  if (deep > 0.02) g.box(x, high - deep / 2 - 0.05, z, half * 1.9, deep + 0.1, half * 1.9, color);
}

/** How something dropped lies at a point, touching the ground `half` a width each way of its middle: where a place in
 *  it comes to, and what each of its boxes is turned by. */
export function dropped(x: number, z: number, half: number, y = grade(x, z)) {
  const lean = (dx: number, dz: number) => (grade(x + dx, z + dz) - grade(x - dx, z - dz)) / (2 * half);
  const along = -Math.atan(lean(0, half)),
    across = Math.atan(lean(half, 0) * cos(along));
  const [c, s, k, n] = [cos(across), sin(across), cos(along), sin(along)];
  return {
    at: (a: number, up: number, b: number): Point => {
      const [u, v] = [a * c - up * s, a * s + up * c];
      return [x + u, y + v * k - b * n, z + v * n + b * k];
    },
    rx: along,
    rz: across,
  };
}
