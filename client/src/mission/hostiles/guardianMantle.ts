// Secondary motion on the live pose. All offsets are along the existing action,
// including the shared windup / attack boundary and the held last death cel.
import { bone, marrow, scar } from './bossInk.ts';
import type { Anatomy } from './guardianPose.ts';
import { add, type Sculpt, type V } from './guardianSculpt.ts';

const { min, max, sin, cos, PI } = Math;
const clamp = (t: number) => max(0, min(1, t));
function smooth(x: number, low: number, high: number) {
  const t = clamp((x - low) / (high - low));
  return t * t * (3 - 2 * t);
}
function beat(x: number, a: number, b: number, c: number, d: number) {
  return smooth(x, a, b) * (1 - smooth(x, c, d));
}

// Each row catches the one above it, bears the load, then lets go in reverse.
// A severed side can no longer sustain the catch.
export function shield(m: Anatomy, side: number, row: number) {
  const lag = row * 0.74 + (side === 1 ? 0.7 : 0);
  const latch = beat(m.blow, -13 + lag, -9 + lag, 10 + (4 - lag) * 0.42, 15 + (4 - lag) * 0.75);
  const release = beat(m.blow, 12 + lag * 0.65, 15 + lag * 0.65, 16 + lag * 0.65, 23);
  const inhale = m.walk
    ? 0.5 - 0.5 * cos(2 * m.cycle - lag * 0.49 + side * 0.97)
    : 0.5 + 0.5 * sin(m.cycle - lag * 0.32);
  const brace = m.rage * (0.54 + 0.33 * cos(4 * PI * m.t - 0.53 * lag));
  const lock = 0.06 + 0.38 * inhale + 1.09 * latch - 0.52 * release + brace + 0.65 * m.hit;
  const wound = side === 0 ? 0.5 * (m.damage(-1) + m.damage(1)) : m.damage(side);
  const broken = (1 - 0.66 * wound) * (1 - m.split);
  return clamp(lock * broken + 0.36 * m.recoil + 0.48 * m.rupture + 0.21 * m.last);
}

// The leading cheek opens before its opposite. The two sickles close together
// at contact, then spring apart at different rates on the return stroke.
export function sickle(m: Anatomy, side: number, tooth: number) {
  const late = (m.phase % 2 === 0 ? side > 0 : side < 0) ? 1 : 0;
  const lag = tooth * 0.57 + late * 2.1;
  const open = beat(m.blow, -14 + lag, -7 + lag, 0.5 + lag, 8.75);
  const snap = beat(m.blow, 3 + lag * 0.62, 8.5, 9.5 + lag * 0.4, 14 + lag * 0.61);
  const rebound = beat(m.blow, 10 + lag, 14 + lag, 15 + lag, 24);
  const hunt = m.walk ? sin(2 * m.cycle + side * 1.14 - lag * 0.36) : sin(m.cycle - lag * 0.46 + side * 0.45);
  const snarl = m.rage * (0.46 + 0.31 * sin(5 * PI * m.t - lag * 0.62));
  return clamp(
    (0.34 + 0.24 * hunt + 0.95 * open - 0.84 * snap + 0.56 * rebound + snarl - 0.57 * m.hit) * (1 - m.split) +
      m.burst * 0.87 +
      (0.36 + 0.29 * side * m.side) * m.reach +
      0.36 * m.resistance +
      0.15 * m.last,
  );
}

// A wave travels from the central gold spike out along the crown, through the
// free points and finally down the train. Adjacent tips share a rest orientation.
export function coronet(m: Anatomy, side: number, row: number) {
  const lag = row * 0.58 + side * 0.85;
  const gather = beat(m.blow, -14 + lag, -10 + lag, -9 + lag, -5 + lag);
  const flare = beat(m.blow, -10 + lag, -5 + lag, 1 + lag, 6 + lag);
  const point = beat(m.blow, 1 + lag, 5 + lag, 8 + lag, 14 + lag);
  const drift = m.walk ? 0.24 * sin(m.cycle * 2 - 0.78 * lag) : 0.28 * sin(m.cycle - 0.68 * lag);
  const command = m.rage * (0.44 + 0.45 * sin(4 * PI * m.t - 0.92 * lag));
  const bow = m.hit * sin(PI * m.t - 0.53 * lag);
  const wilt = smooth(m.f, 16 + lag + (side === m.side ? 0 : 5), 33 + lag);
  return max(
    -1,
    min(
      1,
      (drift - 0.72 * gather + flare - 1.11 * point + command - 0.88 * bow) * (1 - wilt) +
        m.burst * 0.82 +
        m.resistance * (side === m.side ? 0.44 : 0.75) -
        0.77 * wilt +
        0.2 * m.last,
    ),
  );
}

