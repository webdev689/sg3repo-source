// How a fitting hangs on a passage's wall, lies on its deck or crosses under its ceiling: the frames every scar and
// every piece of the long walk is built in. The pilot's camera comes within 26 cm of a wall from 0.97 m to 3.31 m above
// the deck, so a fitting stays 25 cm deep or less there, and one over the walkway hangs above it (duct.test.ts).
import type { G, Picture, Point } from '../render/g.ts';
import { section, runs, type Stop } from '../passages.ts';
import { TAU, black, dark, steel } from './kit.ts';
import { stamp } from './stamps.ts';

/** A point on a wall: `u` along it, to the right of a pilot who faces it, `y` above the deck, `d` out from it. */
export type OnWall = (u: number, y: number, d: number) => Point;

/** `z` moved until `half` metres either side of it lie on one flat stretch, never across a crease in the wall. */
export function flat(z: number, half: number): number {
  for (const run of runs)
    for (let i = 1; i < run.length; i++) {
      const high = run[i - 1]!.z,
        low = run[i]!.z;
      if (z <= high && z > low) return Math.max(low + half, Math.min(high - half, z));
    }
  return z;
}

/** The creases in the walls between `z0` and `z1`, on the way down from `z0`. */
export const creases = (z0: number, z1: number): number[] =>
  runs.flatMap((run) => run.map((stop) => stop.z)).filter((z) => z < z0 && z > z1);

/** The ceiling's height above the deck at `s`. */
export const crown = (s: Stop) => Math.min(4.83, 4.21 + Math.max(0, s.r - 1.3) * 0.34);

/** The wall's frame at `z` on side `s`. Horizontal follows the local wall on an incline. Positive depth is always
 *  inboard. */
export function mount(z: number, s: number): OnWall {
  const v = section(z)!;
  const w = section(z - 0.25)!;
  const tangent = 4 * (v.x - w.x + s * (v.r - w.r));
  const scale = 1 / Math.hypot(1, tangent);
  // A steep diagonal projects a cabinet into the approach to the turn.
  // Limit its depth there, including its grille and all the inset details.
  const depth = Math.min(1, 1.8 * scale);
  return (u, y, d) => {
    const t = u * s * scale;
    return [v.x + s * (v.r - d * depth) + t * tangent, v.y + y + 4 * t * (v.y - w.y), z + t];
  };
}

/** A point on the wall at exactly `z`, for what runs on from one stretch to the next. */
export function along(z: number, s: number, y: number, d: number): Point {
  const v = section(z)!;
  return [v.x + s * (v.r - d), v.y + y, z];
}

/** A point `x` across from the walkway's centre and `y` above its deck, at `z`. */
export function over(z: number, x: number, y: number): Point {
  const v = section(z)!;
  return [v.x + x, v.y + y, z];
}

/** What hangs flat in the frame `at`: a sheet centred on `(x, y)` in a colour or a picture, a slab with
 *  sides, a disc, and a bar from one point to another. */
export function fitting(g: G, at: OnWall) {
  const sheet = (x: number, y: number, w: number, h: number, d: number, tone: string | number | Picture) => {
    const a = at(x - w * 0.5, y + h * 0.5, d),
      b = at(x + w * 0.5, y + h * 0.5, d),
      c = at(x + w * 0.5, y - h * 0.5, d),
      p = at(x - w * 0.5, y - h * 0.5, d);
    if (typeof tone === 'string') g.quad(a, b, c, p, tone);
    else g.tile(typeof tone === 'number' ? stamp(tone) : tone, a, b, c, p);
  };
  const slab = (x: number, y: number, w: number, h: number, d: number, c: string, back = 0) => {
    sheet(x, y, w, h, d, c);
    for (const i of [-1, 1]) {
      const u = x + (i * w) / 2,
        h0 = y - h / 2,
        h1 = y + h / 2;
      g.quad(at(u, h0, back), at(u, h0, d), at(u, h1, d), at(u, h1, back), dark);
      const r = y + (i * h) / 2,
        l = x - w / 2,
        t = x + w / 2;
      g.quad(at(l, r, back), at(l, r, d), at(t, r, d), at(t, r, back), i === 1 ? steel : black);
    }
  };
  // A wheel or a dial lies in the wall's own plane. A rod's end would turn out of a slanted one.
  const disc = (x: number, y: number, r: number, d: number, c: string, back = 0, n = 14) => {
    const p = (i: number, deep: number) => at(x + r * Math.cos((i * TAU) / n), y + r * Math.sin((i * TAU) / n), deep);
    for (let i = 0; i < n; i++) {
      g.tri(at(x, y, d), p(i, d), p(i + 1, d), c);
      g.quad(p(i, back), p(i, d), p(i + 1, d), p(i + 1, back), dark);
    }
  };
  const bar = (u: number, y: number, d: number, U: number, Y: number, D: number, r: number, c: string, n = 6) =>
    g.rod(at(u, y, d), at(U, Y, D), r, c, n);
  return { sheet, slab, disc, bar };
}

/** `img` painted on the wall round `(z, y)`, `w` by `h`, following the wall across any crease in it. */
export function mural(g: G, img: Picture, z: number, side: number, y: number, w: number, h: number): void {
  const cuts = [z - w / 2, ...creases(z + w / 2, z - w / 2), z + w / 2].sort((a, b) => (a - b) * side);
  for (let i = 1; i < cuts.length; i++) {
    const l = cuts[i - 1]!,
      r = cuts[i]!;
    const across = (at: number) => 0.5 + ((at - z) * side) / w;
    const p = (at: number, v: number) => along(at, side, y + v * h, 0.022);
    g.tile(img, p(l, 0.5), p(r, 0.5), p(r, -0.5), p(l, -0.5), [across(l), 0, across(r), 1]);
  }
}

/** `img` laid on the deck round `(x, z)`, each corner at the deck's own height, `x` across from the centre. */
export function deckMark(g: G, img: Picture, x: number, z: number, w: number, h: number, turn = 0, layer = 1): void {
  const c = section(z)!.x + x;
  const corner = (u: number, v: number): Point => {
    const e = z + w * u * Math.sin(turn) + h * v * Math.cos(turn);
    return [c + w * u * Math.cos(turn) - h * v * Math.sin(turn), section(e)!.y + 0.013 + 0.004 * layer, e];
  };
  g.tile(img, corner(-0.5, -0.5), corner(0.5, -0.5), corner(0.5, 0.5), corner(-0.5, 0.5));
}
