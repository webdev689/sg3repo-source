// The Company as the player's page shows it while a mission is planned: who is there, and what is chosen.
import { type Rally, siteAt } from '../../../shared/rooms/rally.ts';
import type { BriefCompany } from '../platform/briefing.ts';

/** How it stands with the Company; null until the room has said. */
export function companyOf(rally: Rally | null): BriefCompany | null {
  if (!rally) return null;
  const { commanders, player, planned, locked, refused, start, seat } = rally;
  return {
    mates: commanders.map(({ name, tag, leads, at, ready: set, down, mark, squad, relief }) => ({
      ...{ name, leads, at, ready: set, down, mark, squad },
      ...(relief && { relief }),
      ...(tag && { tag }),
    })),
    you: commanders.findIndex((each) => each.player === player),
    plan: planned && { ...siteAt(planned.at), kind: planned.kind, level: planned.level },
    ...{ locked, refused, flown: start && (seat === null ? 'theirs' : 'yours') },
  };
}
