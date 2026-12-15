// The room's snapshots made whole. Each holds only the bodies (fighters, or crafts) that changed since the snapshot its
// `base` names, one the page held when it said so, and the players gone since; the rest stand as they stood then. A
// snapshot built on one no longer held, or older than the last, is passed over: the next is built on what the page
// surely holds, so a snapshot lost on the way costs nothing.

import type { Body } from '../rules/walker.ts';
import type { Snapshot } from './wire.ts';

/** How many ticks of snapshots are held to build on: two seconds of the room's sixty a second, as long as the room
 *  keeps its ticks to build on, so every base the room may name is here. */
export const HELD_TICKS = 120;

/** The room as a whole snapshot showed it: every body, or craft, by player, after one tick. */
export interface Held {
  readonly tick: number;
  readonly bodies: ReadonlyMap<number, Body>;
}

/** What a snapshot adds to the one it is built on. */
type Change = Pick<Snapshot, 'tick' | 'base' | 'gone'> & Held;

export class SnapshotKeeper {
  /** The whole snapshots held, oldest first. */
  private readonly kept: Held[] = [];

  /** The whole snapshots held, oldest first. */
  get held(): readonly Held[] {
    return this.kept;
  }

  /** The newest whole snapshot, or null before the first. */
  get newest(): Held | null {
    return this.kept.at(-1) ?? null;
  }

  /** The whole snapshot the tick `base` names: null for 0, built on nothing; undefined for one not held. */
  builtOn(base: number): Held | null | undefined {
    return base === 0 ? null : this.kept.find((held) => held.tick === base);
  }

  /** `snapshot` laid over its base and held, or null when it is passed over. */
  take(snapshot: Change): Held | null {
    if (snapshot.tick <= (this.newest?.tick ?? -1)) return null;
    const base = this.builtOn(snapshot.base);
    if (base === undefined) return null;
    const bodies = new Map(base?.bodies);
    for (const gone of snapshot.gone) bodies.delete(gone);
    for (const [player, body] of snapshot.bodies) bodies.set(player, body);
    const whole = { tick: snapshot.tick, bodies };
    this.kept.push(whole);
    while ((this.kept[0]?.tick ?? whole.tick) + HELD_TICKS < whole.tick) this.kept.shift();
    return whole;
  }
}
