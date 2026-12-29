// Scene geometry for the new attacks. All effects have a fixed lifespan on
// the room clock and share the depth buffer with the actor, cover and hands.
import type { G, Point } from '../render/g.ts';
import { lerpPoint } from '../field/kit.ts';
import { ahead, clearance, normal, ribbon } from './ribbon.ts';
import { clamp, cos, ease, max, pi, sin } from './shared.ts';

export const up = (p: Point, h: number): Point => [p[0], p[1] + h, p[2]];
export const out = (p: Point, yaw: number, r: number, h = 0): Point => [
  p[0] + sin(yaw) * r,
  p[1] + h,
  p[2] + cos(yaw) * r,
];

export function flare(g: G, p: Point, size: number, tint: string, amount: number, steady: boolean) {
  if (amount <= 0 || clearance(g, p) < 0) return;
  g.glow(...p, size, tint, (steady ? 0.37 : 0.82) * amount);
  if (!steady) g.glow(...p, size * 0.32, '#fff1c4', 1.2 * amount);
}

export function crystal(g: G, root: Point, tip: Point, r: number, color: string, yaw: number) {
  const center = lerpPoint(root, tip, 0.31);
  let last = out(center, yaw, r);
  for (let j = 1; j <= 4; j++) {
    const side = out(center, yaw + (j * pi) / 2, r);
    g.tri(last, root, side, j % 2 ? '#331e32' : '#602632');
    g.tri(last, side, tip, j === 1 ? '#ffdcc1' : j === 2 ? color : j === 3 ? '#6f2940' : '#ae3543');
    last = side;
  }
}

/** Broken, depth-tested particles, with a gravity arc and a stationary seed.
 * No persistent effect state or per-particle updates during a pause. */
export function shards(g: G, p: Point, u: number, r: number, color: string, steady: boolean, seed = 0) {
  if (steady || u < 0 || u >= 1) return;
  const n = g.cam.economy ? 4 : 10;
  for (let i = 0; i < n; i++) {
    const a = i * 2.4 + seed * 1.73;
    const distance = r * (0.66 + 0.29 * sin(7 * a));
    const at = (t: number) => out(p, a, distance * t, 0.04 + 4 * t * (1 - t) * r * (0.38 + 0.23 * cos(a * 3)));
    const v = at(u),
      w = at(max(0, u - 0.11));
    if (clearance(g, v) < 0) continue;
    g.tri(v, w, out(w, a + pi / 2, (0.014 + 0.02 * r) * (1 - u)), i % 3 ? color : '#ffc697');
  }
}

export function filament(g: G, p: Point, q: Point, tint: string, r: number, core = true) {
  const ends = ahead(g, p, q);
  if (!ends || r < 0.0005) return;
  const [start, finish] = ends,
    axis = normal(g, start, finish);
  if (core) {
    ribbon(g, start, finish, axis, -r, -0.29 * r, tint);
    ribbon(g, start, finish, axis, 0.29 * r, r, tint);
    ribbon(g, start, finish, axis, -0.29 * r, 0.29 * r, '#fff3c6');
  } else ribbon(g, start, finish, axis, -r, r, tint);
}

export function lash(
  g: G,
  from: Point,
  to: Point,
  yaw: number,
  amount: number,
  t: number,
  scale: number,
  tint: string,
) {
  const n = g.cam.economy ? 6 : 12;
  let last = from;
  for (let j = 1; j <= n; j++) {
    const u = j / n;
    const bow = sin(pi * u) * scale;
    const point = out(
      lerpPoint(from, to, u * amount),
      yaw + pi / 2,
      bow * sin(7 * u - 10 * t) * 0.25,
      bow * (0.34 + 0.17 * sin(8 * u + 6 * t)),
    );
    const rad = scale * (0.077 - 0.052 * u);
    const clipped = ahead(g, last, point);
    if (clipped) {
      const [a, b] = clipped;
      g.rod(a, b, rad, j % 2 ? '#692339' : '#943049', 4);
      g.rod(up(a, rad), up(b, rad), rad * 0.28, tint, 3);
      if (j % 3 === 2) crystal(g, b, out(b, yaw + pi / 2, 0.1 * scale, 0.18 * scale), 0.053 * scale, tint, t);
    }
    last = point;
  }
}

/** The hot edge sweeps the arc ahead of its fading afterimage. */
export function claw(g: G, p: Point, yaw: number, r: number, u: number, rise: number, tint: string, side = 1) {
  if (u <= 0 || u >= 1) return;
  const point = (v: number) => {
    const d = ease(v) - 0.5;
    return out(p, yaw + d * side * 1.96, r * (0.91 + 0.09 * sin(pi * v)), -d * rise);
  };
  let last = point(u);
  for (let i = 1; i <= 6; i++) {
    const next = point(clamp(u - i * 0.071));
    filament(g, last, next, tint, (7 - i) * 0.007 * sin(pi * u), i < 3);
    last = next;
  }
}
