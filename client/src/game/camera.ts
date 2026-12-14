// Where the view looks: on the player's own body, following it by the placeholder framing (`PLACEHOLDER_FRAMING`),
// so a body that moves is seen to move before the view catches it up.

import { PLACEHOLDER_FRAMING } from './look.ts';

/** A point on the ground as the page draws it, metres: x right, y up. */
export interface Point {
  readonly x: number;
  readonly y: number;
}

const ORIGIN: Point = { x: 0, y: 0 };

export class Camera {
  private centre: Point | null = null;

  /** Where the view's centre stands `seconds` after the last asked, following `target` (none: it stays). */
  follow(target: Point | null, seconds: number): Point {
    if (!target) return this.centre ?? ORIGIN;
    const was = this.centre ?? target;
    const kept = Math.exp(-Math.max(0, seconds) / PLACEHOLDER_FRAMING.followSeconds);
    this.centre = { x: target.x + (was.x - target.x) * kept, y: target.y + (was.y - target.y) * kept };
    return this.centre;
  }
}
