// What is kept on the GPU, in pieces, so that a frame draws only those its eye may see, and the sun's map only those
// that fall in it.
import type { Point } from './g.ts';
import { FLOATS, group, type modelPlanes, type Spec } from './geometry.ts';

type Planes = readonly ReturnType<typeof modelPlanes>[number][];
/** The lowest and the highest corner of all a draw may cover. */
type Box = readonly [low: Point, high: Point];
/** A draw, with its box if it is kept. */
export interface Piece extends Spec {
  readonly box?: Box;
}

/** Metres across the squares of the map by which a draw wider than one is cut: a region's roads, or its far range. */
const SQUARE = 512;
const FACE = 3 * FLOATS;

/** The box of the vertices from the float `from` to the float `to`. */
function boxOf(data: Float32Array, from: number, to: number, sprite: boolean): Box {
  let [x0, y0, z0, x1, y1, z1] = [Infinity, Infinity, Infinity, -Infinity, -Infinity, -Infinity];
  for (let i = from; i < to; i += FLOATS) {
    const [x, y, z] = [data[i]!, data[i + 1]!, data[i + 2]!];
    // The shader stands a sprite on its foot, as wide and as high as its colour says, and the wind bends it under 1 m.
    const reach = sprite ? Math.max(Math.abs(data[i + 3]!), Math.abs(data[i + 4]!)) + 1 : 0;
    x0 = Math.min(x0, x - reach);
    y0 = Math.min(y0, y - reach);
    z0 = Math.min(z0, z - reach);
    x1 = Math.max(x1, x + reach);
    y1 = Math.max(y1, y + reach);
    z1 = Math.max(z1, z + reach);
  }
  return [
    [x0, y0, z0],
    [x1, y1, z1],
  ];
}

/** The draws of a batch to be kept, each with its box. A wide one is cut in several, and its faces in `data` put in
 *  their order. */
export function pieces(specs: readonly Spec[], data: Float32Array): readonly Piece[] {
  return specs.flatMap((spec): Piece[] => {
    const [from, sprite] = [spec.off * FLOATS, spec.mode === 2],
      to = from + spec.len * FLOATS;
    const box = boxOf(data, from, to, sprite),
      [low, high] = box;
    if (Math.max(high[0] - low[0], high[2] - low[2]) <= SQUARE) return [{ ...spec, box }];
    const whole = data.slice(from, to),
      squares = new Map<string, number[]>();
    for (let face = 0; face < whole.length; face += FACE)
      group(squares, [whole[face]!, whole[face + 2]!].map((v) => Math.floor(v / SQUARE)).join()).push(face);
    let at = from;
    return [...squares.values()].map((faces) => {
      const first = at;
      for (const face of faces) {
        data.set(whole.subarray(face, face + FACE), at);
        at += FACE;
      }
      return { ...spec, off: first / FLOATS, len: (at - first) / FLOATS, box: boxOf(data, first, at, sprite) };
    });
  });
}

/** Whether any of a draw may lie on the inner side of every plane. One without a box always may. */
export function within({ box }: Piece, planes: Planes): boolean {
  if (!box) return true;
  const [low, high] = box;
  const most = (k: number, axis: 0 | 1 | 2) => k * (k > 0 ? high : low)[axis];
  for (const plane of planes)
    if (most(plane[0], 0) + most(plane[1], 1) + most(plane[2], 2) + plane[3] < 0) return false;
  return true;
}
