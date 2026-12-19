// The Hollow Orbit's room sends, priorities and per-event mix. Shared recordings and levels live in audioBank.ts.
/** Sample rate of the dynamic wreck layers, in Hz. */
export const EFFECT_RATE = 48_000;

/** The least time, seconds, between two plays of each effect; any other leaves DEFAULT_FLOOR. */
// prettier-ignore
export const FLOORS: Readonly<Record<string, number>> = {
  fragDraw: 0.32, fragRelease: 0.32, fragHit: 0.068, fragBurst: 0.063, beaconDraw: 0.38, throw: 0.36, beaconLock: 0.46,
  beaconDrop: 0.44, awakening: 4.08, step: 0.16, click: 0.04, hit: 0.11, crack: 0.08, skitter: 0.37, down: 0.26,
  boot: 0.16, landing: 0.16, cloth: 0.12, scrape: 0.26,
  husk: 0.5, roar: 1.75, gate: 0.4, comm: 0.22, buzz: 0.6, alarm: 0.7, weak: 0.18, strafe: 5, convoy: 4,
  skitterDown: 0.14, flesh: 0.065, ricochet: 0.066, equip: 0.12, clear: 0.75, trauma: 3.8, rise: 3.9, lock: 1.1,
  tag1: 0.28, tag2: 0.28, tag3: 0.28, dash: 0.26, supply: 0.34, rupture: 0.055, bwHit: 0.064, bwSlam: 0.41,
  bwCrack: 0.2, bwOpen: 0.2, bwDeath: 3.84, bwWindup: 0.51, bwSeed: 0.82, bwHatch: 0.09,
};
export const DEFAULT_FLOOR = 0.042;
/** How far each effect's playback rate strays either way, at random, as a share of its own. */
// prettier-ignore
export const VARIATION: Readonly<Record<string, number>> = {
  step: 0.023, hit: 0.058, crack: 0.16, down: 0.16, skitter: 0.11, husk: 0.13, gun: 0.033, auto: 0.04, plasma: 0.025,
  beam: 0.027, gatling: 0.023, blast: 0.12, skitterDown: 0.046, ricochet: 0.052, flesh: 0.055, equip: 0.04,
  rupture: 0.041, dash: 0.053, bwHit: 0.042,
  boot: 0.025, landing: 0.027, cloth: 0.032, scrape: 0.022,
};
/** The effects that lift the independent combat percussion. */
// prettier-ignore
export const LIFTS: readonly string[] = [
  'fragBurst', 'beaconDrop', 'rupture', 'dash', 'bwWindup', 'bwSlam', 'bwCrack', 'bwOpen', 'hit', 'roar', 'blast',
  'deploy', 'weak', 'gun', 'gatling', 'plasma', 'auto', 'beam', 'husk', 'skitter', 'bwSeed', 'bwHatch',
];
/** The effects that lower the music, and for how long, seconds. */
// prettier-ignore
export const DUCK: Readonly<Record<string, number>> = {
  fragBurst: 0.43, beaconDrop: 0.38, awakening: 3.44, bwDeath: 3.85, bwWindup: 0.96, buzz: 0.67, comm: 0.67,
  roar: 1.11, strafe: 5.13, transmat: 0.67, trauma: 2.34, tag1: 1.13, tag2: 1.13, tag3: 1.13, supply: 0.47,
  rupture: 0.42, bwSlam: 0.43, bwDeathR: 3.34, bwRage: 0.97,
  hullFlex: 1.86, blindTap: 1.35, looseGlass: 0.91, hatchDrag: 1.4, wireSnap: 0.4, nestRustle: 1.55,
  ductLeft: 1.27, ductRight: 1.63, ventWest: 0.61, ventEast: 0.63,
  doorHit1: 0.71, doorHit2: 0.4, doorHit3: 1.51, doorHit4: 0.65, doorHit5: 0.6, doorBreak: 0.83, doorRush: 0.82,
};
/** Each cue's level. */
// prettier-ignore
export const WEIGHTS: Readonly<Record<string, number>> = {
  pumps: 0.26, quarantine: 0.51,
  title: 0.72, survey: 0.87, wreck: 0.93, signal: 1, identity: 0.77, hunt: 0.67, bulwark: 0.69, sky: 0.88, siege: 0.68,
  arrival: 0.86, aftermath: 0.84, release: 0.84,
};
/** The room each cue plays in. */
// prettier-ignore
export const SPACE: Readonly<Record<string, string>> = {
  triage:'gallery', pumps:'vault', quarantine:'gallery', ossuary:'vault',
  title: 'bridge', survey: 'flats', wreck: 'gallery', identity: 'gallery', signal: 'gallery', hunt: 'vault',
  bulwark: 'vault', sky: 'flats', siege: 'flats', arrival: 'bridge', aftermath: 'bridge', release: 'vault',
};
/** The cues heard inside the wreck: moving between two of them keeps the same encounter's music. */
export const INTERIOR: ReadonlySet<string> = new Set(['signal', 'hunt', 'pumps', 'quarantine', 'triage', 'ossuary']);
// Reuse approved prints. Keep the same hunt loop running through the pump
// fight, then bring the opening wreck motif back under the recorders.
/** The cues that play another's recordings, by the cue whose they are. */
export const TAKES: Readonly<Record<string, string>> = { pumps: 'hunt', quarantine: 'wreck' };
/** The cues with no lead of their own, only their room. */
export const SILENT: readonly string[] = ['triage', 'ossuary'];
/** How much of the effects each room sends back as echoes. */
export const DEPTH: Readonly<Record<string, number>> = { bridge: 0.28, gallery: 0.87, vault: 1, flats: 0.1 };
/** The echoes: each one's delay, seconds, its level and its pan. */
export const ECHOES: readonly (readonly [number, number, number])[] = [
  [0.032, 0.16, -0.62],
  [0.061, 0.132, 0.66],
  [0.117, 0.076, -0.27],
  [0.195, 0.043, 0.35],
];
/** Each effect's own level, where it is not 1. */
// prettier-ignore
export const TRIM: Readonly<Record<string, number>> = {
  bwSlam: 0.79, bwWindup: 0.82, bwDeath: 0.91, bwHit: 0.89, bwCrack: 0.94, bwOpen: 1.04, gatling: 1.51, beam: 0.84, comm: 1.14,
  tag1: 1.06, tag2: 1.06, tag3: 1.06, strafe: 0.91, supply: 1.08, plasma: 0.89, rupture: 0.93,
};
/** Each effect's standing at the cap: a newer one takes the place of the oldest of the lowest, never of a higher. */
// prettier-ignore
export const RANK: Readonly<Record<string, number>> = {
  fragDraw: 4, fragRelease: 4, fragHit: 3, fragBurst: 7, beaconDraw: 4, beaconLock: 5, beaconDrop: 6, awakening: 7,
  bwDeath: 8, bwDeathR: 8, bwWindup: 6, bwSlam: 6, bwCrack: 6, bwOpen: 6, tag1: 5, tag2: 5, tag3: 5, supply: 4, alarm: 4,
  transmat: 8, strafe: 8, comm: 5, lock: 6, roar: 4, trauma: 6, convoy: 5, deploy: 5, dash: 3, clear: 5, gate: 6,
  hit: 2, gun: 2, plasma: 2, auto: 2, beam: 2, gatling: 2, rupture: 4, throw: 4,
  boot: 1, cloth: 1, landing: 2, scrape: 2,
  hullFlex: 3, blindTap: 3, looseGlass: 3, hatchDrag: 3, wireSnap: 3, nestRustle: 3,
  ductLeft: 4, ductRight: 4, ventWest: 5, ventEast: 5,
  doorHit1: 5, doorHit2: 5, doorHit3: 5, doorHit4: 5, doorHit5: 6, doorBreak: 7, doorRush: 6,
};
/** The most effects that sound at once. */
export const MOST_VOICES = 26;

