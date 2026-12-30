// Stargrim Lattice Bulwark 3.3, anatomy.cjs. Work in its original object space,
// with the same two collapses, claw contact, asymmetrical brace and yaw pivots.
// Travel is measured across the floor. A planted foot moves back one unit in the
// rig for every unit the body travels, including a strafe or retreat.
import type { BossForm } from '../../rules/enemies.ts';
import { clamp } from '../scene/shared.ts';
import { awakening } from './guardianAwakening.ts';
import { collapse } from './guardianCollapse.ts';
import { motion } from './guardianMotion.ts';
import { gesture } from './guardianGesture.ts';
import { rushFor, strideFor } from './guardianStride.ts';
import { lerp, type V } from './guardianSculpt.ts';
const { sin, cos, PI, max, min, abs } = Math;
export type Anatomy = ReturnType<typeof pose>;
const mix = (a: number, b: number, t: number) => a + (b - a) * t;
const smooth = (a: number, b: number, t: number) => {
  const x = clamp((t - a) / (b - a));
  return x * x * (3 - 2 * x);
};
export function pose(
  action: string,
  t: number,
  mask: number,
  sites: readonly V[],
  form: BossForm,
  phase = 0,
  gait = 0,
  rush = 0,
  lead = 0,
  strideTime?: number,
) {
  const wake = action === 'awaken' ? awakening(t) : null;
  const alt = action === 'deathR',
    side = alt ? 1 : -1;
  if (alt || action === 'death') mask = 3;
  mask &= 3;
  const damage = (s: number) => Number(Boolean(mask & (s < 0 ? 1 : 2)));
  const lamed = mask === 1 ? -1 : mask === 2 ? 1 : 0;
  const open = +(mask === 3);
  const living = +(action !== 'death' && !alt);
  const enraged = action === 'rage';
  const roarFrame = 31 * t,
    call = (a: number, b: number, c: number, d: number) =>
      enraged ? smooth(a, b, roarFrame) * (1 - smooth(c, d, roarFrame)) : 0;
  const rage = call(4, 10, 20, 31),
    inhale = call(0, 4, 4, 9),
    quiver = rage * sin(roarFrame * 2.14);

  const walk = action === 'walk',
    dead = action === 'death' || alt,
    attack = action === 'attack',
    raising = action === 'windup';
  const f = dead ? min(79, t * 83) : 0;
  const ramp = (a: number, b: number) => smooth(a, b, f),
    beat = (a: number, b: number, c: number) => ramp(a, b) * (1 - ramp(b, c));
  const blow = attack ? t * 24 : raising ? -15 * (1 - t) : -25;
  const spine = motion(form, action, t, phase, blow, mask, lead);
  const end = dead ? collapse(form, side, f, spine, ramp, beat) : null;
  const lift = smooth(-13, -2, blow) * (1 - smooth(1, 9, blow));
  const cock = smooth(-15, -11, blow) * (1 - smooth(-11, -6, blow));
  const drive = smooth(2, 9, blow) * (1 - smooth(12, 24, blow));
  const impact = smooth(7, 9, blow) * (1 - smooth(9, 14, blow));
  const hit = action === 'hit' ? sin(PI * t) : 0;
  const recoil = beat(0, alt ? 6 : 4, alt ? 13 : 14),
    burst = beat(13, 17, 25);
  // An interrupted reach into the foreground. The second arm digs into
  // the deck and lifts the chest one last time before the jaw hits.
  const reach = alt ? smooth(20, 32, f) * (1 - ramp(34, 47)) : beat(21, 27, 36) * 0.55;
  const resistance = alt ? beat(41, 49, 57) : beat(37, 41, 45) * 0.45;
  const wilt = dead ? 1 - ramp(20, 40) : 1;
  const strain = beat(23, 30, 37) * sin(f * 1.66);

  const shiver = sin(f * 2.14) * beat(5, 13, 21) + 0.55 * sin(1.86 * f) * beat(29, 34, 43);
  const kneel = alt ? ramp(16, 30) : ramp(18, 36),
    list = alt ? ramp(31, 44) : ramp(29, 44),
    fall = alt ? ramp(49, 58) : ramp(43, 58);
  const bounce = beat(44, 46.2, 50),
    jar = beat(58, 60.5, 65);
  const last = alt ? beat(63, 66, 70) + 0.58 * beat(69, 71, 74) : beat(65, 68, 73);
  const cycle = wake?.cycle ?? (walk || action === 'idle' ? 2 * PI * t : 0);
  const pulse = walk ? -cos(cycle * 2) * 1.12 : (sin(cycle) + 0.26 * sin(2 * cycle)) * (wake?.breath ?? 1);
  const shake = action === 'idle' ? (smooth(0.32, 0.47, t) - smooth(0.47, 0.64, t)) * sin(t * PI * 18) : 0;
  const injured = lamed * (1 + 0.22 * pulse) * living;
  const stress = (0.28 + 0.48 * open) * shake * living;
  const breath = dead ? recoil + 0.7 * burst + shiver * 0.3 + 0.45 * last : pulse;
  const leap = attack && phase === 4 ? rushFor(form, rush) : null;
  const stride = walk ? strideFor(form, t, gait) : null;
  const legsInMotion = stride ?? (strideTime !== undefined ? strideFor(form, strideTime, gait) : null);
  const swing = walk ? sin(cycle) : 0;
  const heave = (stride?.sway ?? wake?.heave ?? 0.96 * sin(cycle)) + (1.2 * quiver + 2.2 * stress) * living;
  const turn = 0.015 * heave + 0.016 * hit + 0.034 * shiver + 0.14 * beat(1, 7, 16) - 0.08 * beat(14, 18, 27);
  const roll =
    (wake?.roll ?? 0) +
    spine.bank +
    turn -
    side *
      ((alt ? 0.398 : 0.33) * list - (alt ? 0.14 : 0.267) * fall - 0.031 * bounce + 0.062 * jar - 0.08 * resistance) -
    0.078 * injured +
    0.062 * lamed * hit -
    0.04 * quiver +
    0.026 * strain;
  const pitch =
    (wake?.pitch ?? 0) +
    spine.pitch +
    0.08 * cock -
    0.08 * lift +
    0.104 * drive +
    0.042 * impact -
    0.109 * hit -
    0.151 * rage +
    0.115 * inhale +
    0.035 * quiver +
    0.06 * open * wilt +
    0.051 * reach -
    0.078 * resistance -
    0.18 * recoil +
    0.15 * beat(7, 13, 17) -
    0.13 * burst +
    0.139 * kneel +
    0.42 * list +
    0.67 * fall -
    0.05 * jar;
  const x0 =
    spine.x +
    heave +
    (0.96 - 3.66 * lamed) * hit -
    side * recoil * 1.66 +
    shiver * 1.14 +
    side * (3.3 * kneel + 4.8 * list - 2.1 * fall + 2.55 * reach) -
    3.55 * injured;
  const y0 =
    (wake?.y ?? 0) +
    spine.y +
    84 +
    (stride?.bob ?? 0) +
    1.75 * breath +
    2 * lift -
    2.3 * cock -
    2 * drive -
    2.38 * impact +
    2 * hit +
    2.9 * recoil +
    2.2 * burst -
    16 * kneel -
    16 * list -
    16.8 * fall +
    2.7 * bounce +
    2.8 * jar +
    1.12 * last -
    6.88 * open * wilt -
    2.72 * abs(injured) -
    4.5 * inhale +
    5.98 * rage +
    quiver +
    2.58 * reach +
    6.54 * resistance +
    1.16 * strain;
  const z0 = (wake?.z ?? 0) + spine.z + 5 * drive - 3 * lift - 2.83 * hit - 4 * recoil + 3.3 * list + 4.8 * fall;
  // Rotate the articulated thorax first. Its dorsal spines and underside
  // follow the same rigid arc, even when the ventral plates touch the deck.
  const ca = cos(spine.turn),
    sa = sin(spine.turn);
  function p(lateral: number, y: number, forward: number): V {
    const x = lateral * ca + forward * sa,
      z = forward * ca - lateral * sa;
    const u = (y - 84) * cos(pitch) - z * sin(pitch);
    return [
      x0 + x * cos(roll) - u * sin(roll),
      max(2, y0 + x * sin(roll) + u * cos(roll)),
      z0 + z * cos(pitch) + (y - 84) * sin(pitch),
    ];
  }
  const headdrop = (wake?.drop ?? 0) + 5.1 * beat(6, 13, 17) - 4.33 * burst + 5.5 * beat(20, 30, 42) - 3 * bounce;
  const nod =
    (wake?.nod ?? 0) +
    spine.nod +
    -0.19 * rage +
    0.23 * inhale +
    0.066 * quiver +
    0.175 * abs(injured) +
    0.074 * stress -
    0.133 * reach -
    0.19 * resistance +
    0.08 * last +
    0.11 * breath -
    0.29 * lift +
    0.282 * drive +
    0.056 * impact -
    0.27 * hit -
    0.33 * recoil +
    0.12 * headdrop +
    0.21 * fall;
  const yaw =
    (wake?.yaw ?? 3.14 * sin(cycle)) +
    1.74 * swing +
    2 * shiver +
    side * (7.4 * list + 0.96 * fall - 2.2 * last + 2.6 * reach) +
    4.88 * injured +
    4.41 * stress +
    rage * 3.33 * sin(7.5 * t) +
    2.94 * strain;
  const pivot = p(0, 95, 23);
  const head: V = [
    pivot[0] + yaw,
    max(
      19.5,
      pivot[1] +
        spine.raise +
        6 * rage -
        4 * inhale +
        1.9 * quiver +
        4 * resistance +
        3.21 * reach +
        1.76 * breath +
        4 * lift +
        8.64 * drive +
        2.48 * impact +
        6.3 * open * wilt +
        5.32 * open * drive +
        1.78 * abs(injured) +
        2 * hit -
        headdrop +
        3 * jar,
    ),
    pivot[2] + spine.thrust + 7 * drive + 4 * list + 4 * fall,
  ];
  const look = spine.look + spine.turn,
    lc = cos(look),
    ls = sin(look);
  function skull(lateral: number, y: number, forward: number): V {
    const x = lateral * lc + forward * ls,
      z = forward * lc - lateral * ls;
    const h = y * cos(nod) - z * sin(nod);
    const r =
      spine.tilt +
      roll * 0.81 -
      side * (alt ? 0.6 : 0.247) * fall +
      0.076 * rage * sin(roarFrame * 0.66) +
      0.044 * shake +
      0.09 * strain;
    return [
      head[0] + x * cos(r) - h * sin(r),
      max(5.1, head[1] + x * sin(r) + h * cos(r)),
      head[2] + y * sin(nod) + z * cos(nod),
    ];
  }
  // The authoritative socket track follows the original cel, including its hit and death curves.
  const core = sites[2]!,
    left = sites[0]!,
    right = sites[1]!;
  const dx = sin(gait),
    dz = cos(gait);
  const arms = [],
    legs = [];
  for (const s of [-1, 1]) {
    const first = s === side,
      limp = damage(s),
      weakened = +(s === lamed),
      sound = +(s === -lamed && lamed !== 0);
    const step = stride?.arm(s);
    const footfall = (step?.flight ?? 0) * (1 - 0.35 * weakened);
    const delay = first ? 0 : 4;
    const give = first ? ramp(alt ? 33 : 29, 44) : ramp(alt ? 50 : 45, 58);
    const brace = first ? beat(14, 24, 35) : beat(28, 43, 55);
    const tremor = first ? beat(43, 46, 51) : beat(56, 60, 65);
    const twitch = first
      ? alt
        ? 0.94 * beat(46, 50, 55) + 0.5 * beat(58, 59, 63)
        : 0
      : beat(64, 67, 71) + beat(70, 71, 74) * 0.48;
    const march = step?.travel ?? 0;
    const hand = wake?.hand(s);
    const opening =
      hand?.opening ??
      smooth(-12 + (first ? 0 : 1) + open * 3 * Number(s === 1), -2, blow) *
        (1 - smooth(1 + (first ? 0 : 0.55), 9, blow)) *
        (1 - 0.88 * weakened);
    const strike = drive * (1 - 0.86 * weakened);
    const lunge = reach * (first ? 1 : 0);
    const extend = sin(PI * opening);
    const flinch = weakened * hit;
    const root = p(s * 47, 91, 0);
    // A late catch transfers the weight from the left brace to the right.
    const elbow: V = [
      s *
        (76.4 +
          3.84 * opening -
          8 * strike +
          1.57 * footfall +
          2.2 * brace +
          1.75 * rage +
          1.77 * extend -
          3.22 * lunge) +
        x0 * 0.52,
      69 +
        breath * 2.17 +
        12.7 * opening -
        14 * strike -
        9.18 * limp * wilt +
        4 * flinch +
        6.7 * rage +
        2 * quiver +
        4.9 * extend -
        5 * impact +
        3.12 * footfall -
        4 * cock +
        2 * hit +
        6 * recoil +
        shiver * 2,
      -6 + 7 * opening + 18 * strike + march * 0.33 * dz + 2 * breath + 15 * lunge + 6 * rage,
    ];
    const wrist: V = [
      s *
        (73.64 +
          2.1 * footfall +
          1.6 * opening ** 3 +
          3.2 * extend +
          2.4 * extend ** 2 -
          18.3 * strike -
          0.29 * breath * (walk ? footfall : 1) +
          3.1 * limp * wilt +
          4.5 * flinch +
          1.31 * rage -
          3.64 * sound),
      25.5 +
        (step?.lift ?? 0) * (1 - 0.32 * weakened) +
        91 * opening -
        5 * impact -
        0.85 * strike +
        1.8 * hit -
        3.38 * limp * wilt +
        5.3 * flinch +
        3.33 * rage +
        2.14 * quiver,
      17 + march * dz + 17 * opening + 10.25 * strike + 21 * extend - 6.5 * limp * wilt + 8 * rage,
    ];
    hand?.place(elbow, wrist);
    wrist[0] += march * dx + s * (step?.out ?? 0);
    // A fully opened shell can use both hands again. Return each middle hook
    // to the strike plane despite the damaged socket droop.
    wrist[2] += 6.5 * open * strike;
    wrist[0] -= s * (0.11 * sound + 0.1 * open) * strike;
    elbow[0] += march * dx * 0.47 + s * (step?.out ?? 0) * 0.42;
    // The path to the impact changes by guardian. Both hands arrive at the authored
    // hook marks on frame nine. The wounded brace only lifts for a rush.
    const sign = gesture(form, action, t, phase, mask, s, elbow, wrist, opening, lead);
    // With only one working shoulder, carry the palm outside the exposed socket.
    wrist[0] += s * sound * 4.45 * smooth(1, 4, blow) * (1 - smooth(4, 7, blow));
    // Keep all three hooks above the floor until the damage tick (frame 9).
    wrist[1] += 8.4 * smooth(5, 8, blow) * (1 - smooth(8, 9, blow)) * (1 - weakened);
    if (dead) {
      const reflex = beat(0, 6, 14) * (first ? 1 : 0.49);
      const stagger = beat(10 + delay, 16 + delay, 23 + delay);
      const drag = first ? ramp(34, 51) : ramp(53, 69);
      const sideKick = first ? beat(31, 38, 45) : beat(43, 52, 61);
      elbow[1] -= 11 * kneel + 7 * list;
      wrist[0] += s * (reflex * 4 + stagger * 8 - 6.1 * brace);
      wrist[1] += reflex * 16.2 + stagger * 10 + sideKick * 2.51;
      wrist[2] += 10 * brace + 6 * stagger - 6 * reflex;
      elbow[0] += s * 3.54 * sideKick;
      wrist[0] -= s * (alt ? 17 : 13) * lunge;
      wrist[1] += (alt ? 41 : 12) * lunge + 4.7 * strain * lunge;
      wrist[2] += (alt ? 31 : 23) * lunge;
      elbow[0] -= s * (alt ? 9 : 3) * lunge;
      elbow[1] += 4 * lunge + (first ? 0 : 8 * resistance);
      const restingElbow: V = first ? [s * (alt ? 79 : 77), 14, alt ? 6 : -10] : [s * (alt ? 67 : 72), 15, -13];
      const restingWrist: V = first ? [s * (alt ? 66 : 76), 9.1, alt ? 30 : 24] : [s * (alt ? 41 : 64), 10, 26];
      const a = lerp(elbow, restingElbow, give),
        b = lerp(wrist, restingWrist, give);
      for (let k = 0; k < 3; k++) {
        elbow[k] = a[k]!;
        wrist[k] = b[k]!;
      }
      if (alt && first) {
        elbow[0] += 4.35 * beat(33, 41, 48);
        wrist[0] += 9.02 * beat(37, 45, 53);
        wrist[1] += 5.92 * beat(44, 47, 51);
      }
      elbow[1] += 3.72 * tremor + 1.51 * twitch;
      wrist[0] += s * (5.5 * sideKick - 4 * drag + 1.35 * twitch);
      wrist[1] += 2.55 * tremor + 3.49 * twitch;
      wrist[2] -= 6.5 * give + 2 * drag - 1.4 * twitch;
    }
    end?.arm(s, elbow, wrist);
    const free = leap && weakened ? leap.release(s, elbow, wrist) : footfall;
    arms.push({
      s,
      root,
      elbow,
      wrist,
      opening: sign.opening,
      spread: sign.spread,
      drive: strike,
      reach: lunge,
      impact,
      give,
      twitch,
      brace,
      twist: sign.twist,
      footfall: free,
      drop: dead ? give : 0,
    });
    for (let i = 0; i < 2; i++) {
      const leg = legsInMotion?.leg(s, i) ?? leap?.leg(s, i);
      const flight = (leg?.flight ?? 0) * (1 + weakened * 0.23),
        travel = leg?.travel ?? 0;
      const socket = p(s * (10 + i * 6), 53, -5 - i * 17);
      const knee: V = [
        s * (25 + 17 * i + 4 * flight + 3.9 * open * wilt + 3 * rage + weakened * 3) + x0 * 0.61,
        34 + 6 * i + 8.45 * flight + breath + 2.62 * lift - 3.6 * impact - 4.9 * limp * wilt - 2.32 * rage,
        13 - 23 * i + travel * 0.55 * dz,
      ];
      const ankle: V = [
        s * (16 + 24 * i + (leg?.out ?? 0) + 1.2 * limp * wilt),
        12 + (leg?.lift ?? 0) * (1 + weakened * 0.15),
        11 - 31 * i + travel * dz,
      ];
      wake?.brace(knee, s);
      knee[0] += travel * dx * 0.54;
      ankle[0] += travel * dx;
      const skid = ramp(17 + i * 3 + delay, 34 + delay);
      const legFall = ramp(31 + delay + i * 2, 45 + delay + i * 3);
      if (dead) {
        knee[0] += s * (5.4 * skid + 5.6 * legFall);
        knee[1] = mix(knee[1] - 9 * skid, 10.8 + 2 * i, legFall) + bounce * 2.4;
        knee[2] += skid * 6 - 9 * legFall;
        ankle[1] += beat(17 + i * 3 + delay, 21 + i * 3 + delay, 27 + i * 3 + delay) * 6 - 4 * legFall;
        ankle[0] += s * (5.8 * skid + 4 * legFall);
        ankle[2] += skid * 2 - 24 * legFall;
      }
      end?.leg(s, i, knee, ankle);
      legs.push({ s, i, ankle, knee, socket, flight, travel, legFall });
    }
  }
  const split = ramp(16, 24),
    rupture = beat(15, 17, 23),
    fail = beat(30, 35, 43);
  const jaw = clamp(
    (wake?.jaw ?? 0) +
      spine.gape +
      0.12 +
      1.15 * rage +
      0.22 * open * wilt +
      0.17 * stress +
      0.11 * quiver +
      0.48 * reach +
      0.33 * resistance +
      0.075 * breath +
      0.84 * lift +
      0.26 * drive +
      0.48 * hit +
      0.71 * recoil +
      0.88 * burst +
      0.56 * fail +
      0.28 * fall +
      0.36 * last,
  );
  return {
    form,
    blow,
    f,
    p,
    action,
    t,
    mask,
    damage,
    alt,
    rage,
    quiver,
    reach,
    resistance,
    wilt,
    side,
    dead,
    walk,
    breath,
    pulse,
    hit,
    lift,
    drive,
    impact,
    cock,
    split,
    rupture,
    fall,
    list,
    kneel,
    active: dead ? 1 - ramp(57, 65) : 1,
    pitch,
    roll,
    cycle,
    skull,
    head,
    jaw,
    arms,
    legs,
    core,
    left,
    right,
    phase,
    gait,
    wrists: arms.map((a) => a.wrist),
    recoil,
    burst,
    shiver,
    heave,
    last,
  };
}
