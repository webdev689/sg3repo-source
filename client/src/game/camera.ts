// Where the view looks: on the player's own probe, following it by the placeholder framing (`PLACEHOLDER_FRAMING`),
// so a probe that moves is seen to move before the view catches it up.

import type { Place } from '../rules/rules.ts';
import { PLACEHOLDER_FRAMING } from './probe.ts';

const ORIGIN: Place = { x: 0, y: 0 };

export class Camera {
  private centre: Place | null = null;

  /** Where the view's centre stands `seconds` after the last asked, following `target` (none: it stays). */
  follow(target: Place | null, seconds: number): Place {
    if (!target) return this.centre ?? ORIGIN;
    const was = this.centre ?? target;
    const kept = Math.exp(-Math.max(0, seconds) / PLACEHOLDER_FRAMING.followSeconds);
    this.centre = { x: target.x + (was.x - target.x) * kept, y: target.y + (was.y - target.y) * kept };
    return this.centre;
  }
}
