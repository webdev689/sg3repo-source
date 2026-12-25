// The shapes the plants are put together from: rosettes, tufts, fronds, crowns, trunks and twigs.
import type { Point } from '../render/g.ts';
import { add, type Leaf, type Painter, type Ramp } from './plantPainter.ts';

const { PI, cos, sin } = Math;

/** Seven tones from `dark` through `mid` to `light`. */
export function ramp(dark: number, mid: number, light: number): Ramp {
  return Array.from({ length: 7 }, (_, i) => {
    const [a, b, t] = i < 3 ? [dark, mid, i / 3] : [mid, light, (i - 3) / 3];
    const mixed = (n: number) => Math.round(((a >> n) & 255) * (1 - t) + ((b >> n) & 255) * t);
    return (mixed(16) << 16) | (mixed(8) << 8) | mixed(0);
  });
}

/** Leaves round a root, those behind painted as deep as they lie. */
export function rosette(p: Painter, root: Point, count: number, leaf: Omit<Leaf, 'turn'>, spread = 0.05) {
  for (let i = 0; i < count; i++) {
    const turn = ((i + p.random() * 0.8) * 2 * PI) / count,
      size = p.between(0.68, 1.08);
    p.leaf(add(root, [cos(turn) * spread, 0, sin(turn) * spread]), {
      ...leaf,
      ...{ turn, rise: leaf.rise + p.between(-0.16, 0.16), fall: leaf.fall + p.between(-0.35, 0.35) },
      ...{
        long: leaf.long * size,
        wide: leaf.wide * p.between(0.8, 1.1),
        lift: (leaf.lift ?? 0) + p.between(-0.09, 0.09),
      },
    });
  }
}

/** Grass: blades from a wide foot, which all lean `lean` radians more to the right than they would. */
export function tuft(p: Painter, half: number, tall: number, count: number, ink: Ramp, lean = 0, wide = 0.026) {
  for (let i = 0; i < count; i++) {
    const at = p.between(-1, 1),
      high = tall * (0.45 + 0.6 * p.random()) * (1 - 0.35 * at * at),
      right = lean ? p.random() < 0.94 : at + p.between(-0.7, 0.7) > 0;
    p.leaf([at * half * 0.72, 0, p.between(-0.12, 0.12)], {
      ...{
        turn: right ? p.between(-0.5, 0.5) : PI + p.between(-0.5, 0.5),
        long: high * (1.12 + lean * 0.35),
        ramp: ink,
      },
      ...{ rise: p.between(1.25, 1.55) - lean * 0.45, fall: p.between(0.35, 1.25) - lean, wide, belly: 0.16 },
      lift: p.between(-0.12, 0.08),
    });
  }
}

/** An arching stem with leaflets down both sides. */
export function frond(p: Painter, turn: number, long: number, ink: Ramp, wide = 0.34, rise = 1.35, tip?: Ramp) {
  const parts = Math.round(long * 15);
  let at: Point = [cos(turn) * 0.05, 0, sin(turn) * 0.05];
  for (let i = 0; i < parts; i++) {
    const t = i / parts,
      climb = rise - 1.15 * t * t,
      to = add(at, [cos(turn) * cos(climb), sin(climb), sin(turn) * cos(climb)], long / parts);
    p.stem(at, to, 0.012, 0.01, ink);
    if (i > 1)
      for (const side of [-1, 1])
        p.leaf(to, {
          ...{ turn: turn + side * (cos(turn) < 0 ? -1 : 1) * 0.95, rise: climb * 0.5 + 0.35 * side, fall: -0.2 },
          ...{ long: wide * (1 - t * 0.78) * (0.4 + Math.min(1, t * 3) * 0.6), wide: 0.055 },
          ...{ ramp: tip && t > 0.55 ? tip : ink, lift: 0.08 * side },
        });
    at = to;
  }
}

/** A crown of leaves over the end of a bough: turned every way, lit as one round mass. */
export function crown(
  p: Painter,
  at: Point,
  [x, y, z]: Point,
  count: number,
  leaf: Pick<Leaf, 'long' | 'wide' | 'ramp'>,
  droop = 0.4,
) {
  for (let i = 0; i < count; i++) {
    const turn = p.random() * 2 * PI,
      high = p.between(-0.75, 1),
      out = Math.sqrt(Math.max(0, 1 - high * high)) * p.between(0.45, 1);
    p.leaf(add(at, [cos(turn) * out * x, high * y, sin(turn) * out * z]), {
      ...leaf,
      ...{ turn, rise: high * 0.8, fall: -droop + p.between(-0.6, 0.6), belly: 0.42 },
      ...{ lift: 0.3 * high - 0.16 - 0.15 * cos(turn) * out, long: leaf.long * p.between(0.7, 1.15) },
    });
  }
}

/** A trunk that turns as it climbs, and the point it comes to. */
export function trunk(
  p: Painter,
  points: readonly Point[],
  thick: number,
  thin: number,
  bark: Ramp,
  rough = 0.16,
): Point {
  points.slice(1).forEach((to, i) => {
    const width = (n: number) => thick + ((thin - thick) * n) / (points.length - 1);
    p.stem(points[i]!, to, width(i), width(i + 1), bark, 0, rough);
  });
  return points.at(-1)!;
}
export const roots = (p: Painter, count: number, long: number, thick: number, bark: Ramp) => {
  for (let i = 0; i < count; i++) {
    const turn = ((i + 0.4 * p.random()) * 2 * PI) / count;
    p.stem([0, long * 0.42, 0], [cos(turn) * long, 0.02, sin(turn) * long * 0.4], thick, thick * 0.3, bark, 0.06, 0.12);
  }
};

/** Twigs that part and part again; `end` is told of each tip. */
export function twigs(
  p: Painter,
  from: Point,
  turn: number,
  long: number,
  thick: number,
  bark: Ramp,
  left: number,
  end: (at: Point) => void,
) {
  const to = add(from, [cos(turn) * long, sin(turn) * long, p.between(-0.3, 0.3) * long]);
  p.stem(from, to, thick, thick * 0.6, bark, p.between(-0.06, 0.06) * long);
  if (!left) return end(to);
  for (const side of [-1, 1])
    twigs(p, to, turn + side * p.between(0.25, 0.75), long * p.between(0.55, 0.85), thick * 0.62, bark, left - 1, end);
}
