// The simulation owns the contacts. All channels, from the actor's pose to the
// last chip of its impact, can be sampled from one snapshot after a seek.
import type { Assault } from '../../rules/enemies.ts';
import type { Point } from '../render/g.ts';
import { clamp, ease, max, min, mix, pi, sin } from '../scene/shared.ts';

export function contactTime(a: Assault, index: number) {
  if (a.move === 'trap' && a.triggeredAt !== undefined) return a.triggeredAt;
  if (a.move === 'flurry') return a.wind + a.active * (index === 0 ? 0 : index === 1 ? 0.22 : 0.76);
  return a.wind + (a.active * index) / max(1, a.hits);
}

export function attackClock(a: Assault, age = a.age) {
  const load = clamp(age / max(1 / 60, a.wind)),
    elapsed = age - a.wind;
  const previous = a.beat ? contactTime(a, a.beat - 1) : a.wind;
  const step = (a.beat < a.hits ? contactTime(a, a.beat) : a.wind + a.active) - previous,
    release = clamp(elapsed / max(1 / 60, a.active));
  const settle = ease((elapsed - a.active) / max(1 / 60, a.end - a.wind - a.active));
  const since = a.beat ? max(0, age - previous) : -1;
  const kick = since < 0 ? 0 : 1 - ease(since / 0.18);
  const cock = ease(load) * (1 - release);
  const sustain = ease(load) * (1 - settle);
  return { load, elapsed, step, release, settle, since, kick, cock, sustain };
}

// A direction toward a fixed point, including after an overshoot. Both directions
// are in the room's +Z bearing convention; soldier yaw flips Z at its call site.
export function bearing(a: Assault, target: Point = a.target) {
  return Math.atan2(target[0] - a.origin[0], target[2] - a.origin[2]);
}

type LatticePose = { act: 'attack' | 'walk' | 'hit' | 'idle'; age: number; rise: number; curl: number; heat: number };

/** Use the original 20 Hz contact at .45. Motion between contacts is sampled
 * on that actor's native atlas, retaining its seed, colours and wounds. */
export function latticePose(a: Assault): LatticePose {
  const { load, elapsed, step, since, kick, settle, sustain } = attackClock(a);
  const recovery = ease(elapsed / max(0.05, a.end - a.wind));
  const strike = (hold: number, release: number) => (elapsed < 0 ? 0.45 * hold : 0.45 + 0.41 * release);
  const sample = (age: number, rise = 0, curl = 0, heat = 0, act: LatticePose['act'] = 'attack') => ({
    act,
    age,
    rise,
    curl,
    heat,
  });
  if (a.move === 'bite') {
    return sample(a.age, 0, 0, 0.23 * sin(load * pi) * sustain);
  } else if (a.move === 'swipe') {
    return sample(a.age, 0, 0, 0.19 * kick);
  } else if (a.move === 'pounce') {
    const spring = ease((load - 0.4) / 0.6);
    return sample(
      strike(0.42 * ease(load / 0.4) + 0.58 * spring, recovery),
      0,
      0.34 * sin(pi * min(1, load * 1.62)) + 0.14 * kick,
      0.34 * spring * (1 - recovery),
    );
  } else if (a.move === 'rake') {
    if (load < 0.67) return sample(a.age * 2.4, 0, 0.08 * load, 0.12 * load, 'walk');
    return sample(strike((load - 0.67) / 0.33, Math.sqrt(recovery)), 0, 0.12 * sin(pi * recovery), 0.28 * kick);
  } else if (a.move === 'latch') {
    return sample(
      strike(load * load, a.held ? 0.09 + 0.1 * kick : recovery),
      a.held ? 0.44 + 0.06 * sin(21 * a.age) : 0,
      0.23 * sin(pi * load),
      0.45 * sustain,
    );
  } else if (a.move === 'ambush') {
    return sample(
      strike(load ** 3, 1 - (1 - recovery) ** 2),
      0,
      0.28 * ease(load / 0.3) * (1 - ease((load - 0.58) / 0.41)) + 0.32 * kick,
      0.32 * kick,
    );
  } else if (a.move === 'flurry') {
    // Each blow uses a separate backstroke. Pull through quickly, then
    // gather toward the next strike, accelerating from the last anticipation.
    if (!a.beat) return sample(0.45 * ease(load), 0, 0, 0.18 * load);
    if (a.beat >= a.hits)
      return sample(
        0.45 + 0.41 * ease(since / max(0.03, a.end - contactTime(a, a.hits - 1))),
        0,
        0.05 * kick,
        0.27 * kick,
      );
    const u = clamp(since / max(0.01, step));
    const f =
      u < 0.26
        ? 0.45 + 0.17 * ease(u / 0.26)
        : u < 0.65
          ? 0.62 - 0.45 * ease((u - 0.26) / 0.39)
          : 0.17 + 0.28 * ease((u - 0.65) / 0.35);
    return sample(f, 0, 0.045 * sin(pi * u), 0.31 * kick);
  } else if (a.move === 'slam') {
    return sample(
      strike(0.59 * ease(load / 0.54) + 0.41 * ease((load - 0.81) / 0.19), recovery ** 1.3),
      0,
      0.14 * kick,
      0.39 * sustain,
    );
  } else if (a.move === 'grab') {
    return sample(
      strike(0.7 * load + 0.3 * load ** 5, a.held ? 0.12 + 0.03 * sin(a.age * 12) : recovery),
      0,
      0.08 * sustain,
      0.24 * sustain,
    );
  } else if (a.move === 'charge') {
    return load < 0.72
      ? sample(a.age * 2.2, 0, 0.12 * ease(load / 0.5), 0.3 * load, 'walk')
      : sample(strike((load - 0.72) / 0.28, Math.sqrt(recovery)), 0, 0.12 * (1 - recovery), 0.37 * kick);
  } else if (a.move === 'desperation') {
    if (load < 0.24) return sample((0.16 * load) / 0.24, 0, (0.17 * load) / 0.24, 0.33 * load, 'hit');
    return sample(strike(ease((load - 0.24) / 0.76), recovery), 0, 0.18 * (1 - settle), 0.5 * sustain);
  }
  return sample(0, 0, 0, 0, 'idle');
}

