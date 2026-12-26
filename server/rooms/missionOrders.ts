// The general attendance poll can be nearly a minute old at launch. The last pad tick needs the current
// front, the status of its supply source and the watch that will own the flight.
import { type Clock, realClock } from '../../shared/rooms/clock.ts';
import type { War } from '../../shared/war/war.ts';

const DEADLINE_MS = 3000;
type Clearance = 'waiting' | 'ready' | 'failed';
type Pending = { state: Clearance };

export class MissionOrders {
  private readonly read: () => Promise<War>;
  private readonly after: Clock['after'];
  private latest: War | null = null;
  private asked = 0;
  private accepted = 0;
  private pending: Pending | undefined;

  constructor(read: () => Promise<War>, after: Clock['after'] = (millis, fire) => realClock.after(millis, fire)) {
    [this.read, this.after] = [read, after];
  }

  get war() {
    return this.latest;
  }

  /** The regular poll and the last check share a single ordered snapshot. A late or timed-out answer
   *  cannot undo a newer answer, even when both have the same campaign hour. */
  refresh() {
    return this.update();
  }

  private async update(request?: Pending) {
    const serial = ++this.asked;
    let stop: (() => void) | undefined;
    const timeout = new Promise<never>((_resolve, reject) => {
      stop = this.after(DEADLINE_MS, () => reject(new Error('War report timed out')));
    });
    try {
      const war = await Promise.race([this.read(), timeout]);
      if (request && request !== this.pending) return;
      if (serial > this.accepted) [this.accepted, this.latest] = [serial, war];
    } finally {
      stop?.();
    }
  }

  /** The host keeps ticking. Only one check runs for a countdown, including one retry for a short outage. */
  check(): Clearance {
    if (!this.pending) {
      this.pending = { state: 'waiting' };
      void this.confirm(this.pending);
    }
    return this.pending.state;
  }

  private async confirm(request: Pending) {
    try {
      await this.update(request);
    } catch {
      if (this.pending !== request) return;
      try {
        await this.update(request);
      } catch {
        request.state = 'failed';
        return;
      }
    }
    request.state = 'ready';
  }

  /** A different landing or a new countdown needs its own check. */
  cancel() {
    this.pending = undefined;
  }
}
