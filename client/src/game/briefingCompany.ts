// A Company's briefing as the game's thread has it: what its page is told of the others at the pads, and what the
// others are told of whoever stands on the player's.
import { FACTION_NAMES, type Foundry } from '../../../shared/armory.ts';
import { fieldRecord } from '../../../shared/crew/starfarer.ts';
import type { Piece, Rally, Soldier } from '../../../shared/rooms/rally.ts';
import { siteAt } from '../mission/operations/landings.ts';
import type { BriefCompany, Goer } from '../platform/briefing.ts';
import { fieldIdentity } from '../platform/fieldIdentity.ts';
import { issuedPieces, ordnance, rankOf } from '../platform/ordnance.ts';
import type { MissionFile } from '../rules/mission.ts';

const factionOf = (name: string | null | undefined) =>
  (name && Object.hasOwn(FACTION_NAMES, name) ? name : 'Crimson') as Foundry;

/** Who the player goes down with, as the rest of the Company is told: their crew on the pads, or, with none, the
 *  soldier of their file. */
export function soldiersOf(goers: readonly Goer[], profile: MissionFile): Soldier[] {
  if (goers.length)
    return goers.map(({ record, gun }) => {
      const { name, call, faction, seed, points } = record;
      return { name, call, faction: factionOf(faction), seed, points, gun, field: fieldRecord(record) };
    });
  const { name, call, soldier } = fieldIdentity(profile),
    own = { faction: factionOf(soldier?.faction ?? profile.pledge), seed: soldier?.seed ?? 0 },
    field = soldier && fieldRecord(soldier);
  return [{ name, call, ...own, points: soldier?.points ?? 0, gun: profile.armory ?? null, field }];
}

/** The four pieces the player brings, each at the rank their vessel has it. */
export const broughtOf = ({ intro }: MissionFile): Piece[] =>
  (intro?.brought ?? issuedPieces).map((id) => ({
    id,
    rank: rankOf(
      ordnance.find((piece) => piece.id === id)!,
      intro?.ordnance,
    ),
  }));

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
