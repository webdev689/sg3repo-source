/* Deep Reach / The Hollow Orbit. Original ship art for the Stargrim prologue.
   Public glyph callback uses a 2×2 square centered at the origin with +Y up. */
import type { G } from '../render/g.ts';
import type { P3 } from './kit.ts';

/** Deep Reach's five finishes: hull and recesses, structural panels, witness bands, the halo and the spear. */
export const colors = Object.freeze({
  abyss: '#172536',
  plate: '#30485a',
  verdigris: '#619e9e',
  bone: '#d9ceb0',
  brass: '#ad8556',
});

/** The insignia's finishes by name, as the wreck's lines use them. */
export const { abyss, plate, verdigris, bone, brass } = colors;

// A stroke of the insignia, from (x, y) to (X, Y), w wide, in the 2×2 square with +Y up.
type Line = (x: number, y: number, X: number, Y: number, w: number, col: string) => void;

/** Draws the insignia, a broken orbital halo round a downward spear, as ten strokes through `line`. */
export function mark(line: Line): void {
  for (const s of [-1, 1]) {
    line(s * 0.21, 0.72, s * 0.73, 0.43, 0.14, colors.bone);
    line(s * 0.73, 0.45, s * 0.73, -0.21, 0.14, colors.bone);
    line(s * 0.73, -0.19, s * 0.37, -0.42, 0.14, colors.bone);
    line(s * 0.32, -0.21, 0, -0.84, 0.14, colors.bone);
  }
  line(0, 0.94, 0, 0.35, 0.14, colors.brass);
  line(0, -0.12, 0, -0.84, 0.14, colors.brass);
}

/** The insignia in rods, `r` metres in half-size, standing at `(x, y, z)`; `sign` -1 mirrors it. */
export function seal(g: G, x: number, y: number, z: number, r: number, sign = 1): void {
  const point = (u: number, v: number): P3 => [x + sign * r * u, y + r * v, z];
  mark((u, v, U, V, w, c) => g.rod(point(u, v), point(U, V), r * w * 0.5, c, 5));
}
