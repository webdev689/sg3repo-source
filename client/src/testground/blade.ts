// The blade's swing as it shows: combat swings it (a press once, a held button again as each blow ends, the swings
// chaining the side cut, the overhead and the thrust), and the page shows each swing over five strike frames, its
// blow landing as the third begins, the frames before it run fast and the rest after it slower.
import { LANDS_TICKS, STRIKE_FRAMES, SWING_TICKS } from '../../../generated/messages/ts/combatLayout.ts';
import { TICK_HZ } from '../../../generated/messages/ts/rules.ts';
import type { ArmsReading } from '../rules/combat.ts';

/** The six ways a blow comes, as the first person's pictures draw them. */
export const DIRECTIONS = ['down', 'downLeft', 'left', 'right', 'downRight', 'up'] as const;
export type Direction = (typeof DIRECTIONS)[number];

/** A swing's time, its strike frames, the frame its blow lands on (combat's), and how fast its frames run before and
 *  after the blow (No Shores' `STRIKE_PACE`). */
export const SWING_SECONDS = SWING_TICKS / TICK_HZ;
export { STRIKE_FRAMES };
export const HIT_FRAME = (LANDS_TICKS * STRIKE_FRAMES) / SWING_TICKS;
export const STRIKE_PACE = { windup: 0.75, recover: 0.55 } as const;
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

/** The blade as the figure shows it: the swing under way's way, its seconds in and how far through, 0 to 1 (null at
 *  rest); how far through a swing its blow lands; the strike frame the first person shows, 0 at rest; and how many
 *  swings have begun, each its own arc. */
export interface BladeView {
  readonly striking: Direction | null;
  readonly elapsed: number | null;
  readonly progress: number | null;
  readonly lands: number;
  readonly frame: number;
  readonly swings: number;
}

/** How the blade of `arms` shows. */
export function bladeOf({ swing, swings }: ArmsReading): BladeView {
  const elapsed = swing?.elapsed ?? null;
  return {
    striking: swing?.way ?? null,
    elapsed,
    progress: elapsed === null ? null : Math.min(1, elapsed / SWING_SECONDS),
    lands: HIT_FRAME / STRIKE_FRAMES,
    frame: elapsed === null ? 0 : (pacedStep(elapsed, SWING_SECONDS / STRIKE_FRAMES, STRIKE_FRAMES) ?? 0),
    swings,
  };
}
