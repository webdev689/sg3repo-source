// What a building's own painter draws once the building is no longer whole. Each of these stands between the painter
// and the renderer: one cuts the walls down to what is left, the other lets the whole of it sink as it gives way. So
// every home and every block comes down as itself, with no second picture of it to keep.
import type { Colour, Point } from '../render/g.ts';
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

export { lands, sunk } from './fallClock.ts';

/** What stood over `floor`, `drop` lower than it was and its top gone over to one side by `lean` for each metre up. */
export const sinking =
  (drop: number, lean: number, floor = 0) =>
  (raw: Raw): Raw => {
    const gone = floor + drop;
    const over = (y: number) => lean * Math.max(0, y - floor);
    const to = ([x, y, z]: Point): Point => [x + over(y - drop), y - drop, z];
    // The surviving storey is occupied. Clip the falling shell to its roof plane, including polygons
    // that span several floors. Moving every corner when just one is above the plane leaks walls inside.
    const cut = (a: Point, b: Point, at = gone): Point => {
      const t = (at - a[1]) / (b[1] - a[1]);
      return [a[0] + t * (b[0] - a[0]), at, a[2] + t * (b[2] - a[2])];
    };
    const panel = (points: Point[], col: Colour) => {
      if (points.every(([, y]) => y <= gone)) return;
      if (points.every(([, y]) => y >= gone)) {
        const [a, b, c, d] = points.map(to);
        if (d) raw.quad(a!, b!, c!, d, col);
        else raw.tri(a!, b!, c!, col);
        return;
      }
      const kept: Point[] = [];
      let prev = points.at(-1)!;
      for (const point of points) {
        if ((point[1] - gone) * (prev[1] - gone) < 0) kept.push(to(cut(prev, point)));
        if (point[1] >= gone) kept.push(to(point));
        prev = point;
      }
      for (let i = 2; i < kept.length; i++) raw.tri(kept[0]!, kept[i - 1]!, kept[i]!, col);
    };
    return {
      box: (u, v, w, width, height, depth, col, spin = 0, pitch = 0, roll = 0) => {
        if (pitch || roll) {
          const reach = (height + Math.abs(width * Math.sin(roll)) + Math.abs(depth * Math.sin(pitch))) / 2;
          if (v - reach >= gone || (!floor && v > gone))
            raw.box(u + over(v - drop), v - drop, w, width, height, depth, col, spin, pitch, roll);
          return;
        }
        const foot = Math.max(v - height / 2, gone),
          high = v + height / 2 - foot;
        if (high <= 0.001) return;
        const y = foot + high / 2;
        // A broad slab tilted about its centre could swing far below the walls holding it up.
        const tilt = Math.min(Math.atan(Math.abs(lean)), (2 * (foot - gone)) / Math.max(width, 0.001));
        raw.box(u + over(y - drop), y - drop, w, width, high, depth, col, spin, 0, -Math.sign(lean) * tilt);
      },
      tri: (a, b, c, col) => panel([a, b, c], col),
      quad: (a, b, c, d, col) => panel([a, b, c, d], col),
      bar: (a, b, r, col, sides) => {
        const [low, high] = a[1] < b[1] ? [a, b] : [b, a];
        if (high[1] <= gone + r) return;
        raw.bar(to(low[1] >= gone + r ? low : cut(low, high, gone + r)), to(high), r, col, sides);
      },
    };
  };