type Exposure = readonly [clip: string, u: number, yaw: number];
export function flickerPose(a: Assault, age = a.age): Exposure {
  const { load, elapsed, release, since, settle } = attackClock(a, age);
  const yaw = a.move === 'flankShot' ? Math.atan2(a.target[0] - a.path[0], a.target[2] - a.path[2]) : bearing(a);
  if (settle > 0) return ['recover', settle, yaw];
  if (a.move === 'sweep') {
    const left = bearing(a, a.lanes[0]),
      right = bearing(a, a.lanes.at(-1));
    const arc = Math.atan2(sin(right - left), Math.cos(right - left));
    return [
      elapsed < 0 ? 'charge' : 'fire',
      elapsed < 0 ? load : release,
      left + arc * clamp((release * a.hits) / max(1, a.hits - 1)),
    ];
  } else if (a.move === 'pulse') {
    return elapsed < 0 ? ['charge', ease(load), yaw] : ['fire', clamp(since / 0.2), yaw];
  } else if (a.move === 'eruption') {
    if (load < 0.37) return ['listen', load / 0.37, yaw];
    return elapsed < 0 ? ['charge', ease((load - 0.37) / 0.63), yaw] : ['fire', Math.sqrt(release), yaw];
  } else if (a.move === 'discharge') {
    return elapsed < 0 ? ['charge', load ** 0.61, yaw] : ['fire', ease(release), yaw];
  } else if (a.move === 'flankShot') {
    if (load < 0.42) return ['shift', load / 0.42, bearing(a, a.path)];
    return elapsed < 0 ? ['charge', (load - 0.42) / 0.58, yaw] : ['fire', release ** 0.8, yaw];
  }
  return ['idle', 0, yaw];
}

/** Open the crown for an emergency hatch, draw a whip toward the target
 * or contract the entire rind before a corrosive discharge. */
export function nestPose(a: Assault) {
  const { load, release, kick, sustain } = attackClock(a);
  if (a.move === 'whip') {
    return { bend: 0.18 * (kick - 0.72 * sin(pi * load)), open: 0, bulge: 0.08 * sustain };
  } else if (a.move === 'hatch') {
    return { bend: 0, open: 0.37 * sustain, bulge: 0.11 * sustain * sin(pi * 3 * load) };
  } else if (a.move === 'rupture') {
    return { bend: 0, open: 0.2 * kick, bulge: mix(0.17 * ease(load), -0.18 * release, release) * sustain };
  }
  return { bend: 0, open: 0, bulge: 0 };
}
