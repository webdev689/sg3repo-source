// A ring of rods, as the transmat's pads, the Bulwark's blows and a gravity well show their edge.
import type { Colour, Point } from '../render/g.ts';
import { g } from './frame.ts';
import { cos, pi, sin } from './shared.ts';

/** A ring of rods of radius `r` at height `y`, `n` segments of width `w`, the share `amt` of the way round. */
export function ring(
  x: number,
  y: number,
  z: number,
  r: number,
  col: Colour,
  n = 30,
  w = 0.02,
  amt = 1,
  floor?: (x: number, z: number) => number,
) {
  const at = (a: number): Point => {
    const u = x + cos(a) * r,
      v = z + sin(a) * r;
    return [u, y + (floor?.(u, v) ?? 0), v];
  };
  for (let i = 0; i < n * amt; i++) {
    const p = (i * pi * 2) / n,
      q = ((i + 0.93) * pi * 2) / n;
    g.rod(at(p), at(q), w, col, 4);
  }
}
