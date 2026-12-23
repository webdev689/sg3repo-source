// Flat light in the scene's own depth buffer, turned to face the eye: the Flicker's beam and every rifle's aim line.
import { lerpPoint } from '../field/kit.ts';
import type { G, Point } from '../render/g.ts';
import { basis } from '../render/geometry.ts';
import { cos, hypot, max, min, sin } from './shared.ts';

export const right = (yaw: number): Point => [cos(yaw), 0, sin(yaw)];
export const along = (p: Point, dir: Point, d: number): Point => [
  p[0] + dir[0] * d,
  p[1] + dir[1] * d,
  p[2] + dir[2] * d,
];
export const delta = (a: Point, b: Point): Point => [a[0] - b[0], a[1] - b[1], a[2] - b[2]];
export const dot = (a: Point, b: Point) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2];
export const eye = (g: G): Point => [g.cam.x, g.cam.y, g.cam.z];

// Keep the three ribbons beside one another in the plane facing the eye.
// Nested opaque cylinders would hide the white core at every oblique angle.
export function normal(g: G, p: Point, q: Point): Point {
  const [a, b, c] = delta(q, p),
    [x, y, z] = delta(eye(g), p);
  const n: Point = [b * z - c * y, c * x - a * z, a * y - b * x];
  const length = hypot(...n);
  return length < 0.0001 ? right(g.cam.yaw) : [n[0] / length, n[1] / length, n[2] / length];
}

export function ribbon(g: G, p: Point, q: Point, n: Point, lo: number, hi: number, color: string) {
  g.quad(along(p, n, lo), along(p, n, hi), along(q, n, hi), along(q, n, lo), color);
}

/** How far a point is ahead of the lens, less the span no beam may enter. */
export const clearance = (g: G, p: Point) => dot(delta(p, eye(g)), basis(g.cam).F) - 0.62;

// When the pilot lowers into the lane a beam may pass directly through the eye. Trim both tracking and fire
// before they can fill the screen.
export function ahead(g: G, a: Point, b: Point): readonly [a: Point, b: Point, cut: number] | undefined {
  const first = clearance(g, a),
    last = clearance(g, b);
  if (first <= 0 && last <= 0) return;
  if (first < 0) {
    const clipped = lerpPoint(a, b, first / (first - last));
    return [clipped, b, hypot(...delta(clipped, a))];
  }
  return [a, last < 0 ? lerpPoint(a, b, first / (first - last)) : b, 0];
}

/** How a line of aim is drawn: half its width in metres, the least of it for each metre from the eye, its dashes
 *  while it follows, then its edge and core once it holds. */
export interface AimInk {
  readonly width: number;
  readonly least: number;
  readonly seeking: string;
  readonly edge: string;
  readonly core: string;
}

/** The line a shot will take. Tracking has visible gaps, and only the authoritative lock closes them. `travel` is how
 *  far along the whole line `a` stands, and `offset` how far its dashes have run. */
export function aimLine(g: G, a: Point, b: Point, ink: AimInk, locked: boolean, travel: number, offset: number) {
  const length = hypot(...delta(b, a));
  if (length < 0.001) return;
  const n = normal(g, a, b);
  function stroke(p: Point, q: Point, color: string, share = 1) {
    const [v, w] = [p, q].map((end) => share * max(ink.width, ink.least * hypot(...delta(end, eye(g)))));
    g.quad(along(p, n, -v!), along(p, n, v!), along(q, n, w!), along(q, n, -w!), color);
  }
  if (locked) stroke(a, b, ink.edge, 0.9);
  for (let j = (offset % 0.32) - (travel % 0.32) - 0.32; j < length; j += 0.32) {
    if (j + 0.125 <= 0) continue;
    const p = lerpPoint(a, b, max(j / length, 0)),
      q = lerpPoint(a, b, min((j + 0.125) / length, 1));
    stroke(p, q, locked ? ink.core : ink.seeking);
  }
}
