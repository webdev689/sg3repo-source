// Keeps a page to its room's clock. A page's clock may run a little fast against the room's, and the room takes a
// page's inputs no faster than its own: once the page is more than the room's slack ahead, its inputs wait there, and
// inputs that wait past the slack too long are let go as taken, which parts the two runs. Each tick an input waits in
// the room lengthens the time from sending it to the answer that shows it taken, and at a join nothing waits; so when
// even the quickest answer of a second comes later than the quickest since the join by more than half the slack, the
// page holds back a tick, and one fewer waits.

import { TICK_HZ } from '../../../generated/messages/ts/rules.ts';

/** How many ticks of inputs the room lets a page run ahead of its clock (`SLACK_TICKS` in the room's players). */
const SLACK_TICKS = 6;
/** How much later than the quickest the quickest of a second's answers may come before the page holds back, ms: half
 *  the slack, so what waits in the room stays well short of what it lets go. */
const LATE_MOST_MS = ((SLACK_TICKS / 2) * 1000) / TICK_HZ;
/** How many answers each judgement takes in: a second's, as the room answers every other tick. */
const JUDGED = TICK_HZ / 2;

/** Whether the page holds back a tick, by the answers' lags since its join. */
export class Pace {
  private quickest = Infinity;
  private quickestNow = Infinity;
  private heard = 0;
  private hold = false;

  /** An answer heard `lagMs` after the input it shows taken was sent. */
  answered(lagMs: number): void {
    this.quickest = Math.min(this.quickest, lagMs);
    this.quickestNow = Math.min(this.quickestNow, lagMs);
    if (++this.heard < JUDGED) return;
    this.hold ||= this.quickestNow - this.quickest > LATE_MOST_MS;
    [this.quickestNow, this.heard] = [Infinity, 0];
  }

  /** Whether the page holds back a tick now: true once for each second whose answers all came late. */
  holdBack(): boolean {
    const hold = this.hold;
    this.hold = false;
    return hold;
  }

  /** Starts again, as a new join does. */
  clear(): void {
    [this.quickest, this.quickestNow, this.heard, this.hold] = [Infinity, Infinity, 0, false];
  }
}
