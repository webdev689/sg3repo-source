// A correction eased on screen: when the room's word moves the player's own body from where it was predicted, the
// walker's state stands at the room's place at once, and only the drawing glides there over a moment, never jumping.
// The body is drawn between the tick before and the last, so a correction that moves the last tick otherwise than the
// one before moves the one before with it until the next tick, as No Shores' does: the drawn body never jumps, at any
// share of a tick. A correction too far to glide (the room stood the body elsewhere) is drawn at once.

// A ship's world has its craft's place where a body's stands (`roomLink.test.ts`), so its corrections ease the same.
import { type Body, type Place, placeOf } from '../rules/walker.ts';

/** Placeholders, not game design, until the owner sets how things move: how long a correction takes to fall to 1/e
 *  of itself as drawn, seconds, and the farthest the drawn body stands from the walker's own, in metres. */
export const PLACEHOLDER_SMOOTHING = { settleSeconds: 0.07, snapUnits: 2 } as const;
/** Under this, in metres, the drawn body is the walker's own: a correction too small to see is gone. */
const SETTLED = 1e-3;
const NONE: Place = { x: 0, y: 0, z: 0 };

/** The bodies a body is drawn between: the last tick's, and the one before it. */
export interface Ticks {
  readonly body: Body | null;
  readonly previous: Body | null;
}

const plus = (one: Place, other: Place): Place => ({ x: one.x + other.x, y: one.y + other.y, z: one.z + other.z });
const less = (one: Place, other: Place): Place => ({ x: one.x - other.x, y: one.y - other.y, z: one.z - other.z });

export class Smoothing {
  private offset = NONE;
  /** How much farther the room's word moved the tick before than the last, since the last tick played. */
  private before = NONE;

  /** The room's word turned the ticks drawn between from `was` to `now`: the drawing stays where it was, to ease. */
  moved(was: Ticks, now: Ticks): void {
    if (!was.body || !now.body) return;
    const last = less(placeOf(was.body), placeOf(now.body));
    const offset = plus(this.offset, last);
    if (Math.hypot(offset.x, offset.y, offset.z) > PLACEHOLDER_SMOOTHING.snapUnits) {
      // Stood elsewhere: drawn there at once, the tick before with it.
      [this.offset, this.before] = [NONE, NONE];
      return;
    }
    this.offset = this.within(offset);
    if (was.previous && now.previous) {
      this.before = plus(this.before, plus(less(placeOf(now.previous), placeOf(was.previous)), last));
    }
  }

  /** What is left of the room's corrections, as last drawn: where the drawing stands off the rules' place, as No
   *  Shores' `settle` is. */
  get settle(): Place {
    return this.offset;
  }

  /** A tick played: the body is drawn from the last tick's on, so the tick before moves no more. */
  ticked(): void {
    this.before = NONE;
  }

  /** Where to draw a body `share` of a tick past `ticks.previous`, toward `ticks.body`, `seconds` after last asked:
   *  between the two, with what is left of the room's corrections. */
  drawnAt(ticks: Ticks, share: number, seconds: number): Place | null {
    if (!ticks.body) return null;
    const to = placeOf(ticks.body);
    const from = ticks.previous ? less(placeOf(ticks.previous), this.before) : to;
    const kept = Math.exp(-Math.max(0, seconds) / PLACEHOLDER_SMOOTHING.settleSeconds);
    this.offset = this.within({ x: this.offset.x * kept, y: this.offset.y * kept, z: this.offset.z * kept });
    const between = (axis: keyof Place): number => from[axis] + (to[axis] - from[axis]) * share + this.offset[axis];
    return { x: between('x'), y: between('y'), z: between('z') };
  }

  /** `offset`, or none when it is too small to see or too far to glide. */
  private within(offset: Place): Place {
    const far = Math.hypot(offset.x, offset.y, offset.z);
    return far < SETTLED || far > PLACEHOLDER_SMOOTHING.snapUnits ? NONE : offset;
  }
}
