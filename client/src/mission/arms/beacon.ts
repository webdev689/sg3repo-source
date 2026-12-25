// The transmat beacon in the world, as it flies and lands: the one the hand of `throws.ts` holds, built through `g`.
import type { G, Point } from '../render/g.ts';
import { clamp } from './painter.ts';

type Face = (a: Point, b: Point, c: Point, d: Point, col: string) => void;

// A stepped drum with a lit ring at each end, eight plates of armour between them, and a cap with a lit ring and a
// diamond, which the thumb presses. Local +Z is out through the cap. All units in metres.
const tau = 2 * Math.PI;
const ion = '#9cfcff';
function housing(face: Face) {
  const sides = 16,
    step = tau / sides;
  const p = (r: number, i: number, z: number): Point => [r * Math.cos(i * step), r * Math.sin(i * step), z];
  const strip = (i: number, j: number, lo: number, r: number, hi: number, R: number, color: string) =>
    face(p(r, i, lo), p(r, j, lo), p(R, j, hi), p(R, i, hi), color);
  const ring = (lo: number, r: number, hi: number, R: number, color: string) => {
    for (let i = 0; i < sides; i++) strip(i, i + 1, lo, r, hi, R, color);
  };
  const dark = '#101926',
    shell = '#2f4056',
    lip = '#70849b',
    steel = '#4a545b';
  // The foot, the lit belt over it, and the core the armour stands on.
  ring(-0.093, 0, -0.093, 0.079, dark);
  ring(-0.093, 0.079, -0.087, 0.086, lip);
  ring(-0.087, 0.086, -0.072, 0.086, steel);
  ring(-0.072, 0.082, -0.057, 0.082, ion);
  ring(-0.057, 0.075, 0.057, 0.075, dark);
  // The collar, its worn edge, and the cap sunk in it.
  ring(0.057, 0.089, 0.084, 0.089, shell);
  ring(0.084, 0.089, 0.0915, 0.082, '#a3b2c2');
  ring(0.0915, 0.082, 0.0915, 0.07, lip);
  ring(0.0915, 0.07, 0.081, 0.07, dark);
  ring(0.081, 0.07, 0.081, 0, dark);
  ring(0.0845, 0.0395, 0.0845, 0.034, '#8f9a9a');
  for (let i = 0; i < sides; i += 2) {
    const window = i % 4 === 0,
      r = window ? 0.0865 : 0.083,
      plate = window ? shell : steel;
    for (const [a, b] of [
      [i + 0.12, i + 1],
      [i + 1, i + 1.88],
    ] as const) {
      strip(a, b, -0.052, 0.077, -0.045, r, dark);
      strip(a, b, -0.045, r, 0.047, r, plate);
      strip(a, b, 0.047, r, 0.054, 0.077, lip);
      strip(a, b, 0.0855, 0.065, 0.0855, 0.046, ion);
    }
    if (window) {
      strip(i + 0.48, i + 1.52, -0.032, 0.09, 0.031, 0.09, dark);
      strip(i + 0.7, i + 1.3, -0.023, 0.091, 0.023, 0.091, ion);
    } else strip(i + 0.5, i + 1.5, 0.014, 0.087, 0.032, 0.087, '#bd6a18');
  }
  for (let i = 0; i < sides; i += 4) strip(i, i + 4, 0.087, 0.031, 0.087, 0.015, '#d4feff');
}

// Rotation around the long axis, barrel tilt, wrist roll and end-over-end
// spin.
function axes(tilt: number, roll: number, twist: number, tumble: number) {
  const a = Math.cos(tilt),
    b = Math.sin(tilt),
    c = Math.cos(roll),
    d = Math.sin(roll);
  const e = Math.cos(twist),
    f = Math.sin(twist),
    h = Math.cos(tumble),
    j = Math.sin(tumble);
  return ([u, v, z]: Point): Point => {
    const x = u * e - v * f,
      y = u * f + v * e,
      q = x * a - z * b,
      r = x * b + z * a;
    const X = q * c - y * d,
      Y = q * d + y * c;
    return [X, Y * h - r * j, Y * j + r * h];
  };
}

/** Its tilt, roll and twist as the hand lets go: its cap to the right, as the hand of `throws.ts` holds it. */
const endGrip = [-1.341, 0.079, -1.284] as const;

/** The beacon in the world through `g`: tumbling from the hand (`phase` 0 to 1), then landed, its legs unfolding
 *  `land` seconds after touchdown. */
export function beacon(
  g: G,
  x: number,
  y: number,
  z: number,
  t = 0,
  phase = 1,
  launch: { yaw?: number; pitch?: number } = {},
  land = 0.5,
  steady = false,
): void {
  const v = clamp(phase),
    fall = 1 - v;
  const yaw = launch.yaw || 0,
    cs = Math.cos(yaw),
    sn = Math.sin(yaw);
  const settle = land > 0 && land < 0.16 ? Math.sin((land / 0.16) * Math.PI) * (0.16 - land) * 0.5 : 0;
  const oriented = axes(
    endGrip[0] * fall,
    endGrip[1] * fall,
    endGrip[2] + tau * v,
    (-Math.PI * 0.5 - tau) * v + (launch.pitch || 0) * fall + settle,
  );
  function world(p: Point): Point {
    const [a, b, c] = oriented(p);
    return [x + cs * a - sn * c, y + b, z + cs * c + sn * a];
  }
  housing((a, b, c, d, col) => g.quad(world(a), world(b), world(c), world(d), col));
  const lit = steady ? 0.36 : 0.49 + 0.13 * Math.sin(t * 15);
  for (const side of [-1, 1]) g.glow(...world([0, 0, side * 0.101]), 0.193, '#52d8ed', lit);
  if (v < 1) return;
  const f = 1 - (1 - clamp(land / 0.12)) ** 3;
  for (let i = 0; i < 3; i++) {
    const a = (tau * i) / 3,
      c = Math.cos(a),
      s = Math.sin(a);
    const pt = (r: number, h: number): Point => [x + s * r, y - 0.098 + h, z + c * r];
    const toe = 0.075 + 0.106 * f;
    g.rod(pt(0.058, 0.052), pt(toe, 0.019), 0.018, '#596a79', 5);
    g.rod(pt(toe, 0.009), pt(toe, 0.036), 0.028, '#273241', 6);
    g.rod(pt(toe, 0.036), pt(toe, 0.042), 0.017, '#8af5fa', 5);
  }
}
