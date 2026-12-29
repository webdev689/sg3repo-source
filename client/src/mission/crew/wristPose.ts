// Stargrim v1.84's Motion/Source/rig.js wristMap track, retargeted to Commander v5.
// The map keeps its 90 ms scan clock while the runner holds it up. The lift and drop
// sample the original 32 rows against the HUD's shorter interactive transition.
import type { Limb, Pose, Vec } from './native.ts';
import { ramp, sat } from './timing.ts';

const mix = (a: number, b: number, t: number) => a + (b - a) * t;
const lerp = (a: Vec, b: Vec, t: number): Vec => [mix(a[0], b[0], t), mix(a[1], b[1], t), mix(a[2], b[2], t)];
const span = (a: Vec, b: Vec): Vec => [a[0] - b[0], a[1] - b[1], a[2] - b[2]];
const dot = (a: Vec, b: Vec) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2];

export function wristClock(progress: number, time: number, tap = -1, closing = false) {
  const t = sat(progress);
  // Retiming keeps the raise reversible. In either direction the entire first
  // half of the transition belongs to the arm, the other half to the controls.
  const opening = t < 0.5 ? 12 * t : 6 + 24 * (t - 0.5);
  const lowering = t < 0.5 ? 31 - 10 * t : 26 - 16 * (t - 0.5);
  const scan = Math.floor((Math.max(0, time) * 1000 + 1e-6) / 90) % 12;
  const frame = closing ? lowering : t < 1 ? opening : 11 + scan;
  const lift = ramp(frame, 0, 6) * (1 - ramp(frame, 26, 31));
  const light = ramp(frame, 5, 10) * (1 - ramp(frame, 23, 27));
  // The first tap is authored at row 14. Later taps can happen at any point
  // in the scan without dropping the left arm or restarting the projector.
  const reach = closing
    ? 0
    : t < 1
      ? ramp(frame, 5, 13) * (1 - ramp(frame, 14, 18))
      : ramp(tap, 0, 0.105) * (1 - ramp(tap, 0.135, 0.29));
  const press = ramp(reach, 0.72, 1);
  const bend = ramp(frame, 7, 13) * (1 - ramp(frame, 18, 24));
  const flex = bend * (0.925 + 0.075 * Math.cos((frame - 14) * Math.PI * 0.5));
  const touch = mix(flex, mix(0.82, 1, press), ramp(t, 0.85, 1));
  return { frame, lift, light, touch, reach, press };
}
export type WristClock = ReturnType<typeof wristClock>;

// Solve the two rigid links on a circle orthogonal to the shoulder-to-wrist axis.
// The elbow follows a pole. The emitter stays registered to its authored endpoint.
function bend(source: Limb, target: Vec, fingers: Vec, pole: Vec, amount: number): Limb {
  if (!amount) return source;
  const shoulder = source.shoulder;
  const direction = span(target, shoulder);
  const length = Math.hypot(...direction);
  const along = lerp([0, 0, 0], direction, 1 / length);
  const upper = mix(7.2, 8.45, ramp(amount, 0, 0.65));
  const dist = (upper * upper - 8.7 * 8.7 + length * length) / (2 * length);
  const radius = Math.sqrt(Math.max(0, upper * upper - dist * dist));
  const delta = span(pole, shoulder);
  const perp = span(delta, lerp([0, 0, 0], along, dot(delta, along)));
  const unit = radius / Math.max(0.001, Math.hypot(...perp));
  const joint = (k: 0 | 1 | 2) => shoulder[k] + dist * along[k] + unit * perp[k];
  const hand = lerp(target, fingers, 4.15 / Math.max(0.001, Math.hypot(...span(fingers, target))));
  return { ...source, E: [joint(0), joint(1), joint(2)], P: target, hand };
}
export function wristPose(rest: Pose, { lift, touch }: WristClock, heading: number): Pose {
  if (!lift) return rest;
  const [right, left] = rest.limbs;
  const leftElbow = lerp(left.E, [10, 32, 5], lift);
  const leftWrist = lerp(left.P, [4.1, 29, 11], lift);
  const leftHand = lerp(left.hand, [-0.15, 28, 12], lift);
  leftHand[2] += 2.6 * 4 * lift * (1 - lift);
  leftElbow[0] += 1.05 * lift;
  leftElbow[2] -= 1.7 * lift;
  const bow = 4 * touch * (1 - touch);
  const rightElbow = lerp(right.E, [-9.2, 33, 5.7], touch);
  const rightWrist = lerp(right.P, [-2.15, 29.1, 11.4], touch);
  const rightHand = lerp(right.hand, [2, 28.6, 11.25], touch);
  rightWrist[2] += 2 * bow;
  rightHand[2] += 4.6 * bow;
  rightElbow[0] -= 0.8 * bow;
  rightElbow[2] -= 0.8 * bow;
  const angle = (heading * Math.PI) / 4;
  return {
    ...rest,
    hp: [
      rest.hp[0] + Math.round(1.65 * lift * Math.sin(angle)),
      rest.hp[1] + Math.round((1.55 + 0.175 * 1.65 * Math.cos(angle)) * lift),
    ],
    limbs: [bend(right, rightWrist, rightHand, rightElbow, touch), bend(left, leftWrist, leftHand, leftElbow, lift)],
  };
}

export function projector(pose: Pose, heading: number) {
  const { E, P } = pose.limbs[1];
  const [x, y, z] = lerp(E, P, 0.74);
  const angle = (heading * Math.PI) / 4,
    c = Math.cos(angle),
    s = Math.sin(angle);
  return [Math.round(48 + x * c + z * s), Math.round(y + 0.175 * (z * c - x * s))] as const;
}

/** Use the wrist rig's two-link solve at a console. One arm steadies the control while the other
 *  reaches, depresses a key and returns. The feet and the idle breathing track are left planted. */
export function consolePose(rest: Pose, heading: number, time: number, height: number): Pose {
  const reach = ramp(time, 0, 0.42);
  if (!reach) return rest;
  const phase = time % 2.4;
  const tap = (start: number) => ramp(phase, start, start + 0.16) * (1 - ramp(phase, start + 0.18, start + 0.36));
  const press = tap(0.5) + tap(0.98) + tap(1.83);
  const arm = (limb: Limb, active: boolean) => {
    const offset = limb.side * (active ? 6.25 + 1.35 * Math.cos((phase * 2 * Math.PI) / 2.4) : 6);
    const y = height + (active ? 1.7 * press - 1.8 : 0);
    const z = active ? 13.6 + press * 1.5 : 14.2;
    // The solver keeps a rigid forearm. Move its target from the actual resting wrist
    // so the first frame reaches partway instead of jumping straight to the keys.
    const wrist = lerp(limb.P, [offset, y, z], reach);
    const hand = lerp(limb.hand, [offset, y + 1, z + 4], reach);
    const elbow = lerp(limb.E, [limb.side * 9, y + 5, 5], reach);
    return bend(limb, wrist, hand, elbow, reach);
  };
  const angle = (heading * Math.PI) / 4;
  return {
    ...rest,
    hp: [rest.hp[0] + Math.round(Math.sin(angle) * 2 * reach), rest.hp[1] + Math.round(2 * reach)],
    limbs: [arm(rest.limbs[0], true), arm(rest.limbs[1], false)],
  };
}
