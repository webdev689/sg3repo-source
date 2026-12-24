// A Company's briefing as the game's thread has it: what its page is told of the others at the pads.
import type { Rally } from '../../../shared/rooms/rally.ts';
import { siteAt } from '../mission/operations/landings.ts';
import type { BriefCompany } from '../platform/briefing.ts';

/** How it stands at the pads, for a page whose player is `ready`, or was for a mission since `changed`; null until the
 *  room has said. */
export function companyOf(rally: Rally | null, ready: boolean, changed: boolean): BriefCompany | null {
  if (!rally) return null;
  const { commanders, led, player, planned, count, refused, start, seat } = rally;
  return {
    mates: commanders.map(({ name, ready: set, down, squad }) => ({ name, ready: set, down, squad })),
    you: commanders.findIndex((each) => each.player === player),
    plan: planned && { ...siteAt(planned.at), kind: planned.kind, level: planned.level },
    ...{ led, ready, changed, count, refused, flown: start && (seat === null ? 'theirs' : 'yours') },
  };
}
