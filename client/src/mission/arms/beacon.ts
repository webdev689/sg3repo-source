// The transmat beacon, as The Hollow Orbit's `arms/arms.js` draws it: one machined housing, rasterised on the hand's
// pixel grid as the hand throws it, and built through `g` once it flies and lands.
import type { G, Point } from '../render/g.ts';
import { release } from './guns.ts';
import { clamp } from './painter.ts';
import { live, page, rawCel, shown } from './sheets.ts';

const round = Math.round;
type Face = (a: Point, b: Point, c: Point, d: Point, col: string) => void;

// A single set of machined surfaces feeds the 192px attachment pass and
// the world renderer. Local +Z is the cap under the thumb. All units in m.
const tau = 2 * Math.PI;
function housing(power: number, face: Face) {
  const sides = 16,
    step = tau / sides;
  const p = (r: number, a: number, z: number): Point => [r * Math.cos(a), r * Math.sin(a), z];
  const surface = (
    lo: number,
    hi: number,
    r: number,
    R: number,
    tint: string | ((i: number) => string),
    begin = 0,
    end = sides,
  ) => {
    for (let i = begin; i < end; i++) {
      const a = i * step,
        b = (i + 1) * step;
      face(p(r, a, lo), p(r, b, lo), p(R, b, hi), p(R, a, hi), typeof tint === 'string' ? tint : tint(i));
    }
  };
  const ring = (z: number, r: number, R: number, color: string) => surface(z, z, r, R, color);
  const dark = '#0b121c',
    edge = '#8899a6',
    shell = '#354456',
    lip = '#61707f';
  const ion = power > 2 ? '#9cfcff' : power > 1 ? '#39cbdc' : power ? '#ffb653' : '#ae713f';
  const dim = power > 1 ? '#267787' : '#6e4c39';
  const belt = (l: number, h: number, r: number, c: string) => surface(l, h, r, r, c);
  // Blackened ballast, stepped tail, twin ceramic collars and six-piece lock.
  ring(-0.096, 0, 0.068, dark);
  surface(-0.096, -0.088, 0.068, 0.083, lip);
  belt(-0.088, -0.071, 0.083, shell);
  belt(-0.071, -0.059, 0.081, ion);
  belt(-0.059, 0.055, 0.077, dark);
  belt(0.055, 0.069, 0.084, ion);
  belt(0.069, 0.083, 0.089, shell);
  surface(0.083, 0.092, 0.089, 0.076, edge);
  ring(0.092, 0.076, 0.061, dark);
  ring(0.0925, 0.061, 0.051, ion);
  ring(0.093, 0.051, 0.045, dim);
  ring(0.0935, 0.045, 0, dark);
  for (let i = 0; i < sides; i++) {
    const a = (i + 0.08) * step,
      b = (i + 0.92) * step;
    const strip = (l: number, h: number, r: number, R: number, c: string) =>
      face(p(r, a, l), p(r, b, l), p(R, b, h), p(R, a, h), c);
    const armor = i % 4 === 1 ? '#a0aaad' : i % 2 === 0 ? '#253141' : '#435362';
    strip(-0.059, -0.047, 0.077, 0.087, edge);
    strip(-0.047, 0.043, 0.087, 0.087, armor);
    strip(0.043, 0.055, 0.087, 0.077, lip);
    // Cutouts in the longitudinal rails are inset between steel shoulders.
    if (i % 2 === 0) {
      strip(-0.033, 0.028, 0.088, 0.088, dark);
      strip(-0.019, 0.014, 0.089, 0.089, power >= 2 ? dim : '#49616c');
      const l = (i + 0.27) * step,
        r = (i + 0.73) * step;
      face(p(0.09, l, -0.019), p(0.09, r, -0.019), p(0.09, r, 0.014), p(0.09, l, 0.014), power > 1 ? ion : '#66848c');
    } else {
      strip(-0.041, -0.031, 0.088, 0.088, '#111d29');
      strip(-0.021, -0.015, 0.088, 0.088, '#323a43');
      strip(-0.008, -0.002, 0.088, 0.088, '#323a43');
      strip(0.017, 0.032, 0.088, 0.088, i % 4 === 1 ? '#c58542' : '#222d39');
    }
    if (i % 4 === 0) {
      strip(0.074, 0.094, 0.091, 0.07, '#263442');
      strip(0.094, 0.094, 0.069, 0.059, '#263442');
    }
    if (i % 4 === 3) strip(0.094, 0.094, 0.072, 0.063, '#c4823a');
  }
  // Signal diamond. A copper retainer separates the dark lens from the ring.
  for (let i = 0; i < 4; i++) {
    const a = (i * Math.PI) / 2,
      b = a + Math.PI / 2;
    face(
      p(0.036, a, 0.095),
      p(0.036, b, 0.095),
      p(0.016, b, 0.095),
      p(0.016, a, 0.095),
      power > 1 ? '#e4ffff' : '#ffc56e',
    );
  }
}

