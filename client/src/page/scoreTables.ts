// The Hollow Orbit's room sends, priorities and per-event mix. Shared recordings and levels live in audioBank.ts.

/** The least time, seconds, between two plays of each effect; any other leaves DEFAULT_FLOOR. */
// prettier-ignore
export const FLOORS: Readonly<Record<string, number>> = {
  flickerIdle: 1.36, flickerHurt: 0.14, flickerDeath: 1.65, flickerStun: 0.61, flickerShift: 0.48,
  dorsetShot: 0.065, dorsetReload: 0.28,
  fragDraw: 0.32, fragRelease: 0.32, fragHit: 0.068, fragBurst: 0.063, beaconDraw: 0.38, throw: 0.36, beaconLock: 0.46,
  beaconDrop: 0.44, awakening: 4.08, step: 0.16, click: 0.04, hit: 0.11, crack: 0.08, skitter: 0.37, down: 0.26,
  boot: 0.16, landing: 0.16, cloth: 0.12, scrape: 0.26,
  'court.step': 0.16, 'court.ward': 1, 'fight.near': 0.09, 'fight.low': 0.5, 'loot.land': 0.07,
  'foe.soldierStep': 0.07, 'foe.huskStep': 0.09, 'foe.skitterRun': 0.24, 'foe.bulwarkStep': 0.3,
  husk: 0.5, roar: 1.75, gate: 0.4, comm: 0.22, buzz: 0.6, alarm: 0.7, weak: 0.18, convoy: 4,
  skitterDown: 0.14, flesh: 0.065, ricochet: 0.066, equip: 0.12, clear: 0.75, trauma: 3.8, rise: 3.9, lock: 1.1,
  tag1: 0.28, tag2: 0.28, tag3: 0.28, dash: 0.26, supply: 0.34, rupture: 0.055, bwHit: 0.064, bwSlam: 0.41,
  bwCrack: 0.2, bwOpen: 0.2, bwDeath: 3.84, bwWindup: 0.51, bwSeed: 0.82, bwHatch: 0.09,
};
export const DEFAULT_FLOOR = 0.042;
/** How far each effect's playback rate strays either way, at random, as a share of its own. */
// prettier-ignore
export const VARIATION: Readonly<Record<string, number>> = {
  dorsetShot: 0.025,
  step: 0.075, hit: 0.11, crack: 0.16, down: 0.16, skitter: 0.11, husk: 0.13, gun: 0.033, auto: 0.04, plasma: 0.025,
  beam: 0.027, gatling: 0.067, blast: 0.12, skitterDown: 0.096, ricochet: 0.115, flesh: 0.137, equip: 0.04,
  rupture: 0.041, dash: 0.053, bwHit: 0.042,
  boot: 0.025, landing: 0.027, cloth: 0.032, scrape: 0.022,
  'court.step': 0.075, 'move.crouch': 0.06, 'fight.near': 0.12, 'loot.land': 0.08,
  'foe.soldierStep': 0.1, 'foe.huskStep': 0.12, 'foe.skitterRun': 0.12, 'foe.bulwarkStep': 0.05,
  bladeImpactCrimson: 0.16, bladeImpactJovian: 0.16, bladeImpactSaturnian: 0.16, bladeImpactDorset: 0.16,
};
/** The effects that lift the combat percussion, or the battle loop while that is missing. */
// prettier-ignore
export const LIFTS: readonly string[] = [
  'fragBurst', 'beaconDrop', 'rupture', 'dash', 'bwWindup', 'bwSlam', 'bwCrack', 'bwOpen', 'hit', 'roar', 'blast',
  'deploy', 'weak', 'dorsetShot', 'gun', 'gatling', 'plasma', 'auto', 'beam', 'husk', 'skitter', 'bwSeed', 'bwHatch',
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
/** Crossfade lengths in seconds for cuts with their own timing. */
export const CUE_FADE: Readonly<Record<string, number>> = {
  release: 0.29,
  wreck: 0.71,
  sky: 0.36,
  signal: 1.05,
  quarantine: 1.6,
};
/** The music's bar, seconds: four beats at 100 a minute. Every theme is a whole number of them long. */
export const BAR = 2.4;
export const BEAT = BAR / 4;
/** Each cue's level. */
// prettier-ignore
export const WEIGHTS: Readonly<Record<string, number>> = {
  pumps: 0.74, quarantine: 0.68,
  title: 0.72, survey: 0.56, wreck: 0.93, signal: 1, identity: 0.93, hunt: 0.67, bulwark: 0.69, sky: 0.88, siege: 0.68,
  arrival: 0.86, aftermath: 0.84, release: 0.84, vessel: 0.445,
};
/** The room each cue plays in. */
// prettier-ignore
export const SPACE: Readonly<Record<string, string>> = {
  triage:'gallery', pumps:'vault', quarantine:'gallery', ossuary:'vault',
  title: 'bridge', survey: 'flats', wreck: 'gallery', identity: 'gallery', signal: 'gallery', hunt: 'vault',
  bulwark: 'vault', sky: 'flats', siege: 'flats', arrival: 'bridge', aftermath: 'bridge', release: 'vault',
  vessel: 'bridge',
};
/** The cues heard inside the wreck: moving between two of them keeps the same encounter's music. */
export const INTERIOR: ReadonlySet<string> = new Set(['signal', 'hunt', 'pumps', 'quarantine', 'triage', 'ossuary']);
// Two passage cues that used to repeat Hunt and Wreck. Neither has a combat stem.
export const PASSAGES: Readonly<Record<string, 'v6/signal' | 'v6/wreck'>> = {
  pumps: 'v6/signal',
  quarantine: 'v6/wreck',
};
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
/** Each effect's share of the level its recording is levelled to (`soundMeasure.ts`), as No Shores' world sounds
 *  have (its `combat/worldSounds.ts`): every sound half as loud again; a footstep a third, half No Shores' two-thirds,
 *  which the owner heard too loud; and a reload in the player's hands 1.4 times a shot's share, 3 dB
 *  under the v3 mix's twice, which the owner heard a little too loud. All are lifted alike, so the mission's effects,
 *  the median of them, stand as loud against the music as they did (measured offline). */
export const STEP_LEVEL = 1 / 3;
/** A landing, 17.5 dB under a shot's share, as the owner picked. A beacon's drop plays the same take at a shot's. */
export const LANDING_LEVEL = 0.2;
export const FIGHT_LEVEL = 1.5;
export const RELOAD_LEVEL = 2.1;
export const EFFECTS_LIFT = 1.29;
/** The shares of the sounds that had none before the owner's picks: each stands under what it goes with, a step as
 *  quiet as the player's own but in Sol Court, whose music is fuller, the menus' under their click, and only the
 *  Bulwark's tread and the player's fall as loud as a fight. An enemy's is its level beside the player, before its
 *  distance. */
// prettier-ignore
export const MOMENT_LEVEL: Readonly<Record<string, number>> = {
  'court.step': 0.5, 'court.hold': 0.35, 'court.ward': 0.5, 'court.buy': 0.6, 'court.refuse': 0.4,
  'menu.move': 0.3, 'menu.open': 0.4, 'menu.close': 0.4, 'menu.wear': 0.4,
  'move.crouch': 0.25, 'loot.land': 0.5,
  'fight.near': 0.9, 'fight.low': 0.7, 'fight.defeat': FIGHT_LEVEL, 'fight.pick': 0.4, 'fight.ready': 0.5,
  'foe.soldierStep': STEP_LEVEL, 'foe.huskStep': 0.4, 'foe.skitterRun': 0.4, 'foe.bulwarkStep': FIGHT_LEVEL,
};
/** The owner's turn-downs in the v3 mix (its `Saved trim (dB)`) that still hold under the rule, by take: the sounds
 *  around a fight the owner set 9 dB or more under their recordings, which the rule would otherwise lift as loud as a
 *  shot. The guns' shots lose theirs, which had put them under the footsteps, and neither a reload nor the Bulwark's
 *  wind-up, the warning to dodge, takes any. */
// prettier-ignore
export const TURNED_DOWN: Readonly<Record<string, number>> = {
  scrape: -12, cloth: -11, boost: -13, vent: -10, charge: -16, swap: -9, throw: -14, ricochet: -11, shriek: -10,
  glass: -11, door: -14,
};
/** Each effect's own level, where it is not 1. */
// prettier-ignore
const TRIM: Readonly<Record<string, number>> = {
  flickerIdle: 0.62, flickerHurt: 0.7,
  dorsetShot: 0.48, dorsetReload: 0.27,
  bwSlam: 1.35, bwRage: 1.5, bwWindup: 0.82, bwDeath: 0.91, bwHit: 0.89, bwCrack: 0.94, bwOpen: 1.04, gatling: 0.84, comm: 0.72,
  tag1: 0.7, tag2: 0.7, tag3: 0.7, strafe: 0.91, supply: 0.72, heal: 0.8, alarm: 0.63, plasma: 0.95, rupture: 0.93,
  dash: 1.8, throw: 2, fragRelease: 2, gate: 2, lock: 2.5,
  doorHit4: 2.5, doorHit5: 1.2, doorBreak: 1.65, doorRush: 1.3, ventWest: 1.1,
};
/** Each reload's trim, by its gun or its maker's starter, so that all are heard about as loud: a fitted gun's is
 *  several takes at once, and the Crimson starter's a hiss of air. Where it is not 1. */
// prettier-ignore
const RELOAD_TRIM: Readonly<Record<string, number>> = {
  Crimson: 0.53, Gatling: 0.89, Dorset: 0.89, Jovian: 0.89,
  Horizon: 0.72, Firmament: 0.72, Oracle: 0.72, Warden: 0.72, Undertow: 0.62,
  Furrow: 0.71, Thresher: 0.71, Solstice: 0.71, Sickle: 0.71, Equinox: 0.71,
  Sentry: 0.85, Barrage: 0.85, Longwatch: 0.85, Breacher: 0.85, Marshal: 0.7,
};
/** The effect `name`'s own level in a mission. Every maker's blade is drawn and put away under a shot. */
export function trimOf(name: string): number {
  if (/^blade(Draw|Sheathe)/.test(name)) return 0.65;
  const reload = /^reload([A-Z][a-z]+)[01]?$/.exec(name)?.[1];
  return (reload ? RELOAD_TRIM[reload] : TRIM[name]) ?? 1;
}
/** Each effect's standing at the cap: a newer one takes the place of the oldest of the lowest, never of a higher. */
// prettier-ignore
export const RANK: Readonly<Record<string, number>> = {
  flickerCharge: 5, flickerFire: 5, flickerStun: 4, flickerShift: 4, flickerDeath: 4, flickerHurt: 2, flickerIdle: 2,
  dorsetShot: 1, dorsetReload: 1, soldierFall: 1, panthers: 5,
  fragDraw: 4, fragRelease: 4, fragHit: 3, fragBurst: 7, beaconDraw: 4, beaconLock: 5, beaconDrop: 6, awakening: 7,
  bwDeath: 8, bwDeathR: 8, bwWindup: 6, bwSlam: 6, bwCrack: 6, bwOpen: 6, tag1: 5, tag2: 5, tag3: 5, supply: 4, alarm: 4,
  transmat: 8, strafe: 8, comm: 5, lock: 6, roar: 4, trauma: 6, convoy: 5, deploy: 5, dash: 3, clear: 5, gate: 6,
  hit: 2, gun: 2, plasma: 2, auto: 2, beam: 2, gatling: 2, rupture: 4, throw: 4,
  boot: 1, cloth: 1, landing: 2, scrape: 2,
  'court.hold': 4, 'court.ward': 4, 'fight.near': 2, 'fight.low': 4, 'fight.defeat': 8, 'fight.pick': 4,
  'fight.ready': 4, 'loot.land': 1, 'foe.bulwarkStep': 4,
  hullFlex: 3, blindTap: 3, looseGlass: 3, hatchDrag: 3, wireSnap: 3, nestRustle: 3,
  ductLeft: 4, ductRight: 4, ventWest: 5, ventEast: 5,
  doorHit1: 5, doorHit2: 5, doorHit3: 5, doorHit4: 5, doorHit5: 6, doorBreak: 7, doorRush: 6,
};
/** The most effects that sound at once. */
export const MOST_VOICES = 26;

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

  next(name: string, space: string | undefined): readonly [string, number] {
    // Separate event clocks keep a hostile burst from silencing the player's own rifle.
    if (name === 'dorsetShot') return ['orbit.auto', 0];
    if (name === 'dorsetReload') return ['orbit.reloadDorset', 0];
    // Shared contacts use direct bank IDs.
    if (name === 'boot' || name === 'landing' || name === 'cloth' || name === 'scrape') return [name, 0];
    if (name === 'foe.soldierStep') return [space === 'flats' ? 'orbit.dust' : 'orbit.metal', 0];
    if (name === 'court.step') return [name, this.feet++ % 2 ? 0.16 : -0.16];
    if (name.includes('.')) return [name, 0];
    if (name === 'step') return [space === 'flats' ? 'orbit.dust' : 'orbit.metal', this.feet++ % 2 ? 0.16 : -0.16];
    return [name === 'magout' ? name : 'orbit.' + name, 0];
  }
}

/** Whether the effect `name` cuts short a playing `effect`: a lethal round or a new slam interrupts the exposed
 *  core's cry, and a death the brood's seeding. */
export function interrupts(name: string, effect: string): boolean {
  // Only one Flicker occupies the gallery. An interrupted charge must not give a false lock cue.
  if (name === 'flickerDeath') return effect.startsWith('flicker') && effect !== name;
  if (effect === 'flickerCharge') return name === 'flickerStun' || name === 'flickerFire';
  if (effect === 'flickerIdle') return name === 'flickerCharge';
  if (effect === 'flickerHurt') return name === 'flickerStun';
  if (/^reload[A-Z].+[01]$/.test(effect)) return /^(?:fire[A-Z]|reload[A-Z]|blade|equip|swap)/.test(name);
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
