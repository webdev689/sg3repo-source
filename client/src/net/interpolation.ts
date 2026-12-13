// Other players, drawn between the room's snapshots a little behind the newest: about two snapshots behind, so the
// snapshot after the moment drawn has nearly always come, even with one late or lost, and a body glides between two
// it was truly seen at rather than guessing ahead. The moment drawn runs on a clock at the frames' pace, eased onto
// the snapshots', so a frame that takes no new snapshot, or two, still moves everyone on smoothly.

import { type Place, placeOf } from '../rules/rules.ts';
import type { Held } from './snapshots.ts';

/** Past this many ticks between the draw clock and where it should be (a pause, a join), the clock jumps there. */
const RESET_TICKS = 30;
/** The share of that gap the clock closes each tick, so it keeps the frames' pace and drifts onto the snapshots'. */
const EASE = 0.05;

/** The room tick others are drawn at, `delay` ticks behind the newest snapshot. */
export class DrawClock {
  private readonly delay: number;
  private clock: number | null = null;

  constructor(delay: number) {
    this.delay = delay;
  }

  /** The tick to draw at, `ticks` (a share of them, as a frame lasts) after the last asked, with the newest snapshot
   *  at `newest`. Never past it: a body waiting on a late snapshot stands, and does not run on ahead of the room. Never
   *  before the last asked either, so a long frame after a wait does not draw anyone back where they were. */
  tickAt(newest: number, ticks: number): number {
    const wanted = newest - this.delay;
    const clock = (this.clock ?? wanted) + ticks;
    const gap = wanted - clock;
    const eased = Math.abs(gap) > RESET_TICKS ? wanted : clock + gap * Math.min(1, EASE * ticks);
    this.clock = Math.max(this.clock ?? -Infinity, Math.min(eased, newest));
    return this.clock;
  }
}

/** Where every player but `except` stands at room tick `tick`, between the snapshots held either side of it; at the
 *  nearest held where none is on one side. A player only in the later is drawn there; one gone from it is not. */
export function placesAt(held: readonly Held[], tick: number, except: number): Place[] {
  const after = held.findIndex((each) => each.tick >= tick);
  const later = held[after === -1 ? held.length - 1 : after];
  const earlier = after > 0 ? held[after - 1] : undefined;
  if (!later) return [];
  const share = earlier ? Math.min(1, (tick - earlier.tick) / (later.tick - earlier.tick)) : 1;
  const others = [...later.bodies].filter(([player]) => player !== except);
  return others.map(([player, probe]) => {
    const [from, to] = [earlier?.bodies.get(player), placeOf(probe)];
    if (!from) return to;
    const was = placeOf(from);
    return { x: was.x + (to.x - was.x) * share, y: was.y + (to.y - was.y) * share };
  });
}