// Rotation around the long axis, barrel tilt, wrist roll and end-over-end
// spin. The same basis is used on both sides of the release.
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

// Quantize just the prop to the same pixel grid as the original hands.
// Depth testing avoids painter-order pops where the guard crosses the cap.
const lens = page(64, 64),
  film = lens.createImageData(64, 64),
  zbuf = new Float32Array(4096);
const paintCache = new Map<string, number[]>();
function attachment(tilt: number, roll: number, twist: number, power: number, size: number) {
  film.data.fill(0);
  zbuf.fill(-1);
  const rot = axes(tilt, roll, twist, 0),
    k = 184 * size;
  const screen = (pt: Point): Point => {
    const [x, y, z] = rot(pt);
    return [31.5 + k * x, 31.5 - k * y, z];
  };
  function shade(a: Point, b: Point, c: Point, col: string): Point {
    const dx = b[0] - a[0],
      dy = b[1] - a[1],
      dz = (b[2] - a[2]) * k;
    const ex = c[0] - a[0],
      ey = c[1] - a[1],
      ez = (c[2] - a[2]) * k;
    const X = dy * ez - ey * dz,
      Y = ex * dz - dx * ez,
      Z = dx * ey - dy * ex;
    const sun = ((Z < 0 ? -1 : 1) * (0.26 * X - 0.72 * Y + 0.62 * Z)) / (Math.hypot(X, Y, Z) || 1);
    if (!paintCache.has(col))
      paintCache.set(
        col,
        [1, 3, 5].map((i) => parseInt(col.slice(i, i + 2), 16)),
      );
    const [r, g, b1] = paintCache.get(col)! as [number, number, number];
    const light = b1 > 195 || r > 210 ? 1 : 0.5 + Math.round(Math.max(0, sun) * 4) * 0.161;
    return [r * light, g * light, b1 * light];
  }
  function tri(a: Point, b: Point, c: Point, rgb: Point) {
    const [x, y, z] = a,
      u = b[0] - x,
      v = b[1] - y,
      l = c[0] - x,
      m = c[1] - y,
      det = u * m - l * v;
    if (Math.abs(det) < 1e-5) return;
    const x0 = Math.max(0, Math.ceil(Math.min(x, b[0], c[0]))),
      x1 = Math.min(63, Math.max(x, b[0], c[0]));
    const y0 = Math.max(0, Math.ceil(Math.min(y, b[1], c[1]))),
      y1 = Math.min(63, Math.max(y, b[1], c[1]));
    for (let j = y0; j <= y1; j++)
      for (let i = x0; i <= x1; i++) {
        const s = ((i - x) * m - (j - y) * l) / det,
          t = ((j - y) * u - (i - x) * v) / det;
        if (s < -0.0001 || t < -0.0001 || s + t > 1.0001) continue;
        const d = z + (b[2] - z) * s + (c[2] - z) * t,
          idx = j * 64 + i;
        if (zbuf[idx]! > d) continue;
        zbuf[idx] = d;
        const base = idx * 4;
        for (let a = 0; a < 3; a++) film.data[base + a] = rgb[a]!;
        film.data[base + 3] = 255;
      }
  }
  housing(power, (A, B, C, D, col) => {
    const a = screen(A),
      b = screen(B),
      c = screen(C),
      d = screen(D),
      rgb = shade(a, b, c, col);
    tri(a, b, c, rgb);
    tri(a, c, d, rgb);
  });
  lens.putImageData(film, 0, 0);
  return rot([0, 0, 0.092]).map((v) => v * k);
}

