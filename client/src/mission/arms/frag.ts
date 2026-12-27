// The frag grenade in the world, thrown or in a wreck's locker: the one the hands of `throws.ts` hold, built through
// `g`.
import type { G, Point } from '../render/g.ts';
import { clamp } from './painter.ts';

const round = Math.round;
const tau = 2 * Math.PI;
type Plate = (a: Point, b: Point, c: Point, d: Point, col: string) => void;

// Local Y follows the spine of the olive shell. Z points back at the viewer.
function fragBasis(bank: number, turn: number, nod: number) {
  const a = Math.cos(bank),
    b = Math.sin(bank),
    c = Math.cos(turn),
    d = Math.sin(turn),
    e = Math.cos(nod),
    f = Math.sin(nod);
  return ([x, y, z]: Point): Point => {
    const q = x * c + z * d,
      r = z * c - x * d;
    return [q * a - y * b, (q * b + y * a) * e - r * f, (q * b + y * a) * f + r * e];
  };
}
// Its girth at a height along its spine, and the grooves its eight columns of blocks are cut on.
const girth = (y: number) => 0.0735 * Math.sqrt(1 - 0.62 * Math.min(1, Math.abs((y + 0.008) / 0.078)) ** 3.4);
const rows = [-0.081, -0.041, -0.001, 0.039] as const;
function fragBody(armed: boolean, plate: Plate, latched = true) {
  const steel = '#8f9a9a',
    edge = '#b9c0b8',
    dark = '#30383f',
    black = '#151b13';
  const n = 16;
  const point = (i: number, r: number, y: number): Point => [
    Math.sin((i * tau) / n) * r,
    y,
    Math.cos((i * tau) / n) * r,
  ];
  const patch = (i: number, j: number, l: number, r: number, u: number, R: number, col: string) =>
    plate(point(i, r, l), point(j, r, l), point(j, R, u), point(i, R, u), col);
  const ring = (lo: number, r: number, hi: number, R: number, col: string) => {
    for (let i = 0; i < n; i++) patch(i, i + 1, lo, r, hi, R, col);
  };
  const cut = 0.005;
  ring(rows[0], 0, rows[0], girth(rows[0]) - cut, black);
  for (const [k, y] of rows.entries()) {
    const top = rows[k + 1];
    if (top === undefined) break;
    ring(y, girth(y) - cut, top, girth(top) - cut, black);
    for (let j = 0; j < n; j += 2) {
      const olive = ['#525e42', '#5b6749', '#4b573c'][(j * 3 + k) % 3]!;
      const [lo, hi] = [y + 0.003, top - 0.003],
        shoulder = hi - 0.007;
      for (const [a, b] of [
        [j + 0.12, j + 1],
        [j + 1, j + 1.88],
      ] as const) {
        patch(a, b, lo, girth(lo), shoulder, girth(shoulder), olive);
        patch(a, b, shoulder, girth(shoulder), hi, girth(hi) - 0.002, '#848f69');
      }
    }
  }
  // The amber band round its shoulder, then the neck.
  ring(0.041, girth(0.041), 0.043, girth(0.043) + 0.002, '#8d480f');
  ring(0.043, girth(0.043) + 0.002, 0.058, girth(0.058) + 0.002, '#e08d26');
  ring(0.058, girth(0.058) + 0.002, 0.06, 0.05, '#f5b34a');
  ring(0.06, 0.061, 0.066, 0.058, steel);
  ring(0.066, 0.058, 0.066, 0.036, dark);
  ring(0.066, 0.036, 0.084, 0.031, dark);
  function block(x: number, y: number, z: number, w: number, h: number, d: number, col: string, hi = steel) {
    const p = (i: number, j: number, k: number): Point => [x + (i * w) / 2, y + (j * h) / 2, z + (k * d) / 2];
    for (const q of [-1, 1]) {
      plate(p(-1, -1, q), p(1, -1, q), p(1, 1, q), p(-1, 1, q), col);
      plate(p(q, -1, -1), p(q, -1, 1), p(q, 1, 1), p(q, 1, -1), dark);
      plate(p(-1, q, -1), p(1, q, -1), p(1, q, 1), p(-1, q, 1), q > 0 ? hi : dark);
    }
  }
  // The head, and on its near face the ember that shows the pin is out.
  block(-0.002, 0.0965, 0.002, 0.062, 0.025, 0.06, '#4a545b', edge);
  block(-0.016, 0.0965, 0.034, 0.021, 0.013, 0.006, armed ? '#ff572b' : dark);
  if (!latched) return;
  // The spoon: over the head and down the shell, with a rib along it.
  const spine = [
    [-0.022, 0.114],
    [0.037, 0.114],
    [0.083, 0.064],
    [0.086, -0.02],
  ] as const;
  for (const [k, [x, y]] of spine.entries()) {
    const next = spine[k + 1];
    if (!next) break;
    const [X, Y] = next;
    for (const [half, up, col] of [
      [0.019, 0, k === 0 ? steel : '#69757a'],
      [0.005, 0.002, '#d1d5ca'],
    ] as const)
      plate([x + up, y + up, half], [X + up, Y + up, half], [X + up, Y + up, -half], [x + up, y + up, -half], col);
  }
}

