// How the link to the room is doing, as the game measures it for the `?perf` readout: its lag, the time from an input
// sent to the first answer that shows the room took it (a round trip, and the wait for the room's tick), smoothed as
// TCP smooths its round trip, with how much it strays.

/** How much of each new lag, and of its stray, is taken into the smoothed one (RFC 6298's alpha and beta). */
const LAG_TAKEN = 1 / 8;
const STRAY_TAKEN = 1 / 4;
/** The most inputs kept waiting to be timed: four seconds of ticks. */
const KEPT = 240;

/** The link's measure: the smoothed lag and its stray, milliseconds. */
export interface Measured {
  readonly lagMs: number;
  readonly strayMs: number;
}

export class LinkMeasure {
  private readonly sentAt = new Map<number, number>();
  private lag: number | null = null;
  private stray = 0;

  /** Input `sequence` sent at `now`, milliseconds. */
  sent(sequence: number, now: number): void {
    this.sentAt.set(sequence, now);
    if (this.sentAt.size > KEPT) this.sentAt.delete(this.sentAt.keys().next().value ?? 0);
  }

  /** An answer heard at `now`, showing the room took input `acknowledged`: the input's lag, ms, or null for one timed
   *  already or never sent. */
  answer(acknowledged: number, now: number): number | null {
    const sent = this.sentAt.get(acknowledged);
    if (sent === undefined) return null;
    for (const sequence of this.sentAt.keys()) if (sequence <= acknowledged) this.sentAt.delete(sequence);
    const lag = now - sent;
    if (this.lag === null) [this.lag, this.stray] = [lag, lag / 2];
    else {
      this.stray += STRAY_TAKEN * (Math.abs(this.lag - lag) - this.stray);
      this.lag += LAG_TAKEN * (lag - this.lag);
    }
    return lag;
  }

  /** Starts again, as a new join does. */
  clear(): void {
    this.sentAt.clear();
    [this.lag, this.stray] = [null, 0];
  }

  get measured(): Measured {
    return { lagMs: this.lag ?? 0, strayMs: this.stray };
  }
}
