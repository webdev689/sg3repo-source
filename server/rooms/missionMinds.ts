// What an AI commander's mind goes down as, and what the mission made of it comes home as. The pages run the same rules
// as the room, so what goes down is read by everybody there: it knows people by their seats alone. Whom they know and
// by what number never leaves the room and the accounts.

import { goodOf, minds, type Mind } from '../../shared/minds/door.ts';
import { type Lived, mindLike } from '../../shared/minds/life.ts';
import { PLAIN } from '../../shared/minds/natures.ts';
import { commanderNumber, missing, type Party, playerNumber, whose } from '../../shared/minds/people.ts';
import type { Soldier } from '../../shared/rooms/rally.ts';
import { lifeFor } from './missionIssue.ts';

/** One commander's mind as the rules are given it, and what the room keeps to bring it home by. */
export interface Sent {
  readonly mind: string;
  readonly nature: string;
  readonly kept: Kept;
}
/** Who had which seat as they went down, the hour of the mind they took, and who had come for the place. */
export type Kept = Omit<Lived, 'mind'>;

/** The two people they miss most, of those who are not here: who is gone, and the good they go on expecting of them. */
function missed(mind: Mind, seats: Party['seats']): Party['gone'] {
  const misses = new Map<number, number>();
  for (const { cue, came } of mind.links()) {
    const person = whose(cue);
    if (person === null || cue !== missing(person) || seats.includes(person)) continue;
    misses.set(person, (misses.get(person) ?? 0) + goodOf(came));
  }
  const most = [...misses].filter(([, much]) => much > 0).sort((a, b) => b[1] - a[1] || a[0] - b[0]);
  return [most[0]?.[0] ?? null, most[1]?.[0] ?? null];
}

/** What each pad's commander takes down, by pad, nothing for a pad whose soldier has no mind. The first pads are the
 *  players' own, by `accounts`. A player's recruits are nobody anybody knows. */
export function sentDown(team: readonly { readonly soldier: Soldier }[], accounts: readonly string[]) {
  const seats = Array.from({ length: 4 }, (_none, pad) => {
    const relief = team[pad]?.soldier.relief;
    return pad < accounts.length ? playerNumber(accounts[pad]!) : relief ? commanderNumber(relief.id) : null;
  });
  return team.map(({ soldier }): Sent | undefined => {
    const life = lifeFor(soldier);
    if (!life) return undefined;
    try {
      const open = minds()?.open(life.mind, PLAIN, (mind) => {
        const party = { seats, gone: missed(mind, seats) };
        return { party, mind: mind.sent(party) };
      });
      if (open && mindLike(open.said.mind)) {
        const { mind, party } = open.said;
        return { mind, nature: life.nature, kept: { party, hour: life.hour } };
      }
      if (open !== undefined) console.error('The mind of ' + soldier.relief!.id + ' stays at home: nobody can read it');
    } catch (error) {
      // A mind never holds up a mission: they do as commanders did before they had any.
      console.error('The mind of ' + soldier.relief!.id + ' stays at home:', error);
    }
    return undefined;
  });
}

/** What a mission made of the mind that went down on `pad`, for the accounts. `stayed` has a bit for each pad that was
 *  its own commander's: one a person had for long has nothing of its commander's to tell. Nor is anybody judged by what
 *  was done in their place, so such a seat is nobody's as the mind comes home. */
export function broughtHome(kept: Kept | undefined, mind: unknown, pad: number, stayed = 0): Lived | undefined {
  const own = (seat: number) => !!(stayed & (1 << seat));
  if (!kept || !own(pad) || !mindLike(mind)) return undefined;
  const seats = kept.party.seats.map((person, seat) => (own(seat) ? person : null));
  return { ...kept, mind, party: { seats, gone: kept.party.gone } };
}
