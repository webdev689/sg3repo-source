// The game's ticks, at the rules' fixed rate whatever the frames' rate: a frame plays the whole ticks its time adds up
// to, and the share of a tick left over carries to the next, so the room hears one input a tick at any frame rate.

import { TICK_HZ } from '../../../generated/messages/ts/rules.ts';

const TICK_SECONDS = 1 / TICK_HZ;

export class FixedStep {
  private carry = 0;

  /** How many ticks a frame `seconds` long plays. */
  advance(seconds: number): number {
    this.carry += Math.max(0, seconds);
    const ticks = Math.max(0, Math.floor(this.carry / TICK_SECONDS));
    this.carry -= ticks * TICK_SECONDS;
    return ticks;
  }

  /** Plays the ticks of a frame `seconds` long, one after another until a `tick` says the rest are let go. */
  play(seconds: number, tick: () => boolean): void {
    for (let ticks = this.advance(seconds); ticks > 0 && !tick(); ticks--);
  }

  /** Plays one tick fewer from here: the room's clock runs behind the page's. */
  holdBack(): void {
    this.carry -= TICK_SECONDS;
  }
}
