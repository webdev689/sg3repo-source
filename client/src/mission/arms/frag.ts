// The frag grenade, as The Hollow Orbit's `arms/arms.js` draws it: the shell built through `g` once thrown, and the
// two hands that pull its pin and throw it on the 192×108 cel.
import type { G, Point } from '../render/g.ts';
import { fragRelease } from './guns.ts';
import { clamp } from './painter.ts';
import { ARMORY, live, rawCel, shown } from './sheets.ts';

const round = Math.round;
const tau = 2 * Math.PI;
type Plate = (a: Point, b: Point, c: Point, d: Point, col: string) => void;

// The shape is shared across the native forehand layer and world pass.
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
function fragBody(armed: boolean, plate: Plate, latched = true) {
  const steel = '#636e72',
    edge = '#b3b9b1',
    black = '#10171b',
    dark = '#282e2a',
    amber = '#eb9c32';
  const n = 14,
    point = (i: number, r: number, y: number): Point => [Math.sin((i * tau) / n) * r, y, Math.cos((i * tau) / n) * r];
  const patch = (i: number, j: number, l: number, r: number, u: number, R: number, col: string) =>
    plate(point(i, r, l), point(j, r, l), point(j, R, u), point(i, R, u), col);
  const ring = (lo: number, r: number, hi: number, R: number, col: string) => {
    for (let j = 0; j < n; j++) patch(j - 0.5, j + 0.5, lo, r, hi, R, col);
  };
  ring(-0.082, 0, -0.082, 0.038, black);
  ring(-0.082, 0.038, -0.069, 0.055, dark);
  ring(-0.069, 0.055, -0.033, 0.066, black);
  ring(-0.033, 0.066, 0.021, 0.069, black);
  ring(0.021, 0.069, 0.051, 0.057, black);
  ring(0.051, 0.057, 0.068, 0.039, dark);
  const olive = ['#69704f', '#717957', '#636c50', '#747860', '#60694b'];
  const rows = [
    [-0.075, 0.051, -0.045, 0.066],
    [-0.041, 0.069, -0.013, 0.075],
    [-0.009, 0.076, 0.018, 0.074],
    [0.022, 0.073, 0.045, 0.064],
  ] as const;
  for (let j = 0; j < n; j++) {
    const l = j - 0.458,
      r = j + 0.458;
    for (let k = 0; k < 4; k++) {
      const [y, w, h, R] = rows[k]!,
        t = (j * 7 + k * 3) % 5;
      patch(l, r, y, w - 0.006, y + 0.003, w, '#3c4435');
      patch(l, r, y + 0.003, w, h - 0.004, R, olive[t]!);
      patch(l, r, h - 0.004, R, h, R - 0.004, t === 0 ? '#c0bda0' : '#96997b');
      // Side facets close the grooves, retaining a dark line on the silhouette.
      for (const i of [l, r])
        plate(
          point(i, w - 0.008, y),
          point(i, w, y + 0.003),
          point(i, R, h - 0.004),
          point(i, R - 0.009, h),
          i === r ? '#4e543e' : '#373e30',
        );
      if (k === 2 && j % 4 === 0) patch(j - 0.31, j - 0.16, h - 0.017, R + 0.002, h - 0.01, R + 0.002, '#a4a68e');
    }
    patch(l, r, 0.046, 0.062, 0.058, 0.053, j % 5 === 1 ? '#a56b29' : amber);
    patch(l, r, 0.058, 0.053, 0.065, 0.042, '#6f6b49');
  }
  ring(0.064, 0.043, 0.069, 0.039, black);
  ring(0.069, 0.039, 0.075, 0.035, steel);
  ring(0.075, 0.035, 0.079, 0.028, '#222c30');
  ring(0.079, 0.028, 0.094, 0.028, black);
  ring(0.094, 0.028, 0.097, 0, steel);
  // Stamped head, offset spoon and pin boss. Broad flats read at 192 x 108.
  function block(x: number, y: number, z: number, w: number, h: number, d: number, col: string, hi = steel) {
    const p = (i: number, j: number, k: number): Point => [x + (i * w) / 2, y + (j * h) / 2, z + (k * d) / 2];
    for (const q of [-1, 1]) {
      plate(p(-1, -1, q), p(1, -1, q), p(1, 1, q), p(-1, 1, q), col);
      plate(p(q, -1, -1), p(q, -1, 1), p(q, 1, 1), p(q, 1, -1), '#384041');
      plate(p(-1, q, -1), p(1, q, -1), p(1, q, 1), p(-1, q, 1), q > 0 ? hi : dark);
    }
  }
  block(-0.004, 0.091, 0, 0.069, 0.024, 0.052, '#454e50', edge);
  block(-0.017, 0.092, 0.029, 0.024, 0.016, 0.008, black);
  block(-0.017, 0.092, 0.035, 0.012, 0.009, 0.005, armed ? '#ff572b' : edge);
  if (latched) {
    block(0.006, 0.106, 0.001, 0.087, 0.011, 0.044, '#818882', edge);
    const link = (x: number, y: number, X: number, Y: number) => {
      const p = (x: number, y: number, s: number): Point => [x, y, s * 0.02];
      plate(p(x, y, 1), p(X, Y, 1), p(X + 0.009, Y + 0.004, 1), p(x + 0.009, y + 0.004, 1), edge);
      plate(p(x, y, -1), p(X, Y, -1), p(X + 0.009, Y + 0.004, -1), p(x + 0.009, y + 0.004, -1), dark);
      plate(
        p(x + 0.009, y + 0.004, 1),
        p(X + 0.009, Y + 0.004, 1),
        p(X + 0.009, Y + 0.004, -1),
        p(x + 0.009, y + 0.004, -1),
        steel,
      );
    };
    link(0.042, 0.102, 0.078, 0.049);
    link(0.078, 0.049, 0.082, -0.038);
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

// The body's angular velocity decays following contact. Keep the split-off
// lever separate from the one live gameplay projectile.
/** The thrown frag through `g`: the spinning shell, its fuse light, and the spoon flying off it. */
export function fragWorld(g: G, F: Frag, steady = false): void {
  const { x, y, z, age: t, yaw, pitch } = F,
    first = F.hits[0]?.age ?? 0.65;
  const flight = Math.min(t, first),
    rest = Math.max(0, t - first);
  const spin = flight * 11.1 + (1 - Math.exp(-rest * 4.4)) * 1.34;
  const rot = fragBasis(0.53 + 0.3 * spin, 0.44 + 0.36 * spin, -0.13 + pitch - spin);
  const u = Math.cos(yaw),
    v = Math.sin(yaw);
  const world = (pos: Point): Point => {
    const [a, b, c] = rot(pos);
    return [x + a * u - c * v, y + b, z + a * v + c * u];
  };
  // The shell emerges from palm shadow into scene light during the first
  // few ticks. Quantized brightness keeps the world renderer color cache bounded.
  const shadow = 1 - 0.05 * round(8 * clamp(1 - t / 0.14) ** 2);
  const shade = (hex: string) => {
    if (shadow === 1) return hex;
    const k = parseInt(hex.slice(1), 16);
    return round((k >> 16) * shadow) * 65536 + round(((k >> 8) & 255) * shadow) * 256 + round((k & 255) * shadow);
  };
  fragBody(true, (a, b, c, d, col) => g.quad(world(a), world(b), world(c), world(d), shade(col)), t < 0.036);
  const e = world([-0.017, 0.092, 0.035]);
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

// All grip landmarks are in native cel space, relative to the game prop.
// Positive bank rolls to the left. The pin freezes to the separation pose.
function socket(t: number): [number, number] {
  const [, px, py, s, angle] = fragSample(fragKeys, t) as [number, number, number, number, number],
    [u, v] = ARMORY.clasp.ring;
  const c = s * Math.cos(angle),
    d = s * Math.sin(angle);
  return [round(px) + c * u + d * v, round(py) - d * u + c * v];
}
// Time, centre, hand scale, wrist bank, -1 for closed or a release cel.
const fragKeys = [
  [0.1, 133, 142, 1, 0.08, -1],
  [0.148, 127, 113, 1, 0.04, -1],
  [0.19, 117, 94, 1, 0.02, -1],
  [0.224, 110, 84, 1.02, 0.015, -1],
  [0.27, 105, 78, 1.04, 0.018, -1],
  [0.3, 104, 77, 1.045, 0.025, -1],
  [0.33, 104, 77, 1.045, 0.025, -1],
  [0.349, 106, 78, 1.05, 0.05, -1],
  [0.384, 113, 76, 1.06, 0.102, -1],
  [0.421, 126, 71, 1.095, 0.178, -1],
  [0.463, 143, 63, 1.15, 0.205, -1],
  [0.497, 160, 51, 1.19, 0.107, -1],
  [0.526, 171, 38, 1.19, 0.048, -1],
  [0.548, 174, 29, 1.16, -0.025, -1],
  [0.568, 169, 24, 1.108, 0.034, -1],
  [0.587, 158, 22, 1.028, 0.157, -1],
  [0.603, 141, 26, 0.966, 0.305, -1],
  [0.614, 128, 31, 0.904, 0.437, -1],
  [0.62, fragRelease.x / 4, fragRelease.y / 4, 0.92, 0.47, 4],
  [0.636, 109, 41, 0.86, 0.153, 2],
  [0.66, 96, 53, 0.806, 0.125, 1],
  [0.69, 90, 64, 0.781, 0.116, 0],
  [0.727, 90, 71, 0.772, 0.06, 0],
  [0.765, 97, 76, 0.79, -0.01, 0],
  [0.808, 110, 82, 0.835, -0.071, 1],
  [0.847, 122, 93, 0.872, -0.155, 2],
  [0.89, 134, 113, 0.95, -0.25, 3],
  [0.93, 141, 144, 0.98, -0.3, 4],
];
function fragSample(keys: number[][], time: number): number[] {
  const n = keys.findIndex((r) => r[0]! > time);
  if (n === -1) return keys.at(-1)!;
  if (n === 0) return keys[0]!;
  const a = keys[n - 1]!,
    b = keys[n]!,
    f = (time - a[0]!) / (b[0]! - a[0]!);
  return a.map((v, k) => (k === 5 ? v : v + (b[k]! - v) * f));
}
// Left hand crosses the frame, closes onto a nickel ring and pulls clear.
// The offset is relative to the ring while attached. After the pin is
// removed the off hand carries the ring out of view on its own clock.
const pullKeys = [
  [0.152, -60, 79, 0.91, 0.34, 0],
  [0.2, -38, 42, 0.95, 0.31, 0],
  [0.24, -19, 17, 0.94, 0.24, 1],
  [0.27, -7, 4, 0.931, 0.19, 2],
  [0.29, -0.5, 0, 0.93, 0.16, 3],
  [0.335, 0, 0, 0.94, 0.16, 3],
  [0.36, -11, -3, 0.956, 0.125, 3],
  [0.39, -33, 0, 0.97, 0.065, 3],
  [0.43, -61, 10, 1, -0.03, 4],
  [0.477, -88, 24, 1.03, -0.17, 4],
  [0.514, -119, 40, 1.05, -0.24, 4],
];

/** The two hands that pull the frag's pin and throw it, `age` seconds into the throw, over the weapon on `ctx`. */
export function fragCast(ctx: OffscreenCanvasRenderingContext2D, age: number): void {
  if (age < 0.1 || age >= 0.93) return;
  const c = rawCel;
  const [, X, Y, s, angle, pose] = fragSample(fragKeys, age) as [number, number, number, number, number, number];
  const x = round(X),
    y = round(Y),
    out = age >= 0.62;
  const hand = (id: number, cx: number, cy: number, a: number, d: number, right: boolean) => {
    c.save();
    c.translate(round(cx), round(cy));
    c.scale(right ? -d : d, d);
    c.rotate(-a);
    c.drawImage(live!.fragHands![id]!, -210, -52);
    c.restore();
  };
  c.clearRect(0, 0, 192, 108);
  if (!out) {
    const [ox, oy] = ARMORY.clasp.pivot;
    c.save();
    c.translate(x, y);
    c.rotate(-angle);
    c.scale(s, s);
    c.drawImage(live!.clasp!, -ox, -oy);
    c.restore();
  } else {
    // The open hand is mirrored from its own wrist axis.
    // Match the last illustrated forearm angle at the change of cel.
    const bank = age < 0.636 ? 0.235 - (age - 0.62) * 5.125 : angle;
    hand(pose, x + s * 6, y + s * 9, -bank, s, true);
  }
  if (age < 0.514) {
    const locked = 0.335,
      free = age > locked;
    const [, dx, dy, q, a, poseID] = fragSample(pullKeys, age) as [number, number, number, number, number, number];
    const [r, h] = socket(Math.min(age, locked));
    // Track the head until separation. From that point the ring and index
    // move together independently of the throwing wrist's angle and scale.
    const u = round(r - 10 + (free ? dx : 0)),
      v = round(h + 1 + (free ? dy : 0));
    const pin = round(10 + 4 * clamp((age - locked) / 0.02));
    const swing = 1.29 * clamp((age - 0.36) / 0.12) ** 2;
    const across = Math.cos(swing),
      drop = Math.sin(swing);
    for (let i = -2; i <= pin + 1; i++)
      for (let j = -2; j <= pin + 1; j++) {
        const d = i * across + j * drop,
          w = j * across - i * drop;
        if (d < 4 || d > pin || w < -2 || w > 1.5) continue;
        c.fillStyle = w < -1.1 || w > 0.5 ? '#111a1f' : w < -0.2 ? '#bcc2ba' : '#6b7575';
        c.fillRect(u + i, v + j, 1, 1);
      }
    // The far rim passes behind the curled index. Paint just the outer lip
    // over the crook of the finger after contact, leaving the thumb in front.
    const rim = (front: boolean) => {
      for (let j = -6; j <= 6; j++)
        for (let i = -6; i <= 6; i++) {
          const d = i * i + j * j;
          if (d < 15 || d > 38 || (front && (i > -2 || j > 1))) continue;
          c.fillStyle = d < 20 || d > 30 ? '#10181f' : j < -3 ? '#e8ebdf' : j > 2 ? '#647378' : '#9ba7aa';
          c.fillRect(u + i, v + j, 1, 1);
        }
    };
    rim(false);
    if (age >= 0.152) {
      const id = Math.min(3, poseID),
        x0 = free ? 0 : dx,
        y0 = free ? 0 : dy;
      // Pivot the closed pinch around the captured fingertip in cel space.
      const C = q * Math.cos(a),
        S = q * Math.sin(a);
      const du = id === 3 ? 14.8 * S + 0.5 * C : 1,
        dv = id === 3 ? 14.8 * C - 0.5 * S : 10;
      hand(id, u + du + x0, v + dv + y0, a, q, false);
      if (age >= 0.288) rim(true);
    }
  }

  ctx.drawImage(c.canvas, 0, 0, 768, 432);
  shown.last = '';
}

/** An intact, pinned shell laid flat in the wreck's demolition case. */
export function storedFrag(g: G, x: number, y: number, z: number) {
  const point = ([u, v, w]: Point): Point => [x + u, y + w, z - v];
  fragBody(false, (a, b, c, d, col) => g.quad(point(a), point(b), point(c), point(d), col));
}
