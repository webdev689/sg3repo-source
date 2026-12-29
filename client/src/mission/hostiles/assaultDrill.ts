// The same directional soldier atlas supplies every action. Choose the rifle and
// lower-body tracks separately so a moving shot keeps its barrel and planted foot.
import type { Assault } from '../../rules/enemies.ts';
import type { Point } from '../render/g.ts';
import { clamp, ease, hypot, max, min, pi, sin } from '../scene/shared.ts';
import { attackClock } from './assaultPose.ts';
import type { Spans } from './spans.ts';

type Pose = readonly ['Sprint' | 'Walk' | 'AimFire' | 'Raise' | 'Reload' | 'Idle', number];
export function drillPose(a: Assault, x: number, z: number) {
  const { load, elapsed, settle, release, since, sustain, kick } = attackClock(a);
  const distance = hypot(x - a.origin[0], z - a.origin[2]);
  const stride: Pose = ['Sprint', Math.floor((distance / 2.47) * 16) % 16];
  const step: Pose = ['Walk', Math.floor((distance / 1.11) * 12) % 12];
  const fire = (speed: number): Pose => ['AimFire', min(9, 1 + Math.floor(max(0, since) * speed))];
  const raise = (u: number): Pose => ['Raise', Math.floor(11 * clamp(u))];
  const weapon = (u: number, speed: number) =>
    elapsed < 0 ? raise(u) : settle > 0.2 ? raise((1 - settle) * 1.25) : fire(speed);
  const result = (pose: Pose, duck = 0, legs?: Pose, tuck = 0, turn = 0) => ({ pose, duck, legs, tuck, turn });
  if (a.move === 'grenade') {
    // Pluck the grenade, plant one boot and snap the arm forward before flight.
    if (load < 0.34) return result(['Reload', Math.floor(4 + (12 * load) / 0.34)], (0.05 * load) / 0.34);
    return result(raise(1 - ease((load - 0.57) / 0.33)), 0.06 * sin(pi * load), step, 0, -0.6 * sin(pi * load));
  } else if (a.move === 'advance') {
    return result(weapon(load * 2, 43), 0.026 * sustain, load >= 0.45 && load < 1 ? step : undefined);
  } else if (a.move === 'flank') {
    return load < 0.76
      ? result(stride, 0.075 * load, undefined, 0, 0.58 * sin(pi * load))
      : result(weapon((load - 0.76) / 0.24, 51), 0.03 * kick, load < 1 ? stride : undefined);
  } else if (a.move === 'roll') {
    const u = clamp((load - 0.45) / 0.55);
    return result(['Reload', Math.floor(9 + 8 * sin(pi * u))], 0, undefined, u);
  } else if (a.move === 'suppress') {
    return result(
      weapon(load * 1.8, 58),
      0.14 * sustain + 0.018 * kick,
      undefined,
      0,
      0.04 * sin(14 * elapsed) * sustain,
    );
  } else if (a.move === 'brace') {
    return result(weapon(ease(load), 32), 0.2 * ease(load / 0.53) * (1 - settle) + 0.014 * kick);
  } else if (a.move === 'bash') {
    return load < 0.69
      ? result(stride, 0.12 * load)
      : result(raise(1 - kick), 0.1 * sustain, undefined, 0, 0.6 * kick - 0.33 * sustain);
  } else if (a.move === 'breach') {
    return result(weapon(ease(load / 0.8), 28), 0.084 * sustain + 0.01 * kick, undefined, 0, -0.17 * sin(pi * load));
  } else if (a.move === 'relocate') {
    return result(load < 1 ? stride : raise(ease(release)), 0.11 * sin(pi * load));
  } else if (a.move === 'mark') {
    return result(
      raise(ease(load / 0.54) * (1 - settle)),
      0.03 * sin(pi * load),
      undefined,
      0,
      0.2 * sin(pi * 2 * load),
    );
  } else if (a.move === 'predict') {
    return result(weapon(ease(load / 0.64), 22), 0.12 * ease(load) * (1 - settle), undefined, 0, 0.13 * sin(pi * load));
  } else if (a.move === 'trap') {
    return result(
      ['Reload', Math.floor(3 + 29 * (0.72 * load + 0.28 * settle))],
      0.29 * sustain,
      undefined,
      0,
      -0.51 * sustain,
    );
  } else if (a.move === 'photon') {
    return result(weapon(load ** 0.72, 53), 0.035 * sustain + 0.02 * kick);
  } else if (a.move === 'torrent') {
    return result(weapon(load ** 1.4, 37), 0.105 * sustain + 0.026 * kick, undefined, 0, -0.11 * kick);
  } else if (a.move === 'lance') {
    return result(weapon(1 - (1 - load) ** 3, 25), 0.097 * ease(load / 0.38) * (1 - settle));
  } else if (a.move === 'salvo') {
    return result(weapon(ease(load / 0.88), 31), 0.08 * sustain + 0.035 * kick, undefined, 0, 0.08 * kick);
  }
  return result(['Idle', 0]);
}

