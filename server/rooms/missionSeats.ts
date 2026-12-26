/** The humans at launch and what the room itself can attest to when the mission comes home. */

import type { Foundry } from '../../shared/armory.ts';
import type { CompanyDoor } from '../../shared/rooms/companyDoor.ts';
import { ANSWER } from '../../shared/rooms/roomDoor.ts';
import type { Voter } from '../accounts/ballots.ts';
import type { Result, Went } from './missionPay.ts';
import { seedOf } from './missionWords.ts';

interface Player {
  readonly account: string;
  readonly slot: number;
  readonly pledge: Foundry | null;
}

export interface Seat extends Player {
  readonly went: Omit<Went, 'until'>;
  /** How much of the mission they played and the tick of their latest fresh turn. */
  played: number;
  last: number | null;
}

interface Flight {
  readonly door: CompanyDoor;
  readonly clock: number;
  readonly seats: readonly Seat[];
  readonly left: ReadonlySet<number>;
}

/** A returning account may have changed commanders. Keep the original identities for pay and votes. */
export function seatsOf(all: readonly (Player & { file: Record<string, unknown> })[], began: number): Seat[] {
  return all.map(({ account, slot, pledge, file }) => {
    const { alias } = file;
    const went = { alias: typeof alias === 'string' ? alias : null, seed: seedOf(file), began };
    return { account, slot, pledge, went, played: 0, last: null };
  });
}

/** Intervals between accepted turns, only as long as the rules let the player keep control before a bot
 *  takes over (company::host::STANDS, two seconds). Neither a heartbeat nor repeated packets add any time. */
export function turns({ door, clock, seats }: Flight, seat: number, heard: Uint8Array, rate: number) {
  const before = door.received(seat),
    answer = door.hear(seat, heard);
  if (answer === ANSWER.taken && door.received(seat) !== before) {
    const each = seats[seat]!;
    each.played = each.last === null ? Math.max(1, each.played) : each.played + Math.min(2 * rate, clock - each.last);
    each.last = clock;
  }
  return answer;
}

export function leave({ door, seats }: Flight, seat: number): void {
  seats[seat]!.last = null;
  door.leave(seat);
}

/** The first pads are the commanders themselves. Their mates earn no votes. A player carried to extraction
 *  counts as much as one who could walk. Half the flight and present at the end tolerates a brief lag spike. */
export function votersOf({ seats, clock, door, left }: Flight, result: Result, present: readonly number[]): Voter[] {
  const voters: Voter[] = [];
  if (!result.primary || !result.won) return voters;
  for (const [seat, { account, slot, pledge, played, last, went }] of seats.entries()) {
    const status = result.team[seat]?.status;
    if (!pledge || (status !== 'standing' && status !== 'carried')) continue;
    // Require both time in control and turns. Bursts cannot buy time, nor an occasional turn buy a whole gap.
    if (last === null || Math.min(played, door.received(seat)) * 2 < clock) continue;
    if (!left.has(seat) && present.includes(seat)) voters.push({ account, slot, faction: pledge, ...went });
  }
  return voters;
}
