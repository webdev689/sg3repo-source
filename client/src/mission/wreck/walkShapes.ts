// The soft and rounded things on the long walk: what hangs, sags or bulges, where a slab would read as a board.
import type { G } from '../render/g.ts';
import type { OnWall } from './ductMount.ts';
import { TAU, tint } from './kit.ts';

/** One level of a rounded shape: its centre `u` along the wall, `y` up and `d` out, then its half width and depth. */
export type Ring = readonly [u: number, y: number, d: number, w: number, deep: number];

/** A closed skin through `rings`, top to bottom or bottom to top, lit from the walkway so its roundness reads. */
export function loft(g: G, at: OnWall, rings: readonly Ring[], c: string, n = 8): void {
  const p = ([u, y, d, w, deep]: Ring, i: number) =>
    at(u + w * Math.cos((i * TAU) / n), y, Math.max(0.012, d + deep * Math.sin((i * TAU) / n)));
  for (let i = 0; i < n; i++) {
    const a = ((i + 0.5) * TAU) / n;
    // The side turned to the wall is never seen.
    if (Math.sin(a) < -0.8) continue;
    const lit = tint(c, 0.74 + 0.4 * Math.sin(a) - 0.12 * Math.cos(a));
    for (let j = 1; j < rings.length; j++)
      g.quad(p(rings[j - 1]!, i), p(rings[j - 1]!, i + 1), p(rings[j]!, i + 1), p(rings[j]!, i), lit);
    for (const [end, f] of [
      [rings[0]!, 1.05],
      [rings.at(-1)!, 0.6],
    ] as const)
      g.tri(at(end[0], end[1], end[2]), p(end, i), p(end, i + 1), tint(c, f));
  }
}

/** A dent pushed out of a plate at `(u, y)`, `w` across, from its face at `d`: broad, shallow and lit from above. */
export function dent(g: G, at: OnWall, u: number, y: number, w: number, d: number, c: string): void {
  const n = 16;
  const p = (i: number, f: number, out: number) =>
    at(u + w * f * Math.cos((i * TAU) / n), y + w * f * 1.15 * Math.sin((i * TAU) / n), d + out);
  for (let i = 0; i < n; i++) {
    const up = Math.sin(((i + 0.5) * TAU) / n);
    g.quad(p(i, 1, 0.002), p(i + 1, 1, 0.002), p(i + 1, 0.55, 0.026), p(i, 0.55, 0.026), tint(c, 0.98 + 0.2 * up));
    g.tri(p(i, 0.55, 0.026), p(i + 1, 0.55, 0.026), at(u, y, d + 0.034), tint(c, 1.02 + 0.05 * up));
  }
}
