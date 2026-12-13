// A correction eased on screen: when the room's word moves the player's own probe from where it was predicted, the
// rules' state stands at the room's place at once, and only the drawing glides there over a moment, never jumping.
// A correction too far to glide (the room stood the probe elsewhere) is drawn at once.

import { type Place, type Probe, placeOf } from '../rules/rules.ts';

/** Placeholders, not game design, until the owner sets how things move: how long a correction takes to fall to 1/e
 *  of itself as drawn, seconds, and the farthest the drawn probe stands from the rules' own, in world units. */
export const PLACEHOLDER_SMOOTHING = { settleSeconds: 0.07, snapUnits: 2 } as const;
/** Under this, in world units, the drawn probe is the rules' own: a correction too small to see is gone. */
const SETTLED = 1e-3;
const NONE: Place = { x: 0, y: 0 };

export class Smoothing {
  private offset = NONE;

  /** The rules' probe moved from `was` to `now` on the room's word: the drawing stays where it was, to ease over. */
  moved(was: Probe | null, now: Probe | null): void {
    if (!was || !now) return;
    const [from, to] = [placeOf(was), placeOf(now)];
    this.offset = this.within({ x: this.offset.x + from.x - to.x, y: this.offset.y + from.y - to.y });
  }

  /** How far from the rules' probe to draw it, `seconds` after the last time asked. */
  eased(seconds: number): Place {
    const kept = Math.exp(-Math.max(0, seconds) / PLACEHOLDER_SMOOTHING.settleSeconds);
    this.offset = this.within({ x: this.offset.x * kept, y: this.offset.y * kept });
    return this.offset;
  }

  /** `offset`, or none when it is too small to see or too far to glide. */
  private within(offset: Place): Place {
    const far = Math.hypot(offset.x, offset.y);
    return far < SETTLED || far > PLACEHOLDER_SMOOTHING.snapUnits ? NONE : offset;
  }
}