// time, centre in 192 x 108, scale, wrist pitch, exposed drawing,
// foreshortening, collar rotation. Last three grips converge to launch.
const endGrip = [0.56, 0.88, 0.18] as const;
const throwKeys = [
  [0.125, 61, 138, 0.97, 0.42, 5, 0.53, -0.23],
  [0.18, 60, 110, 1, 0.4, 5, 0.54, -0.22],
  [0.23, 61, 88, 1, 0.32, 6, 0.55, -0.2],
  [0.28, 64, 72, 1, 0.225, 6, 0.59, -0.17],
  [0.32, 67, 65, 1, 0.17, 7, 0.63, -0.13],
  [0.356, 68, 63, 1, 0.15, 7, 0.66, -0.08],
  [0.39, 68, 65, 1, 0.15, 8, 0.7, 0.035],
  [0.423, 67, 64, 1, 0.17, 9, 0.73, 0.17],
  [0.46, 64, 65, 1.02, 0.19, 9, 0.74, 0.25],
  [0.51, 56, 70, 1.04, 0.32, 10, 0.78, 0.3],
  [0.547, 51, 74, 1.055, 0.39, 10, 0.82, 0.29],
  [0.571, 50, 75, 1.052, 0.41, 10, 0.81, 0.275],
  [0.593, 53, 74, 1.015, 0.46, 11, 0.76, 0.25],
  [0.614, 60, 69, 0.94, 0.51, 11, 0.68, 0.22],
  [0.634, 70, 63, 0.811, 0.54, 11, 0.61, 0.2],
  [0.65, 78, 59, 0.712, 0.56, 5, 0.575, 0.19],
  [0.66, release.x / 4, release.y / 4, 0.67, 0.56, 4, endGrip[0], endGrip[2]],
  [0.687, 86, 55, 0.665, 0.545, 2, 0.51, 0.18],
  [0.715, 88, 55, 0.7, 0.52, 1, 0.5, 0.17],
  [0.747, 86, 58, 0.715, 0.5, 0, 0.5, 0.17],
  [0.79, 82, 63, 0.74, 0.45, 0, 0.46, 0.13],
  [0.834, 76, 72, 0.8, 0.37, 0, 0.44, 0.1],
  [0.88, 68, 85, 0.89, 0.33, 0, 0.42, 0.09],
  [0.928, 61, 104, 0.95, 0.28, 1, 0.4, 0.08],
  [0.965, 54, 126, 1, 0.25, 2, 0.38, 0],
  [1, 53, 155, 1, 0.23, 2, 0.38, 0],
];

/** The hand that throws the beacon, `age` seconds into the throw, over the weapon on `ctx`. */
export function cast(ctx: OffscreenCanvasRenderingContext2D, age: number, steady?: boolean): void {
  if (age < throwKeys[0]![0]! || age >= 1) return;
  const i = throwKeys.findIndex((a) => a[0]! > age),
    a = throwKeys[i - 1]!,
    b = throwKeys[i]!;
  const u = (age - a[0]!) / (b[0]! - a[0]!),
    mix = (n: number) => a[n]! + (b[n]! - a[n]!) * u;
  const x = round(mix(1)),
    y = round(mix(2)),
    s = mix(3),
    pitch = mix(4),
    open = age >= 0.66;
  const power = age < 0.28 ? 0 : age < 0.355 ? 1 : age < 0.387 ? 2 : 3;
  const c = rawCel;
  c.clearRect(0, 0, 192, 108);
  const tilt = mix(6),
    roll = 0.32 + pitch;
  let offset;
  if (!open) {
    offset = attachment(tilt, roll, mix(7), power, s);
    c.drawImage(lens.canvas, x - 32, y - 32);
  } else offset = axes(tilt, roll, mix(7), 0)([0, 0, 0.092]).map((v) => v * 184 * s);
  const px = round(x + offset[0]!),
    py = round(y - offset[1]!);
  c.save();
  c.translate(px, py);
  c.rotate(-pitch);
  c.scale(s, s);
  c.drawImage(live!.hand![a[5]!]!, -122, -52);
  c.restore();
  if (power >= 2 && !open) {
    const shine = steady ? 0.09 : 0.14 + 0.26 * Math.max(0, 1 - Math.abs(age - 0.391) * 16);
    const grad = c.createRadialGradient(px, py, 1, px, py, 19 * s);
    grad.addColorStop(0, 'rgba(95,229,240,' + shine + ')');
    grad.addColorStop(1, 'rgba(34,188,210,0)');
    c.fillStyle = grad;
    c.fillRect(px - 23, py - 23, 46, 46);
  }
  ctx.drawImage(c.canvas, 0, 0, 768, 432);
  shown.last = '';
}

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
  housing(3, (a, b, c, d, col) => g.quad(world(a), world(b), world(c), world(d), col));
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