export type Drill = ReturnType<typeof drillPose>;
export function drillHeading(a: Assault, x: number, z: number) {
  const run = a.move === 'relocate' || a.move === 'roll' || (a.move === 'flank' && a.age < a.wind * 0.76);
  const aim: Point = run ? a.path : (a.lanes[max(0, a.beat - 1)] ?? a.target);
  return run ? Math.atan2(aim[0] - a.origin[0], a.origin[2] - aim[2]) : Math.atan2(aim[0] - x, z - aim[2]);
}

// Reuse the approved helmet, armour, weapon and boots. The belt is at row 44.
// A roll contracts knees, tucks the head into the shoulder and rotates over that
// shoulder in world travel direction. No frame-sized image or readback.
export function drillPixels(
  pixels: Uint32Array,
  source: Spans,
  upper: number,
  lower: number,
  dir: number,
  duck: number,
  tuck: number,
) {
  const width = 96,
    hip = 44,
    sole = 72;
  if (!tuck && !duck && upper === lower) return source.copy(upper, pixels);
  const shift = Math.round(60 * duck);
  const folded = clamp(sin(pi * tuck) * 2.35);
  const turn = 2 * pi * ease(tuck) * (dir >= 4 ? -1 : 1);
  const tilt = Math.sin(turn),
    c = Math.cos(turn);
  const side = sin((dir * pi) / 4);
  // Plant, bring knees up and tuck the weapon across the chest. Rotation
  // goes over one shoulder. Maintain volume through the overhead exposure
  // even looking directly down the roll's travel axis.
  const drop = folded * (9 + 1.5 * Math.abs(tilt));
  function ink(i: number, color: number) {
    const px = (i % width) - 48,
      py = Math.floor(i / width) - hip;
    const v = py < 0 ? py + shift : py + Math.round(shift * (1 - py / (sole - hip)));
    let x = px,
      y = v;
    if (folded > 0) {
      const knee = py > 0 ? sin(pi * clamp(py / 28)) : 0;
      const head = clamp((-py - 14) / 19);
      const around = folded * (Math.abs(px) > 9 ? 0.58 : 0.27);
      const across =
        px - clamp(Math.abs(px) - 9, 0, 40) * Math.sign(px) * around + (head * 6 + 7 * knee) * side * folded;
      const high = v * (1 - folded * (py > 0 ? 0.41 : 0.34));
      x = across * c - high * tilt;
      y = high * c + across * tilt + drop;
    }
    const col = Math.round(x) + 48,
      row = Math.round(y) + hip;
    if (col >= 0 && col < 96 && row >= 0 && row < 80) {
      const at = row * width + col;
      // Cover the rotated native texel's seam on diagonal steps.
      if (folded > 0 && Math.abs(tilt) > 0.2 && col < 95 && !pixels[at + 1]) pixels[at + 1] = color;
      pixels[at] = color;
    }
  }
  source.visit(lower, (i, c) => {
    if (i >= hip * width) ink(i, c);
  });
  source.visit(upper, (i, c) => {
    if (i < hip * width) ink(i, c);
  });
}