/** A thrown frag as the game holds it: where it is, how old, its heading and its bounces' ages. */
export interface Frag {
  x: number;
  y: number;
  z: number;
  age: number;
  yaw: number;
  pitch: number;
  hits: readonly { readonly age: number }[];
}

// The body's angular velocity decays following contact.
/** Where a point of a thrown grenade is in the world, as it spins. */
export function spun(F: Frag): (pos: Point) => Point {
  const { x, y, z, age: t, yaw, pitch } = F,
    first = F.hits[0]?.age ?? 0.65;
  const flight = Math.min(t, first),
    rest = Math.max(0, t - first);
  const spin = flight * 11.1 + (1 - Math.exp(-rest * 4.4)) * 1.34;
  // It leaves turned as the hand held it: its head to the left, its spoon up.
  const rot = fragBasis(1.365 + 0.3 * spin, 0.633 + 0.36 * spin, 1.349 + pitch - spin);
  const u = Math.cos(yaw),
    v = Math.sin(yaw);
  return (pos) => {
    const [a, b, c] = rot(pos);
    return [x + a * u - c * v, y + b, z + a * v + c * u];
  };
}

// Keep the split-off lever separate from the one live gameplay projectile.
/** The thrown frag through `g`: the spinning shell, its fuse light, and the spoon flying off it. */
export function fragWorld(g: G, F: Frag, steady = false): void {
  const { x, y, z, age: t, yaw } = F,
    [u, v] = [Math.cos(yaw), Math.sin(yaw)],
    world = spun(F);
  // The shell emerges from palm shadow into scene light during the first
  // few ticks. Quantized brightness keeps the world renderer color cache bounded.
  const shadow = 1 - 0.05 * round(8 * clamp(1 - t / 0.14) ** 2);
  const shade = (hex: string) => {
    if (shadow === 1) return hex;
    const k = parseInt(hex.slice(1), 16);
    return round((k >> 16) * shadow) * 65536 + round(((k >> 8) & 255) * shadow) * 256 + round((k & 255) * shadow);
  };
  fragBody(true, (a, b, c, d, col) => g.quad(world(a), world(b), world(c), world(d), shade(col)), t < 0.036);
  const e = world([-0.016, 0.0965, 0.037]);
  if (!steady) g.glow(...e, 0.094, '#ff7325', 0.35 + 0.17 * Math.sin(t * 24));
  if (t >= 0.036 && t < 0.36) {
    const k = t - 0.036,
      side = 0.069 + 1.82 * k,
      up = 0.037 + 0.81 * k - 5.23 * k * k;
    const r = 1 - k / 0.324,
      xz = 0.036 * Math.sin(18 * k);
    const pt = (l: number): Point => [
      x + side * u - v * 0.22 * k + l * xz * u,
      y + up + l * 0.047 * Math.cos(k * 18),
      z + side * v + u * 0.22 * k + l * xz * v,
    ];
    g.rod(pt(-r), pt(r), 0.009 * r, '#858b86', 5);
  }
}

/** An intact, pinned shell laid flat in the wreck's demolition case. */
export function storedFrag(g: G, x: number, y: number, z: number) {
  const point = ([u, v, w]: Point): Point => [x + u, y + w, z - v];
  fragBody(false, (a, b, c, d, col) => g.quad(point(a), point(b), point(c), point(d), col));
}
