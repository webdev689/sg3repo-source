// The blade's swing, as No Shores' first person swings a sword: a press swings once, holding the button swings again
// as each blow ends, and the player's swings chain, the side cut, the overhead and the thrust, starting over after a
// second without a swing. A swing lasts three quarters of a second over five strike frames, and its blow lands as the
// third begins, the frames before it run fast and the rest after it slower.

/** The six ways a blow comes, as the first person's pictures draw them. */
export const DIRECTIONS = ['down', 'downLeft', 'left', 'right', 'downRight', 'up'] as const;
export type Direction = (typeof DIRECTIONS)[number];

/** A swing's time, its strike frames, the frame its blow lands on, and how fast its frames run before and after the
 *  blow (No Shores' `STRIKE_PACE`). */
export const SWING_SECONDS = 0.75;
export const STRIKE_FRAMES = 5;
export const HIT_FRAME = 2;
export const STRIKE_PACE = { windup: 0.75, recover: 0.55 } as const;
/** The ways the player's swings chain, and how long without a swing starts the chain over, seconds (No Shores'
 *  `CHAIN` and its sixty ticks of `CHAIN_RESTS`). */
export const CHAIN: readonly Direction[] = ['left', 'down', 'up'];
export const CHAIN_RESTS = 1;
/** The element's pulse on the blade's edge: its light climbs this many palette steps and falls back, once this many
 *  seconds. */
export const PULSE = { steps: 2, seconds: 1.6 } as const;

/** The steps the element is lifted `clock` seconds in: from none up to `PULSE.steps` and back, smoothly. */
export const elementPulse = (clock: number): number =>
  PULSE.steps * (0.5 - 0.5 * Math.cos((2 * Math.PI * clock) / PULSE.seconds));

/** A blow or an end due within this many seconds of now comes now. */
const DUE = 1e-6;

/** The strike frame a swing `length` frames long shows `time` seconds in, each frame `tick` long: the frames before
 *  the blow in the last three quarters of the time up to it, the first held before; the blow's as it lands; the rest
 *  over a little over half that time after it; null once it is over. */
export function pacedStep(time: number, tick: number, length: number): number | null {
  const lands = HIT_FRAME * tick;
  if (time < lands - DUE) {
    const start = lands * (1 - STRIKE_PACE.windup);
    const share = Math.max(0, (time - start) / (lands - start));
    return Math.max(0, Math.min(HIT_FRAME - 1, Math.floor(share * HIT_FRAME)));
  }
  const after = HIT_FRAME + Math.floor(((time - lands) / (lands * STRIKE_PACE.recover)) * (length - HIT_FRAME));
  return after < length ? after : null;
}

/** The way after `last` in the chain, from its first with none. */
export const chained = (last: Direction | null): Direction =>
  CHAIN[last === null ? 0 : (CHAIN.indexOf(last) + 1) % CHAIN.length] ?? 'left';

export class Blade {
  private direction: Direction = 'left';
  private time: number | null = null;
  /** The last swing's way, and the seconds since a swing was under way. */
  private last: Direction | null = null;
  private rested: number = CHAIN_RESTS;
  /** How many swings have begun: each begins its own arc. */
  swings = 0;

  /** The swing under way, its way, or null at rest. */
  get striking(): Direction | null {
    return this.time === null ? null : this.direction;
  }

  /** The seconds into the swing under way, or null at rest. */
  get elapsed(): number | null {
    return this.time;
  }

  /** How far through the swing under way, 0 to 1, or null at rest. */
  get progress(): number | null {
    return this.time === null ? null : Math.min(1, this.time / SWING_SECONDS);
  }

  /** How far through a swing its blow lands. */
  get lands(): number {
    return HIT_FRAME / STRIKE_FRAMES;
  }

  /** The strike frame the first person shows, 0 at rest. */
  get frame(): number {
    if (this.time === null) return 0;
    return pacedStep(this.time, SWING_SECONDS / STRIKE_FRAMES, STRIKE_FRAMES) ?? 0;
  }

  /** Ends a swing at once: the blade went from the hand. */
  cancel(): void {
    this.time = null;
  }

  /** Swings at once if no swing is under way: a click kept through a draw, the swing starting as it ends. */
  swing(): void {
    if (this.time === null) this.update(0, true, false);
  }

  /** Moves the swing on by `seconds` with the swing button `pressed` since the last frame or `held`. Answers whether a
   *  blow landed. A press once its blow has landed swings again at once. */
  update(seconds: number, pressed: boolean, held: boolean): boolean {
    let landed = false;
    if (this.time !== null) {
      const lands = HIT_FRAME * (SWING_SECONDS / STRIKE_FRAMES);
      const before = this.time;
      this.time += Math.max(0, seconds);
      landed = before < lands - DUE && this.time >= lands - DUE;
      // The chain rests from the swing's end, not from the frame it ends in.
      if (this.time >= SWING_SECONDS - DUE) [this.rested, this.time] = [Math.max(0, this.time - SWING_SECONDS), null];
    } else this.rested += Math.max(0, seconds);
    const followingThrough = this.time !== null && this.time >= (HIT_FRAME + 1) * (SWING_SECONDS / STRIKE_FRAMES) - DUE;
    if ((followingThrough && pressed) || (this.time === null && (pressed || held))) {
      this.direction = chained(this.rested < CHAIN_RESTS ? this.last : null);
      [this.last, this.time, this.rested] = [this.direction, 0, 0];
      this.swings += 1;
    }
    return landed;
  }
}
