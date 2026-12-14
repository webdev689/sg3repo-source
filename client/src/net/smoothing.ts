// A correction eased on screen: when the room's word moves the player's own body from where it was predicted, the
// walker's state stands at the room's place at once, and only the drawing glides there over a moment, never jumping.
// A correction too far to glide (the room stood the body elsewhere) is drawn at once.

import { type Body, type Place, placeOf } from '../rules/walker.ts';

/** Placeholders, not game design, until the owner sets how things move: how long a correction takes to fall to 1/e
 *  of itself as drawn, seconds, and the farthest the drawn body stands from the walker's own, in metres. */
export const PLACEHOLDER_SMOOTHING = { settleSeconds: 0.07, snapUnits: 2 } as const;
/** Under this, in metres, the drawn body is the walker's own: a correction too small to see is gone. */
const SETTLED = 1e-3;
const NONE: Place = { x: 0, y: 0, z: 0 };

export class Smoothing {
  private offset = NONE;

  /** The walker's body moved from `was` to `now` on the room's word: the drawing stays where it was, to ease over. */
  moved(was: Body | null, now: Body | null): void {
    if (!was || !now) return;
    const [from, to, { x, y, z }] = [placeOf(was), placeOf(now), this.offset];
    this.offset = this.within({ x: x + from.x - to.x, y: y + from.y - to.y, z: z + from.z - to.z });
  }

  /** How far from the walker's body to draw it, `seconds` after the last time asked. */
  eased(seconds: number): Place {
    const kept = Math.exp(-Math.max(0, seconds) / PLACEHOLDER_SMOOTHING.settleSeconds);
    this.offset = this.within({ x: this.offset.x * kept, y: this.offset.y * kept, z: this.offset.z * kept });
    return this.offset;
  }

  /** `offset`, or none when it is too small to see or too far to glide. */
  private within(offset: Place): Place {
    const far = Math.hypot(offset.x, offset.y, offset.z);
    return far < SETTLED || far > PLACEHOLDER_SMOOTHING.snapUnits ? NONE : offset;
  }
}
