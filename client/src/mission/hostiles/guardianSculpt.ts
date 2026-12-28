// The Bulwark source rig's native axes are right, up and forward, in atlas pixels.
// Keep the R7 pigment ramps in packed canvas order until the last vertex write.
import { shade } from './bossInk.ts';
export { shade };
export type Ramp = readonly number[];
export type V = [number, number, number];
export const add = (a: V, b: V): V => [a[0] + b[0], a[1] + b[1], a[2] + b[2]];
export const sub = (a: V, b: V): V => [a[0] - b[0], a[1] - b[1], a[2] - b[2]];
export const mul = (a: V, f: number): V => [a[0] * f, a[1] * f, a[2] * f];
export const unit = (a: V) => mul(a, 1 / (Math.hypot(...a) || 1));
export const cross = (a: V, b: V): V => [
  a[1] * b[2] - a[2] * b[1],
  a[2] * b[0] - a[0] * b[2],
  a[0] * b[1] - a[1] * b[0],
];
export const lerp = (a: V, b: V, t: number): V => [
  a[0] + (b[0] - a[0]) * t,
  a[1] + (b[1] - a[1]) * t,
  a[2] + (b[2] - a[2]) * t,
];
const { sin, cos, PI, max, min } = Math;
const up: V = [0, 1, 0];
const back: V = [0, 0, 1];
const rings = new Map<number, [number, number][]>();
function circle(n: number) {
  let ring = rings.get(n);
  if (!ring) {
    ring = Array.from({ length: n }, (_, i) => [cos((2 * PI * i) / n), sin((2 * PI * i) / n)]);
    rings.set(n, ring);
  }
  return ring;
}
// Two broad values across a plate and a narrow cold return on the far bevel.
const level = (x: number, y: number, z: number) =>
  3.55 + 2.38 * (-0.5 * x + 0.81 * y + 0.32 * z) + 1.15 * max(0, -z - 0.3);
const radial = (p: V, d: V, r: number): V => [p[0] + r * d[0], p[1] + r * d[1], p[2] + r * d[2]];
function perpendicular(a: V, b: V, n: number) {
  const axis = unit(sub(b, a)),
    u = unit(cross(axis, Math.abs(axis[2]) > 0.96 ? up : back)),
    v = cross(axis, u);
  return circle(n).map(([s, c]): V => [s * u[0] + c * v[0], s * u[1] + c * v[1], s * u[2] + c * v[2]]);
}
/** Emit indexed colors as a single reusable model. UV distances are in native texels per rig unit. */
export class Sculpt {
  private storage = new Float32Array(24 * 4096);
  private length = 0;
  reset() {
    this.length = 0;
  }
  vertices() {
    return this.storage.subarray(0, this.length);
  }
  private vertex(p: V, color: number, u: number, v: number) {
    const a = this.storage,
      i = this.length;
    a[i] = p[0];
    a[i + 1] = max(0, p[1]);
    a[i + 2] = p[2];
    a[i + 3] = (color & 255) / 255;
    a[i + 4] = ((color >>> 8) & 255) / 255;
    a[i + 5] = ((color >>> 16) & 255) / 255;
    a[i + 6] = u;
    a[i + 7] = v;
    this.length += 8;
  }
  tri(a: V, b: V, c: V, color: number) {
    if (this.length + 24 > this.storage.length) {
      const bigger = new Float32Array(this.storage.length * 2);
      bigger.set(this.storage);
      this.storage = bigger;
    }
    // Fixed coordinates on each facet keep the small chips attached through a turn.
    const salt = (this.length / 24) % 61;
    const u = (1 + ((salt * 23) % 32)) / 64,
      v = (1 + ((salt * 7) % 32)) / 64;
    const span = (p: V) => min(30, Math.abs(p[0] - a[0]) + Math.abs(p[1] - a[1]) + Math.abs(p[2] - a[2])) / 64;
    this.vertex(a, color, u, v);
    this.vertex(b, color, u + span(b), v);
    this.vertex(c, color, u, v + span(c));
  }
  gem(p: V, rx: number, ry: number, rz: number, pal: Ramp, gain = 0, n = 6) {
    const top: V = [p[0], p[1] + ry, p[2]],
      bottom: V = [p[0], p[1] - ry, p[2]];
    const ring = circle(n);
    const cap = (i: number, y: number, r: number): V => [
      p[0] + rx * ring[i]![0] * r,
      p[1] + ry * y,
      p[2] + rz * ring[i]![1] * r,
    ];
    let a = cap(n - 1, 0.32, 0.94),
      b = cap(n - 1, -0.46, 0.83);
    for (let i = 0; i < n; i++) {
      const c = cap(i, 0.32, 0.94),
        d = cap(i, -0.46, 0.83),
        [x, z] = ring[i]!,
        k = level(x, 0, z) + gain;
      this.tri(a, top, c, shade(pal, k + 1.42));
      this.tri(a, c, b, shade(pal, k + 0.4));
      this.tri(b, c, d, shade(pal, k - 0.38));
      this.tri(b, d, bottom, shade(pal, k - 1.75));
      a = c;
      b = d;
    }
  }
  rod(a: V, b: V, r: number, t: number, pal: Ramp, gain = 0, n = 5) {
    const edges = perpendicular(a, b, n);
    let lo = radial(a, edges[n - 1]!, r),
      hi = radial(b, edges[n - 1]!, t);
    for (const d of edges) {
      const x = radial(a, d, r),
        y = radial(b, d, t),
        k = level(...d) + gain;
      if (r > 0) this.tri(lo, x, hi, shade(pal, k - 0.24));
      if (t > 0) this.tri(hi, x, y, shade(pal, k + 0.3));
      lo = x;
      hi = y;
    }
  }
  shard(a: V, b: V, r: number, pal: Ramp, gain = 0, n = 5) {
    const e = perpendicular(a, b, n);
    const ring = e.map((d) => radial(lerp(a, b, 0.46 + 0.16 * d[1]), d, 0.78 * r));
    let from = radial(a, e[n - 1]!, r),
      h = ring[n - 1]!;
    for (let i = 0; i < n; i++) {
      const d = e[i]!,
        x = radial(a, d, r),
        y = ring[i]!,
        k = level(...d) + gain;
      this.tri(from, x, h, shade(pal, k - 1.48));
      this.tri(h, x, y, shade(pal, k - 0.15));
      this.tri(h, y, b, shade(pal, k + 1.26));
      from = x;
      h = y;
    }
  }
  line(a: V, b: V, r: number, color: number) {
    const e = perpendicular(a, b, 3);
    let p = radial(a, e[2]!, r),
      q = radial(b, e[2]!, r);
    for (const d of e) {
      const x = radial(a, d, r),
        y = radial(b, d, r);
      this.tri(p, x, q, color);
      this.tri(q, x, y, color);
      p = x;
      q = y;
    }
  }
}
