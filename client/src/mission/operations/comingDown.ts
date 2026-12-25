// What a building's own painter draws once the building is no longer whole. Each of these stands between the painter
// and the renderer: one cuts the walls down to what is left, the other lets the whole of it sink as it gives way. So
// every home and every block comes down as itself, with no second picture of it to keep.
import type { Point } from '../render/g.ts';
import type { Raw } from './siteKit.ts';

/** How long a piece of broken wall runs before its top changes, and how thick a wall is drawn. */
const RUN = 1.25,
  THICK = 0.34;

/** Nothing over `high` is left. What was solid is hollow, and broken along its top. */
export const razed =
  (high: (x: number, z: number) => number) =>
  (raw: Raw): Raw => {
    const box: Raw['box'] = (u, v, w, width, height, depth, col, spin = 0, pitch = 0, roll = 0) => {
      if (pitch || roll) {
        // A sheet or a rail that was set at an angle goes with the roof, or stays with the wall.
        if (v < high(u, w)) raw.box(u, v, w, width, height, depth, col, spin, pitch, roll);
        return;
      }
      const [c, s] = [Math.cos(spin), Math.sin(spin)];
      const part = (x: number, z: number, across: number, deep: number) =>
        box(u + x * c - z * s, v, w + x * s + z * c, across, height, deep, col, spin);
      if (width > 2.4 && depth > 2.4 && height > 1.2) {
        for (const side of [-1, 1]) {
          part(0, (side * (depth - THICK)) / 2, width, THICK);
          part((side * (width - THICK)) / 2, 0, THICK, depth - 2 * THICK);
        }
        return;
      }
      const long = Math.max(width, depth),
        floor = width > 2.4 && depth > 2.4 && v + height / 2 > 0.25,
        n = floor || height > 0.6 ? Math.ceil(long / RUN) : 1;
      if (n > 1) {
        for (let i = 0; i < n; i++) {
          const at = ((i + 0.5) / n - 0.5) * long;
          if (width > depth) part(at, 0, width / n, depth);
          else part(0, at, width, depth / n);
        }
        return;
      }
      const foot = v - height / 2,
        top = Math.min(v + height / 2, high(u, w));
      if (top - foot > 0.03) raw.box(u, (foot + top) / 2, w, width, top - foot, depth, col, spin);
    };
    /** A flat piece loses what is over the wall's top where its middle is, or goes altogether. */
    const cut = (points: readonly Point[]): readonly Point[] | null => {
      const middle = (k: 0 | 2) => points.reduce((sum, p) => sum + p[k], 0) / points.length;
      const top = high(middle(0), middle(2));
      if (points.every(([, y]) => y >= top)) return null;
      return points.map(([x, y, z]): Point => [x, Math.min(y, top), z]);
    };
    return {
      box,
      tri: (a, b, d, col) => {
        const left = cut([a, b, d]);
        if (left) raw.tri(left[0]!, left[1]!, left[2]!, col);
      },
      quad: (a, b, d, e, col) => {
        const left = cut([a, b, d, e]);
        if (left) raw.quad(left[0]!, left[1]!, left[2]!, left[3]!, col);
      },
      bar: (a, b, r, col, sides) => {
        const [low, up] = a[1] < b[1] ? [a, b] : [b, a],
          top = high(low[0], low[2]);
        if (low[1] >= top) return;
        const t = up[1] > top ? (top - low[1]) / (up[1] - low[1]) : 1;
        raw.bar(low, low.map((v, i) => v + (up[i]! - v) * t) as unknown as Point, r, col, sides);
      },
    };
  };

/** How long it hangs, and how fast it gathers speed after, metres a second each second. */
const HANGS = 0.14,
  FALLS = 5.9;
/** When the roof of one `tall` metres high strikes the ground, seconds after it gave way. */
export const lands = (tall: number): number => HANGS + Math.sqrt((2 * tall) / FALLS);
/** How far a building `tall` metres high has sunk `age` seconds after it gave way, or null once it is all down. It
 *  hangs for a moment, then falls at three fifths of its weight, as what is under it holds it back. */
export function sunk(age: number, tall: number): number | null {
  const drop = 0.5 * FALLS * Math.max(0, age - HANGS) ** 2;
  return age < 0 || drop >= tall ? null : drop;
}

/** What stood over `floor`, `drop` lower than it was and its top gone over to one side by `lean` for each metre up. */
export const sinking =
  (drop: number, lean: number, floor = 0) =>
  (raw: Raw): Raw => {
    const gone = floor + drop;
    const over = (y: number) => lean * Math.max(0, y - floor);
    const to = ([x, y, z]: Point): Point => [x + over(y - drop), y - drop, z];
    const under = (...points: readonly Point[]) => points.every(([, y]) => y < gone - 0.2);
    return {
      box: (u, v, w, width, height, depth, col, spin = 0, pitch = 0, roll = 0) => {
        if (v + height / 2 < gone - 0.2) return;
        // What has gone under is not drawn, so a tall wall leans from where it goes in.
        const foot = Math.max(v - height / 2, gone - 0.5),
          high = v + height / 2 - foot,
          y = foot + high / 2;
        if (pitch || roll) raw.box(u + over(v - drop), v - drop, w, width, height, depth, col, spin, pitch, roll);
        else raw.box(u + over(y - drop), y - drop, w, width, high, depth, col, spin, 0, -Math.atan(lean));
      },
      tri: (a, b, d, col) => {
        if (!under(a, b, d)) raw.tri(to(a), to(b), to(d), col);
      },
      quad: (a, b, d, e, col) => {
        if (!under(a, b, d, e)) raw.quad(to(a), to(b), to(d), to(e), col);
      },
      bar: (a, b, r, col, sides) => {
        if (!under(a, b)) raw.bar(to(a), to(b), r, col, sides);
      },
    };
  };
