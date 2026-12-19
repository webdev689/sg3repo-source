// Drive the Commander skeleton with the wake-up's original wrist beats. Feet stay on the 72 px
// baseline as weight transfers off the left hand, the coat lifts, and the dust is brushed away.
import type { Limb, Pose, Vec } from './native.ts';
import { keys, ramp } from './timing.ts';

const left = [
  [0, -15.7, 58.7],
  [0.43, -15.7, 58.7],
  [0.86, -15.7, 58.7],
  [1.08, -15.7, 58.7],
  [1.28, -13.6, 55],
  [1.89, -10.85, 46.35],
  [2.13, -1, 33],
  [2.29, 7, 26],
  [2.48, -2, 31],
  [2.64, 7, 26],
  [2.85, -3, 34],
  [3.04, -9, 43],
  [3.36, -4, 40],
  [3.68, 4, 37],
  [3.91, 1, 34],
  [4.18, 2, 37],
  [4.39, 0, 38],
  [4.76, -10.85, 46.35],
];
const right = [
  [0, 6.5, 52],
  [0.46, 6.5, 52],
  [0.86, 7.5, 53],
  [1.25, 7.4, 51],
  [1.96, 10.85, 46.35],
  [2.32, 10, 44],
  [2.7, 11, 45],
  [3, 11, 44],
  [3.54, -2, 37],
  [4.25, -2, 37],
  [4.73, 10.85, 46.35],
];

export function recovery(rest: Pose, t: number): Pose | undefined {
  if (t >= 4.96) return undefined;
  const up = ramp(t, 0.63, 1.94),
    crouch = 1 - up,
    exertion = Math.sin(Math.PI * up);
  const tuck = (1 - ramp(t, 0.12, 0.82)) * 4 + exertion;
  const inspecting = ramp(t, 3.03, 3.61) * (1 - ramp(t, 4.21, 4.61));
  const glance = ramp(t, 1.9, 2.23) * (1 - ramp(t, 2.65, 3.04));
  // Settle against the left webbing, then hinge forward over the knees before lifting.
  const lean = 1 - ramp(t, 0.36, 1.14);
  const hip: Vec = [-2 * crouch, 43 + 14 * crouch, -1.3 * crouch];
  const sh: Vec = [
    -6.1 * lean - 0.8 * crouch + exertion * 1.2,
    27 + 16.9 * crouch + exertion,
    -2 * lean + 4 * exertion,
  ];
  const neck: Vec = [sh[0] - 0.85 * lean, sh[1] - 4, sh[2]];
  const hp: [number, number] = [
    48 + Math.round(sh[0] - 1.2 * crouch + glance + 0.72 * inspecting),
    Math.round(neck[1] - 5 + tuck + 1.5 * inspecting + 0.65 * glance),
  ];
  const shake = keys<[number]>(t, [
    [0, 0],
    [2.2, 0],
    [2.32, 1],
    [2.58, 0],
    [2.64, 1],
    [2.83, 0],
  ])[0];
  const arm = (source: Limb): Limb => {
    const side = source.side;
    const shoulder: Vec = [sh[0] + 8.45 * side, sh[1] - 0.35 - 1.2 * lean * side + (side > 0 ? shake : 0), sh[2]];
    const [x, y] = keys<[number, number]>(t, side < 0 ? left : right);
    const reach = 1 - ramp(t, 4.38, 4.96);
    const z = 1.15 + reach * Math.min(12, Math.abs(x - shoulder[0]) * 0.88 + Math.max(0, shoulder[1] + 13 - y) * 0.25);
    const hand: Vec = [x, y, z];
    // Two links with the bend on the outside. Short reaches fold forward at the elbow.
    const dx = x - shoulder[0],
      dy = y - shoulder[1];
    const distance = Math.max(1, Math.hypot(dx, dy));
    const reachAlong = Math.max(0, Math.min(7.7, (distance * distance + 7.7 ** 2 - 11.6 ** 2) / (2 * distance)));
    const elbow = Math.sqrt(Math.max(0, 7.7 ** 2 - reachAlong ** 2)) * (1 - 0.7 * crouch);
    const E: Vec = [
      shoulder[0] + (reachAlong * dx + side * elbow * dy) / distance,
      shoulder[1] + (reachAlong * dy - side * elbow * dx) / distance,
      z * 0.38,
    ];
    const P: Vec = [E[0] + 0.71 * (x - E[0]), E[1] + 0.71 * (y - E[1]), E[2] + 0.71 * (z - E[2])];
    const settle = ramp(t, 4.54, 4.96);
    const easeTo = (start: Vec, end: Vec): Vec => [
      start[0] + (end[0] - start[0]) * settle,
      start[1] + (end[1] - start[1]) * settle,
      start[2] + (end[2] - start[2]) * settle,
    ];
    return {
      ...source,
      shoulder,
      E: easeTo(E, source.E),
      P: easeTo(P, source.P),
      hand,
      A: [hip[0] + side * 3.6, hip[1], hip[2]],
      K: [side * (4.75 + 3.2 * crouch), 55.2 - crouch * (side < 0 ? 2.5 : 0.85), 0.32 + crouch * 8.7],
    };
  };
  return { hip, sh, neck, hp, limbs: [arm(rest.limbs[0]), arm(rest.limbs[1])] };
}
