// What a swing does to the view and the figure, as No Shores' attack feel has it: the view leans into the player's
// own swing as its blow lands, on a spring that overshoots a little and settles; and the figure drives forward into
// its blow and settles back, the eye in first person carried half as far. Only the drawing moves: where the player
// stands and looks is the walker's and the mouse's.
import { type Direction, HIT_FRAME, STRIKE_FRAMES, SWING_SECONDS } from './blade.ts';
import type { Kick } from './camera.ts';

/** A push on the view, as the camera takes a kick. */
export type Push = Kick;
const CHANNELS = ['yaw', 'pitch', 'ahead'] as const;

const DEGREE = Math.PI / 180;
/** The spring: how fast it swings back (radians a second) and how much it is damped; a push's peak is this share of
 *  the speed it is given over the spring's rate, so a push is given the speed that peaks at its own size. */
export const SPRING = { rate: 2 * Math.PI * 4.5, damping: 0.42, peak: 0.59 } as const;
/** The longest step the spring is run in, seconds. */
const STEP_S = 1 / 240;

/** Which way a stroke's blade travels across the view, -1 to the left to 1 to the right. */
const SIDE: Readonly<Record<Direction, number>> = {
  left: -1,
  right: 1,
  downLeft: -0.6,
  downRight: 0.6,
  down: 0,
  up: 0,
};

/** The lean into the player's own swing as its blow lands: along the stroke, down for an overhead, in for a
 *  thrust. */
export function leanOf(direction: Direction): Push {
  const down = direction === 'down' || direction === 'downLeft' || direction === 'downRight';
  return {
    yaw: 0.35 * DEGREE * SIDE[direction],
    pitch: down ? 0.4 * DEGREE : 0,
    ahead: direction === 'up' ? 0.03 : 0.01,
  };
}

/** The view's kick: a spring on each of its ways. */
export class ViewKick {
  private readonly offset = [0, 0, 0];
  private readonly speed = [0, 0, 0];

  /** Pushes the view, `strength` times as hard as `push` (1 as made). */
  push(push: Push, strength = 1): void {
    CHANNELS.forEach((channel, index) => {
      this.speed[index] = (this.speed[index] ?? 0) + (push[channel] * strength * SPRING.rate) / SPRING.peak;
    });
  }

  /** Runs the springs on by `seconds`. */
  update(seconds: number): void {
    for (let left = seconds; left > 1e-9; left -= STEP_S) {
      const step = Math.min(STEP_S, left);
      for (let index = 0; index < CHANNELS.length; index += 1) {
        const [place, speed] = [this.offset[index] ?? 0, this.speed[index] ?? 0];
        const pull = -SPRING.rate * SPRING.rate * place - 2 * SPRING.damping * SPRING.rate * speed;
        this.speed[index] = speed + pull * step;
        this.offset[index] = place + (this.speed[index] ?? 0) * step;
      }
    }
  }

  /** The view's push now. */
  get now(): Push {
    return { yaw: this.offset[0] ?? 0, pitch: this.offset[1] ?? 0, ahead: this.offset[2] ?? 0 };
  }
}

/** How far each stroke drives in (metres): a thrust most, an overhead and the slants less, a sweep least. */
const DRIVE: Readonly<Record<Direction, number>> = {
  up: 0.32,
  down: 0.2,
  downLeft: 0.2,
  downRight: 0.2,
  left: 0.14,
  right: 0.14,
};
/** The drive begins this share of the way to the landing, holds this long past it (seconds), and settles back over
 *  this share of the follow-through; the body dips this share of the drive as it lands. */
const DRIVE_FROM = 0.5;
const HOLD_S = 0.05;
const SETTLE = 0.7;
const DIP = 0.15;
/** Through the eyes, the player's own lunge carries the eye this share as far as it would carry their figure. */
export const OWN_LUNGE_EYE = 0.5;
/** When into a swing its blow lands, seconds. */
export const STRIKE_S = (HIT_FRAME / STRIKE_FRAMES) * SWING_SECONDS;

const smooth = (share: number) => {
  const clamped = Math.min(1, Math.max(0, share));
  return clamped * clamped * (3 - 2 * clamped);
};

/** How far the figure is driven ahead along its aim and dipped (metres), `elapsed` seconds into a swing `direction`
 *  that lands at `strike` and ends at `end`; `distance` scales it (1 as made). */
export function lungeOf(
  direction: Direction,
  elapsed: number,
  distance = 1,
  strike = STRIKE_S,
  end = SWING_SECONDS,
): { readonly ahead: number; readonly down: number } {
  const drive = DRIVE[direction] * distance;
  const from = strike * DRIVE_FROM;
  const settled = strike + HOLD_S + Math.max(end - strike - HOLD_S, 0) * SETTLE;
  const share =
    elapsed < strike
      ? smooth((elapsed - from) / Math.max(strike - from, 1e-6))
      : 1 - smooth((elapsed - strike - HOLD_S) / Math.max(settled - strike - HOLD_S, 1e-6));
  return { ahead: drive * share, down: drive * DIP * share };
}