/** The limiter's curve: a soft tanh, the bus before it holding transients up to 2.5 full scale. */
export const LIMITER = Float32Array.from(
  { length: 8193 },
  (_entry, i) => 0.763 * Math.tanh((0.928 * 1.198 * (i - 4096)) / (0.4 * 4096 * 0.763)),
);

/** The mixer's own seeded generator, which strays the effects' pitch, so a run sounds the same each time. */
export class Wobble {
  private seed = 564074;

  /** The next number, from 0 up to 1. */
  next(): number {
    return (this.seed = (Math.imul(this.seed, 1664525) + 1013904223) >>> 0) / 4294967296;
  }
}

/** Use one contact clock across weapons, camera views and surfaces. */
export class Contacts {
  private feet = 0;
  private readonly rolls = new Map<string, number>();

  next(name: string, space: string | undefined): readonly [string, number] {
    // Shared contacts use direct bank IDs and leave both gait and pack variations alone.
    if (name === 'boot' || name === 'landing' || name === 'cloth' || name === 'scrape') return [name, 0];
    if (name === 'gatling') name = 'breech';
    if (name === 'step') {
      const steps = [0, 1, 3, 2, 1, 0, 2, 3];
      const foot = this.feet++;
      return [(space === 'flats' ? 'orbit.dust' : 'orbit.metal') + steps[foot % 8], foot % 2 ? 0.12 : -0.12];
    }
    if (['skitterDown', 'fragHit', 'dash', 'flesh', 'rupture', 'ricochet', 'breech'].includes(name)) {
      const order = [0, 2, 1, 2, 0, 1];
      const i = this.rolls.get(name) ?? 0;
      this.rolls.set(name, i + 1);
      const take = order[i % order.length];
      return ['orbit.' + name + (take || name === 'breech' ? String(take) : ''), 0];
    }
    if (/^reload(Dorset|Jovian|Gatling)$/.test(name)) return ['orbit.' + name.replace('reload', 'seat'), 0];
    return [name === 'magout' ? name : 'orbit.' + name, 0];
  }
}

/** Whether the effect `name` cuts short a playing `effect`: a lethal round or a new slam interrupts the exposed
 *  core's cry, and a death the brood's seeding. */
export function interrupts(name: string, effect: string): boolean {
  if (!['bwDeath', 'bwDeathR', 'bwWindup', 'bwSlam'].includes(name)) return false;
  return effect === 'bwRage' || (effect === 'bwSeed' && name.startsWith('bwDeath'));
}

/** Whether `name` may sound at `t`, its floor passed since it last did (`last`), which it then counts from. */
export function floorPassed(last: Map<string, number>, name: string, t: number): boolean {
  if (t - (last.get(name) ?? -99) < (FLOORS[name] || DEFAULT_FLOOR)) return false;
  last.set(name, t);
  return true;
}

/** The voice the effect `name` takes the place of, the cap reached: the oldest of the lowest rank of `voices`, each
 *  key with its effect, oldest first; or undefined where every one outranks it, and it gives way. */
export function victim<K>(voices: Iterable<readonly [K, string]>, name: string): K | undefined {
  let oldest: K | undefined;
  let lowest = Infinity;
  for (const [candidate, effect] of voices) {
    const priority = RANK[effect] || 0;
    if (priority < lowest) [oldest, lowest] = [candidate, priority];
    if (!lowest) break;
  }
  return lowest > (RANK[name] || 0) ? undefined : oldest;
}
