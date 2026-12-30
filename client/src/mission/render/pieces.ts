// What is kept on the GPU, in pieces, so that a frame draws only those its eye may see, and the sun's map only those
// that fall in it.
import type { Camera, Point } from './g.ts';
import { FLOATS, listed, type modelPlanes, type Spec } from './geometry.ts';

type Planes = readonly ReturnType<typeof modelPlanes>[number][];
/** The lowest and the highest corner of all a piece may cover. */
type Box = readonly [low: Point, high: Point];
/** A batch, or what of it stands on one square of the map: its draws in their order, and its box if it is kept. */
export interface Piece {
  readonly specs: readonly Spec[];
  readonly box?: Box;
}

/** Metres across the squares of the map by which a batch wider than one is cut: a region's roads, or its far range. */
const SQUARE = 512;
const FACE = 3 * FLOATS;

// It runs over every vertex of a cell in the frame that builds it, so it compares in place and makes nothing for each.
function boxOf(specs: readonly Spec[], data: Float32Array): Box {
  const low: [number, number, number] = [Infinity, Infinity, Infinity],
    high: [number, number, number] = [-Infinity, -Infinity, -Infinity];
  for (const { mode, off, len } of specs)
    for (let i = off * FLOATS; i < (off + len) * FLOATS; i += FLOATS) {
      // The shader stands a sprite on its foot, as wide and as high as its colour says. The wind bends it under 1 m.
      const reach = mode === 2 ? Math.max(Math.abs(data[i + 3]!), Math.abs(data[i + 4]!)) + 1 : 0;
      for (let axis = 0; axis < 3; axis++) {
        const at = data[i + axis]!;
        if (at - reach < low[axis]!) low[axis] = at - reach;
        if (at + reach > high[axis]!) high[axis] = at + reach;
      }
    }
  return [low, high];
}

/** The pieces of a batch to be kept, one for each square of a wide one. The faces of each of its draws are then put in
 *  `data` square by square. */
export function pieces(specs: readonly Spec[], data: Float32Array): readonly Piece[] {
  const box = boxOf(specs, data),
    [low, high] = box;
  if (Math.max(high[0] - low[0], high[2] - low[2]) <= SQUARE) return [{ specs, box }];
  const squares = new Map<string, Spec[]>();
  for (const spec of specs) {
    const whole = data.slice(spec.off * FLOATS, (spec.off + spec.len) * FLOATS),
      faces = new Map<string, number[]>();
    for (let face = 0; face < whole.length; face += FACE)
      listed(faces, `${Math.floor(whole[face]! / SQUARE)},${Math.floor(whole[face + 2]! / SQUARE)}`).push(face);
    let { off } = spec;
    for (const [square, held] of faces) {
      squares.set(square, [...(squares.get(square) ?? []), { ...spec, off, len: 3 * held.length }]);
      for (const face of held) {
        data.set(whole.subarray(face, face + FACE), off * FLOATS);
        off += 3;
      }
    }
  }
  return [...squares.values()].map((cut) => ({ specs: cut, box: boxOf(cut, data) }));
}

/** Whether any of a piece may lie on the inner side of every plane. One without a box always may. */
export function within({ box }: Piece, planes: Planes): boolean {
  if (!box) return true;
  const [low, high] = box;
  const most = (k: number, axis: 0 | 1 | 2) => k * (k > 0 ? high : low)[axis];
  for (const plane of planes)
    if (most(plane[0], 0) + most(plane[1], 1) + most(plane[2], 2) + plane[3] < 0) return false;
  return true;
}

/** How far a piece's box is from the eye where it is nearest, squared. One without a box comes after all that have. */
export function gap({ box }: Piece, eye: Camera): number {
  if (!box) return Infinity;
  const [low, high] = box;
  const away = (at: number, axis: 0 | 1 | 2) => Math.max(0, low[axis] - at, at - high[axis]);
  return away(eye.x, 0) ** 2 + away(eye.y, 1) ** 2 + away(eye.z, 2) ** 2;
}
