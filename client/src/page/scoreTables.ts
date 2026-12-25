// How the Hollow Orbit's sounds share the mixer: the music's bar, the echoes, the pitch's wobble, the player's feet and
// which sound gives way to which. Each sound's own settings are in the sound sheet (platform/sounds.json).
import { MUSIC, ROOMS, SOUNDS, soundOf } from '../platform/soundSheet.ts';

/** The least time, seconds, between two plays of a sound the sheet gives none. */
export const DEFAULT_FLOOR = 0.042;
/** The music's bar, seconds: four beats at 100 a minute. Every theme is a whole number of them long. */
export const BAR = 2.4;
export const BEAT = BAR / 4;
/** The echoes: each one's delay, seconds, its level and its pan. */
export const ECHOES: readonly (readonly [number, number, number])[] = [
  [0.032, 0.16, -0.62],
  [0.061, 0.132, 0.66],
  [0.117, 0.076, -0.27],
  [0.195, 0.043, 0.35],
];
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

/** Which of a sound's takes plays: each once, in a new order every round, and never one twice running. */
export class Takes {
  private readonly wobble = new Wobble();
  private readonly rounds = new Map<string, { left: string[]; last?: string }>();

  next(name: string, takes: readonly string[]): string | undefined {
    if (takes.length < 2) return takes[0];
    let round = this.rounds.get(name);
    if (!round) this.rounds.set(name, (round = { left: [] }));
    const { last } = round;
    if (!round.left.length) round.left = [...takes];
    const open = round.left.filter((take) => take !== last);
    const take = open[Math.floor(this.wobble.next() * open.length)]!;
    round.left = round.left.filter((other) => other !== take);
    round.last = take;
    return take;
  }
}

/** Use one contact clock across weapons, camera views and surfaces. */
export class Contacts {
  private feet = 0;

  /** The sheet's name for the sound `name` in the room `space`, its outdoor one on the flats where it has one, and
   *  the side it falls on: the player's own feet alternate. */
  next(name: string, space: string | undefined): readonly [string, number] {
    const outside = !!ROOMS[space ?? '']?.outside && name + '.flats' in SOUNDS;
    const foot = name === 'step' || name === 'court.step';
    return [outside ? name + '.flats' : name, foot ? (this.feet++ % 2 ? 0.16 : -0.16) : 0];
  }
}

/** Whether the effect `name` cuts short a playing `effect`. */
export const interrupts = (name: string, effect: string): boolean =>
  !!soundOf(effect).stoppedBy?.some((cut) => (cut.endsWith('*') ? name.startsWith(cut.slice(0, -1)) : name === cut));

/** Whether `name` may sound at `t`, its floor passed since it last did (`last`), which it then counts from. */
export function floorPassed(last: Map<string, number>, name: string, t: number): boolean {
  if (t - (last.get(name) ?? -99) < (soundOf(name).gap ?? DEFAULT_FLOOR)) return false;
  last.set(name, t);
  return true;
}

/** The voice the effect `name` takes the place of, the cap reached: the oldest of the lowest rank of `voices`, each
 *  key with its effect, oldest first; or undefined where every one outranks it, and it gives way. */
export function victim<K>(voices: Iterable<readonly [K, string]>, name: string): K | undefined {
  let oldest: K | undefined;
  let lowest = Infinity;
  for (const [candidate, effect] of voices) {
    const priority = soundOf(effect).rank ?? 0;
    if (priority < lowest) [oldest, lowest] = [candidate, priority];
    if (!lowest) break;
  }
  return lowest > (soundOf(name).rank ?? 0) ? undefined : oldest;
}

/** Whether the cue after `from` goes on with its encounter, as the threat detector changes the music of one: inside the
 *  wreck, on the flats of Raum or on a planet. A door's blow or a first shot still pending then belongs to it. */
export function sameEncounter(from: string, to: string): boolean {
  const [was, now] = [MUSIC[from], MUSIC[to]];
  return (
    (!!was?.inside && !!now?.inside) ||
    (!!was?.mood && !!now?.mood) ||
    (from === 'sky' && to === 'siege') ||
    (from === 'siege' && to === 'sky')
  );
}
