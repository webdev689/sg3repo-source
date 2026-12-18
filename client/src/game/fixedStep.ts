// The game's ticks, at the rules' fixed rate whatever the frames' rate: a frame plays the whole ticks its time adds up
// to, and the share of a tick left over carries to the next, so the room hears one input a tick at any frame rate.

import { TICK_HZ } from '../../../generated/messages/ts/rules.ts';

/** The most ticks one frame plays: the 24 ticks a room waits on a player's late inputs before standing them still,
 *  less the 6 it lets their inputs run ahead of its clock. A slow frame's inputs then reach the room in time to be
 *  taken, and a long one (a stall, a tab come back) lets the rest of its time go rather than run it all at once. */
export const TICKS_MOST = 18;

const TICK_SECONDS = 1 / TICK_HZ;

export class FixedStep {
  private carry = 0;

  /** How many ticks a frame `seconds` long plays. */
  advance(seconds: number): number {
    this.carry += Math.max(0, seconds);
    const ticks = Math.min(Math.max(0, Math.floor(this.carry / TICK_SECONDS)), TICKS_MOST);
    this.carry = ticks === TICKS_MOST ? 0 : this.carry - ticks * TICK_SECONDS;
    return ticks;
  }

  /** Plays one tick fewer from here: the room's clock runs behind the page's. */
  holdBack(): void {
    this.carry -= TICK_SECONDS;
  }

  /** The share of a tick the frames have run past the last tick played, from 0 to 1. */
  get share(): number {
    return Math.min(1, this.carry / TICK_SECONDS);
  }
}
