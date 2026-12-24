// The shots of the Axis's film: each a camera going from one place to another and from one thing looked at to
// another, on the ground axisStage.ts lays. Under reduced motion each holds still.
import type { Camera, Point } from '../render/g.ts';
import { MARK, STRIKE } from './axisClock.ts';
import type { Ground } from './axisStage.ts';
import { atan2, clamp, hypot, mix, sin } from './shared.ts';

/** Across the road, on past the ring, and up over the ground there. */
type Spot = readonly [across: number, ahead: number, up: number];
interface Shot {
  readonly until: number;
  readonly from: readonly [Spot, Spot];
  readonly to: readonly [Spot, Spot];
  readonly fov: number;
  /** How far along it is held where nothing may move. */
  readonly still?: number;
}

const shots: readonly Shot[] = [
  // The Panther rolls in, past the ring.
  {
    until: 5.1,
    from: [
      [-4.4, 4.2, 1.05],
      [-3.7, 3, 1.3],
    ],
    to: [
      [2.2, -40, 1.7],
      [2.4, -27, 1.5],
    ],
    fov: 0.7,
  },
  // Everybody out, the ring rising ahead of them.
  {
    until: 11.4,
    from: [
      [-2.5, -38.4, 1.75],
      [-1.9, -35, 1.6],
    ],
    to: [
      [1.3, -14, 2.2],
      [0.7, -4, 2.8],
    ],
    fov: 0.84,
  },
  // They walk to it, toward the camera.
  {
    until: 16.8,
    from: [
      [1.3, -17.6, 1.45],
      [0.8, -10.4, 1.5],
    ],
    to: [
      [0.6, -30, 1.35],
      [0.1, -21, 1.45],
    ],
    fov: 0.68,
  },
  // The light goes, and they look up.
  {
    until: 21.2,
    from: [
      [-0.9, -25.8, 0.8],
      [-0.8, -25.2, 0.7],
    ],
    to: [
      [0, -4, 1.8],
      [0, STRIKE, 268],
    ],
    fov: 0.98,
    still: 1,
  },
  {
    until: 28.5,
    from: [
      [-6.6, -34, 1.3],
      [-4.8, -30, 1.9],
    ],
    to: [
      [0, STRIKE, 172],
      [0, STRIKE, 158],
    ],
    fov: 1.14,
  },
  // They run for it, lit from behind the camera.
  {
    until: 31,
    from: [
      [2.6, -7.4, 0.9],
      [2.2, -1.4, 1.05],
    ],
    to: [
      [-0.2, -19, 1.35],
      [0, -10.5, 1.2],
    ],
    fov: 0.74,
  },
  {
    until: 33.3,
    from: [
      [-3.6, -21, 1.1],
      [-3.4, -20.4, 1.2],
    ],
    to: [
      [0, STRIKE, 96],
      [0, STRIKE, 84],
    ],
    fov: 1.08,
  },
  // The wave comes over the ring.
  {
    until: 35.9,
    from: [
      [2.5, -15.8, 1.05],
      [1.9, -14.4, 1.2],
    ],
    to: [
      [-0.2, 8, 4.6],
      [0, 8, 3.2],
    ],
    fov: 0.9,
  },
  // The player alone, whole, with the Axis over them.
  {
    until: 39.4,
    from: [
      [-0.62, -3.1, 0.92],
      [-0.95, -4.4, 0.8],
    ],
    to: [
      [0.35, 0.4, 2.05],
      [0.4, 3, 3.6],
    ],
    fov: 0.86,
  },
  // What the player sees.
  {
    until: 43.4,
    from: [
      [-1.1, 3.2, 2.4],
      [-1, 2.5, 2.2],
    ],
    to: [
      [-0.4, -7.5, 0.95],
      [-0.4, -7.5, 1.05],
    ],
    fov: 0.6,
  },
  {
    until: 47.6,
    from: [
      [-2.6, -12.5, 2.2],
      [-10, -46, 13.5],
    ],
    to: [
      [0, 8, 3.4],
      [0, STRIKE, 84],
    ],
    fov: 1.14,
    still: 1,
  },
  // The three of them turn, and the ring takes the player out of their reach.
  {
    until: 99,
    from: [
      [0.9, -13.4, 0.95],
      [0.7, -12, 1],
    ],
    to: [
      [0, 0, 2.3],
      [0, 0, 1.9],
    ],
    fov: 0.7,
  },
];

function toward(from: Point, to: Point) {
  const [x, y, z] = [to[0] - from[0], to[1] - from[1], to[2] - from[2]];
  return { yaw: atan2(x, -z), pitch: atan2(y, hypot(x, z)) };
}

/** The film's camera `u` seconds in. */
export function shotAt(ground: Ground, u: number, steady: boolean): Camera {
  const n = shots.findIndex((each) => u < each.until),
    shot = shots[n]!,
    began = n ? shots[n - 1]!.until : 0;
  const until = shot.until === 99 ? 52 : shot.until;
  const k = steady ? (shot.still ?? 0.5) : clamp((u - began) / (until - began));
  // Away gently and to rest gently, but never at a standstill in the middle.
  const f = mix(k, k * k * (3 - 2 * k), 0.6);
  const place = ([a, b]: readonly [Spot, Spot]): readonly [Point, Point] => [ground.at(...a), ground.at(...b)];
  const [p, q] = place(shot.from),
    [a, b] = place(shot.to);
  const [first, last] = [toward(p, a), toward(q, b)];
  const jolt = (at: number, long: number) => (u < at || steady ? 0 : Math.exp((at - u) / long));
  const shake = 0.05 * jolt(MARK.strikes, 1.5) + (u < 36 ? 0.03 * jolt(33.2, 9) : 0) + 0.012 * jolt(MARK.shows, 5);
  return {
    x: mix(p[0], q[0], f),
    y: mix(p[1], q[1], f) + 0.6 * shake * sin(u * 71),
    z: mix(p[2], q[2], f),
    yaw: mix(first.yaw, last.yaw, f) + 0.35 * shake * sin(u * 53 + 1),
    pitch: mix(first.pitch, last.pitch, f) + 0.45 * shake * sin(u * 61),
    fov: shot.fov,
  };
}
