// A briefing as the room at the pads has it, for the player's page: who is there, and what they wait for.
import { type Rally, siteAt } from '../../../shared/rooms/rally.ts';
import type { BriefCompany } from '../platform/briefing.ts';

/** How it stands at the pads, for a page whose player is `ready`, or was for a mission since `changed`; null until the
 *  room has said. */
export function companyOf(rally: Rally | null, ready: boolean, changed: boolean): BriefCompany | null {
  if (!rally) return null;
  const { commanders, led, player, planned, count, wait, refused, start, seat } = rally;
  return {
    mates: commanders.map(({ name, leads, at, ready: set, down, mark, squad }) => ({
      ...{ name, leads, at, ready: set, down, mark, squad },
    })),
    you: commanders.findIndex((each) => each.player === player),
    plan: planned && { ...siteAt(planned.at), kind: planned.kind, level: planned.level },
    ...{ led, ready, changed, count, wait, refused, flown: start && (seat === null ? 'theirs' : 'yours') },
  };
}