// The traveling contraction of the colony runs through three pairs of hands,
// the ring of teeth, and the two arms embedded in the trailing sac.
export function colony(m: Anatomy, sector: number) {
  const delay = 0.5 + 0.5 * sin(sector);
  const spread = beat(m.blow, -15 + 5 * delay, -9 + 5 * delay, -1 + 4 * delay, 6 + 4 * delay);
  const grab = beat(m.blow, -1 + 5 * delay, 5 + 4 * delay, 9 + 3 * delay, 15 + 6 * delay);
  const ripple = m.walk ? sin(2 * m.cycle - sector) : sin(m.cycle - sector);
  const cry = m.rage * (0.52 + 0.44 * sin(6 * PI * m.t - sector));
  const twitch = m.burst + 0.74 * m.reach + 0.45 * m.resistance + 0.25 * m.last;
  const reach = clamp(
    (0.43 + 0.32 * ripple + 0.67 * spread - 0.65 * grab + cry - 0.42 * m.hit) * (1 - m.split) + twitch * 0.62,
  );
  const grip = clamp(
    (0.31 + 0.23 * sin(2 * m.cycle - sector) - 0.64 * spread + grab + 0.61 * m.hit - 0.41 * cry) * (1 - m.split) +
      0.86 * m.split -
      0.66 * twitch,
  );
  return { reach, grip };
}

// Two rigid bones orbit the shoulder. The elbow leads, then the wrist unfurls
// and successive digits curl back into the palm. Rear arms bend away from the chest.
export function grasp(g: Sculpt, m: Anatomy, root: V, side: number, d: number, rear = false) {
  const sector = side * 2.13 + d * 0.82 + (rear ? 1.65 : 0);
  const reach = colony(m, sector).reach;
  const { reach: follow, grip } = colony(m, sector + 0.82);
  const droop = 0.51 * m.kneel + 0.49 * m.fall;
  const outside = side === d;
  const dir = rear ? -1 : 1;
  const sweep = 0.24 + 0.96 * reach + 0.22 * sin(m.cycle - sector) * m.active - 1.26 * droop;
  const swing = rear ? 0.7 + 0.53 * follow : (outside ? 0.08 : 0.46) + 0.32 * follow;
  const fold = (outside ? 0.4 : 0.83) + follow * 1.38 - 0.91 * grip - 1.43 * droop;
  const lift = side === 0 ? 1 : 1 - 0.23 * m.damage(side);
  const upper = (rear ? 27 : 25) * lift;
  const lower = (rear ? 23 : 19) * lift;
  const elbow = add(root, [
    d * upper * cos(sweep) * cos(swing),
    upper * sin(sweep),
    dir * upper * cos(sweep) * sin(swing),
  ]);
  const curl = (rear ? 1.31 : 0.69) + grip * 0.51;
  const wrist = add(elbow, [d * lower * cos(fold) * cos(curl), lower * sin(fold), dir * lower * cos(fold) * sin(curl)]);
  g.rod(root, elbow, 5.41, 3.45, scar, 0.67);
  g.gem(elbow, 4.1, 4, 3.9, marrow, -0.21, 4);
  g.rod(elbow, wrist, 3.42, 1.93, marrow, 0.21);
  g.gem(wrist, 3.33, 3.72, 3.21, marrow, 0.51, 4);
  for (let i = 0; i < 4; i++) {
    const k = i - 1.5;
    const hinge = fold - 0.34 + grip * (1.37 + k * 0.16);
    const distal = hinge + grip * 1.31 + 0.24;
    const base = add(wrist, [d * k * 1.32, 1.7 * sin(fold), dir * 1.7 * cos(fold)]);
    const bend = add(base, [d * k * (1.78 - grip), 6.2 * sin(hinge), dir * 6.2 * cos(hinge)]);
    const tip = add(bend, [d * k * 0.46, 4.2 * sin(distal), dir * 4.2 * cos(distal)]);
    g.rod(base, bend, 1.17, 0.86, marrow, 0.3, 3);
    g.rod(bend, tip, 0.99, 0.19, bone, 0.73, 3);
  }
}
