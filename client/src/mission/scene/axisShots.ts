// The shots of the Axis's film, on the ground axisStage.ts lays, and how its blows shake them.
import type { Camera } from '../render/g.ts';
import { HEARD, MARK, STRIKE } from './axisClock.ts';
import type { Ground } from './axisStage.ts';
import { ease, sin } from './shared.ts';
import { shoot, type Shot } from './shots.ts';

/** Across the road, on past the ring, and up over the ground there. */
type Spot = readonly [across: number, ahead: number, up: number];

const shots: readonly Shot<Spot>[] = [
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
  // The player is on the ring, and it takes them.
  {
    until: 35,
    from: [
      [-3.3, -4.6, 0.95],
      [-2.9, -4.3, 0.85],
    ],
    to: [
      [0.1, 0, 1.35],
      [0.2, 0.4, 2.1],
    ],
    fov: 0.86,
  },
  // The wave comes over the ring and the three still running for it.
  {
    until: 35.9,
    from: [
      [2.3, -15.2, 1.1],
      [1.9, -14.4, 1.2],
    ],
    to: [
      [-0.2, 8, 4.6],
      [0, 8, 3.2],
    ],
    fov: 0.9,
  },
  // The ring is empty, and the ground it kept.
  {
    until: 39.3,
    from: [
      [-1.5, -4.6, 0.62],
      [-1.1, -3.9, 0.8],
    ],
    to: [
      [0.2, 1, 1.9],
      [0.3, 4, 3.4],
    ],
    fov: 0.95,
  },
  // Adair, and the other two held behind.
  {
    until: 42.9,
    from: [
      [2.05, -2.3, 0.95],
      [1.75, -2.75, 1.1],
    ],
    to: [
      [0.5, -5.8, 0.95],
      [0.55, -5.8, 1.25],
    ],
    fov: 0.66,
  },
  // Kovac and Moss, from the ground.
  {
    until: 47.1,
    from: [
      [-3.7, -4.1, 0.5],
      [-3.3, -4.5, 0.62],
    ],
    to: [
      [-1.5, -7.2, 1.05],
      [-1.4, -7.3, 1.3],
    ],
    fov: 0.78,
  },
  // What they are now stirs, turns to the Axis and goes to it, past the ring.
  {
    until: 51.4,
    from: [
      [-0.2, -2.7, 0.6],
      [-0.1, -2.4, 0.85],
    ],
    to: [
      [-0.5, -7, 1.15],
      [-0.4, -6.4, 1.2],
    ],
    fov: 0.94,
  },
  // Up from the empty ring, past the Axis, into the dark over it.
  {
    until: MARK.ends,
    from: [
      [-1.6, -15, 2.1],
      [-5, -44, 26],
    ],
    to: [
      [0, 6, 2.4],
      [0, STRIKE, 520],
    ],
    fov: 1.1,
    still: 0.45,
  },
];

/** The film's camera `u` seconds in. */
export function shotAt(ground: Ground, u: number, steady: boolean): Camera {
  const c = shoot(shots, u, steady, (spot) => ground.at(...spot));
  const jolt = (at: number, long: number) => (u < at || steady ? 0 : Math.exp((at - u) / long));
  // The lens stays still through the gap after the flash. First the report, then the ground under us.
  const shake =
    0.035 * jolt(HEARD, 0.65) +
    0.056 * jolt(MARK.struck, 0.32) +
    0.012 * jolt(MARK.shows, 3) * (1 - ease(u - MARK.strikes + 1));
  return {
    ...c,
    y: c.y + 0.6 * shake * sin(u * 71),
    yaw: c.yaw + 0.35 * shake * sin(u * 53 + 1),
    pitch: c.pitch + 0.45 * shake * sin(u * 61),
  };
}
