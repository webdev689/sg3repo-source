// The shots of a film: each a camera going from one place to another and from one thing looked at to another. Under
// reduced motion each holds still.
import type { Camera, Point } from '../render/g.ts';
import { atan2, clamp, hypot, mix } from './shared.ts';

/** `P` is a place as the film counts it: on a mission's own ground, or by a landmark. */
export interface Shot<P = Point> {
  readonly until: number;
  readonly from: readonly [P, P];
  readonly to: readonly [P, P];
  readonly fov: number;
  /** How far along it is held where nothing may move. */
  readonly still?: number;
}

/** The heading and the pitch from one place to another. */
export function toward(from: Point, to: Point) {
  const [x, y, z] = [to[0] - from[0], to[1] - from[1], to[2] - from[2]];
  return { yaw: atan2(x, -z), pitch: atan2(y, hypot(x, z)) };
}

/** The camera `u` seconds into a film of these shots, `at` telling where each place is. */
export function shoot<P>(shots: readonly Shot<P>[], u: number, steady: boolean, at: (place: P) => Point): Camera {
  const found = shots.findIndex((each) => u < each.until),
    n = found < 0 ? shots.length - 1 : found,
    shot = shots[n]!,
    began = n ? shots[n - 1]!.until : 0;
  const k = steady ? (shot.still ?? 0.5) : clamp((u - began) / (shot.until - began));
  // Away gently and to rest gently, but never at a standstill in the middle.
  const f = mix(k, k * k * (3 - 2 * k), 0.6);
  const [p, q] = [at(shot.from[0]), at(shot.from[1])];
  const [first, last] = [toward(p, at(shot.to[0])), toward(q, at(shot.to[1]))];
  return {
    x: mix(p[0], q[0], f),
    y: mix(p[1], q[1], f),
    z: mix(p[2], q[2], f),
    yaw: mix(first.yaw, last.yaw, f),
    pitch: mix(first.pitch, last.pitch, f),
    fov: shot.fov,
  };
}
