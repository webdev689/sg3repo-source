// Ground that has been dug. A crater needs triangles ten times finer than the land's own, two hundred to a cell, so a
// tile hands its dug cells over to be kept apart from it, in squares: the next shell there makes its own square again,
// not every hole the battle has dug.
import { mix } from '../field/kit.ts';
import type { FieldG, Point, Soil } from '../render/g.ts';
import { depthOf } from '../scene/fragments.ts';
import type { Cut } from './fieldDamage.ts';
import { tone } from './groundPaint.ts';
import type { Operation } from './layout.ts';

/** A cell of the land that `near` cut into: its lowest corner, and the soil at its corners, the next along x second and
 *  the next along z third. */
export interface DugCell {
  readonly x: number;
  readonly z: number;
  readonly near: readonly Cut[];
  readonly corners: readonly [Soil, Soil, Soil, Soil];
}

/** How wide a square of dug ground is, metres. */
const SQUARE = 32;

/** `cells` by the square each lies in: a square's key, and what it is made of to the last figure, after `ground`. */
export function dugSquares(cells: readonly DugCell[], ground: string) {
  const squares = new Map<string, DugCell[]>();
  for (const cell of cells) {
    const key = `ops-dug${Math.floor(cell.x / SQUARE)}/${Math.floor(cell.z / SQUARE)}`;
    const square = squares.get(key);
    if (square) square.push(cell);
    else squares.set(key, [cell]);
  }
  return [...squares].map(([key, within]) => ({ key, within, revision: ground + JSON.stringify(within) }));
}

/** A 2.6 m blast is smaller than the 4 m grid. Refine the cell's two original triangles locally so even a strike
 *  between vertices cuts the visible ground. Boundary vertices sample the same height plane. */
export function dugCell(g: Pick<FieldG, 'ground'>, op: Operation, { x: west, z: north, near, corners }: DugCell) {
  const [su, sv, sw, sq] = corners;
  const at = (a: number, b: number): Point => {
    const x = west + a * 0.4,
      z = north + b * 0.4;
    return [x, op.height(x, z) - depthOf(near, x, z), z];
  };
  // The corners' own blend across the cell's two triangles, darkened to slag by the depth of the cut.
  const soilAt = (a: number, b: number, [x, , z]: Point): Soil => {
    const p = a / 10,
      q = b / 10;
    const blend = (of: (s: Soil) => number) =>
      p + q <= 1
        ? of(su) * (1 - p - q) + of(sv) * p + of(sw) * q
        : of(sq) * (p + q - 1) + of(sv) * (1 - q) + of(sw) * (1 - p);
    const light = [0, 1, 2].map((c) => blend((s) => s.light[c]!));
    const inset = depthOf(near, x, z);
    const slag = tone(0x694330, 0x241e1b, Math.min(1, inset * 4), 0.91 + 0.1 * Math.sin(x * 39 + z * 134));
    const burnt = [16, 8, 0].map((n) => ((slag >> n) & 255) / 255);
    const amount = Math.max(0, Math.min(1, inset * 21));
    return {
      light: light.map((v, c) => mix(v, burnt[c]!, amount)) as [number, number, number],
      slope: su.slope * (1 - amount),
      sun: blend((s) => s.sun),
      puddle: blend((s) => s.puddle ?? 0) * (1 - amount),
    };
  };
  const nodes = Array.from({ length: 121 }, (_, k) => {
    const [a, b] = [k % 11, Math.floor(k / 11)],
      p = at(a, b);
    return { p, s: soilAt(a, b, p) };
  });
  for (let b = 0; b < 10; b++)
    for (let a = 0; a < 10; a++) {
      const k = b * 11 + a,
        [left, right, back, end] = [nodes[k]!, nodes[k + 1]!, nodes[k + 11]!, nodes[k + 12]!];
      g.ground(left.p, back.p, right.p, left.s, back.s, right.s);
      g.ground(right.p, back.p, end.p, right.s, back.s, end.s);
    }
}
