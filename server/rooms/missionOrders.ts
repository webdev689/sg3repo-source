// The general attendance poll can be nearly a minute old at launch. The last pad tick needs the current
// front, the status of its supply source and the watch that will own the flight.
import { type Clock, realClock } from '../../shared/rooms/clock.ts';
import { type Planned, sameAssignment } from '../../shared/rooms/rally.ts';
import type { War } from '../../shared/war/war.ts';

const DEADLINE_MS = 3000;
type Snapshot = War & { readonly version?: number };
type Clearance = 'waiting' | 'ready' | 'failed';
type Pending = { state: Clearance; equipment: Roster | undefined };
/** Read current membership with the war, applying the result only if the request is still live. */
type Roster = () => Promise<() => void>;

/** A service call that never settles must go through the same recovery path as a rejection.
 *  A late reply cannot publish state after the caller has moved on. */
export async function accountReply<T>(
  ask: () => Promise<T>,
  after: Clock['after'] = (millis, fire) => realClock.after(millis, fire),
  deadline = 5000,
): Promise<T> {
  let stop: (() => void) | undefined;
  const timeout = new Promise<never>((_resolve, reject) => {
    stop = after(deadline, () => reject(new Error('Mission service timed out')));
  });
  try {
    return await Promise.race([ask(), timeout]);
  } finally {
    stop?.();
  }
}

// A quick return can queue another flight before the leader's last win reaches the room.
// Let that win advance the survey. No change to the mission, front or field order travels with it.
export function revised(prior: Planned, next: Planned, ownReturn: boolean) {
  const settled = ownReturn && next.won === prior.won + 1;
  return !sameAssignment(settled ? { ...prior, won: next.won } : prior, next);
}

export class MissionOrders {
  private readonly read: () => Promise<Snapshot>;
  private readonly after: Clock['after'];
  private readonly roster: Roster | undefined;
  private latest: Snapshot | null = null;
  private asked = 0;
  private accepted = 0;
  private pending: Pending | undefined;

  constructor(
    read: () => Promise<Snapshot>,
    after: Clock['after'] = (millis, fire) => realClock.after(millis, fire),
    roster?: Roster,
  ) {
    [this.read, this.after, this.roster] = [read, after, roster];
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
    const [war, publish, equip] = await accountReply(
      () => Promise.all([this.read(), request && this.roster?.(), request?.equipment?.()]),
      this.after,
      DEADLINE_MS,
    );
    if (request && request !== this.pending) return;
    const version = war?.version,
      previous = this.latest?.version;
    // A poll sent later can reach the database first. Prefer its commit order where both workers
    // supply versions. Older workers can still bring the map into the next campaign hour.
    if (serial > this.accepted || (version !== undefined && previous !== undefined && version > previous)) {
      if (
        !Number.isSafeInteger(war?.hour) ||
        !Array.isArray(war.fronts) ||
        !war.held ||
        (this.latest && this.latest.hour > war.hour) ||
        (version !== undefined && (!Number.isSafeInteger(version) || version < 0)) ||
        (previous !== undefined && (version === undefined ? this.latest?.hour === war.hour : version < previous))
      )
        throw new Error('Outdated or incomplete war report');
      this.accepted = Math.max(serial, this.accepted);
      this.latest = war;
    }
    publish?.();
    // Applying the membership result may have dismissed a player and cancelled this countdown.
    if (request && request === this.pending) equip?.();
  }

  /** The host keeps ticking. Only one check runs for a countdown, including one retry for a short outage. */
  check(equipment?: Roster): Clearance {
    if (!this.pending) {
      this.pending = { state: 'waiting', equipment };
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
