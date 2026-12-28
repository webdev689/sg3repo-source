// What every part of the wreck shares: the short Math names, the cold-ship palette, the seeded generator, the tint,
// the rope every cable, sinew and membrane edge is built from, and a room's light.
import type { Colour, G, Point } from '../render/g.ts';

/** A point the wreck builds, and may still move before drawing it, metres. */
export type P3 = [number, number, number];

/** Math, by the short names the wreck's lines use. */
export const { PI, sin, cos, abs, floor, min, max } = Math,
  TAU = PI * 2;

/** The ship's working finishes, beside the insignia's five. */
export const black = '#0b121b',
  dark = '#131e2a',
  iron = '#384653',
  edge = '#596b74',
  steel = '#62797d',
  copper = '#725043',
  cold = '#b1e1df',
  warm = '#ffd693';

/** The point `f` of the way from `a` to `b`. */
export const mix = (a: Point, b: Point, f: number): P3 => a.map((x, i) => x + (b[i]! - x) * f) as P3;

/** A seeded generator of numbers in [0, 1): the same seed gives the same run on every machine. */
export function seed(n: number): () => number {
  let a = n | 0;
  return () => {
    a = (Math.imul(a, 1664525) + 1013904223) | 0;
    return (a >>> 0) / 4294967296;
  };
}

/** `col` with each channel scaled by `f`, clamped and rounded. */
export function tint(col: string, f: number): string {
  const c = parseInt(col.slice(1), 16),
    v = (k: number) => min(255, max(0, Math.round(((c >> k) & 255) * f)));
  return '#' + (0x1000000 + (v(16) << 16) + (v(8) << 8) + v(0)).toString(16).slice(1);
}

/** Pigment in contact with a fixed lamp. The geometry cache owns the result,
 *  so a swinging torch or a combat flash still plays over it normally. */
export function reflected(metal: string, lamp: string, amount: number) {
  const base = parseInt(metal.slice(1), 16);
  const source = parseInt(lamp.slice(1), 16);
  const channel = (shift: number) => {
    const a = (base >> shift) & 255;
    const b = (source >> shift) & 255;
    return Math.round(a + (255 - a) * amount * (b / 255) ** 2);
  };
  return (channel(16) << 16) | (channel(8) << 8) | channel(0);
}

/** A room's light, set as the frame's one point light only while the camera is within its `range` along the wreck:
 *  the last light set lights the whole frame, so a room's light set from farther off would put out the lights
 *  beside the camera. */
export function roomLight(g: G, x: number, y: number, z: number, color: Colour, energy: number, range: number): void {
  if (abs(g.cam.z - z) < range) g.light(x, y, z, color, energy, range);
}

/** A cable along `points`: a five-sided rope of radius `r`. */
export function wire(g: G, points: readonly Point[], r: number, c: string): void {
  rope(g, points, r, c, 5);
}

// Shared rings let long cables keep their sweep without interior caps.
/** A tube of `n` sides along `path`, its radius running from `r` to `r * endRatio`, capped at both ends. */
export function rope(g: G, path: readonly Point[], r: number, col: string, n = 5, endRatio = 1): void {
  let basis: number[] | undefined, last: P3[] | undefined;
  const sub = (a: Point, b: Point) => a.map((v, i) => v - b[i]!);
  const norm = (a: number[]) => {
    const h = Math.hypot(...a) || 1;
    return a.map((v) => v / h);
  };
  const cross = (a: number[], b: number[]) => [
    a[1]! * b[2]! - a[2]! * b[1]!,
    a[2]! * b[0]! - a[0]! * b[2]!,
    a[0]! * b[1]! - a[1]! * b[0]!,
  ];
  for (let j = 0; j < path.length; j++) {
    const p = path[j]!,
      d = norm(sub(path[min(j + 1, path.length - 1)]!, path[max(0, j - 1)]!));
    if (!basis || Math.hypot(...cross(d, basis)) < 0.16) basis = abs(d[1]!) < 0.851 ? [0, 1, 0] : [1, 0, 0];
    const v = norm(cross(d, basis)),
      u = norm(cross(v, d));
    basis = u;
    const a = r * (1 + ((endRatio - 1) * j) / (path.length - 1));
    const next = Array.from({ length: n }, (_, i) => {
      const q = (i * TAU) / n;
      return p.map((x, k) => x + a * (cos(q) * u[k]! + sin(q) * v[k]!)) as P3;
    });
    if (last)
      for (let i = 0; i < n; i++) {
        const k = (i + 1) % n;
        g.quad(last[i]!, last[k]!, next[k]!, next[i]!, col);
      }
    if (j === 0 || j === path.length - 1) for (let i = 2; i < n; i++) g.tri(next[0]!, next[i - 1]!, next[i]!, col);
    last = next;
  }
}
