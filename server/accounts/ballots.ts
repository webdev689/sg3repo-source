/** Private endorsements. Only a mission the rooms ran can make them votes, at most one per account per round. */

import type { Foundry } from '../../shared/armory.ts';
import { savedGame, slotOf } from '../../shared/rooms/roomNames.ts';
import { addVote } from '../../shared/war/council.ts';
import type { Result, War } from '../../shared/war/war.ts';
import type { Db } from './database.ts';

/** A human seat that got out. These details travel only over the rooms' private binding. */
export interface Voter {
  readonly account: string;
  readonly slot: number;
  readonly faction: Foundry;
  readonly alias: string | null;
  readonly seed: number | null;
  readonly began: number;
}

/** Older rooms report no seats. Like any other mission they still move the front. */
export interface Fought extends Result {
  readonly voters?: readonly Voter[];
}

interface Backing extends Voter {
  readonly game: string;
  readonly opened: number;
  readonly region: string;
}

/** A changed choice, even one changed back, needs a mission of its own. Check against the commander that
 *  actually flew as well. A deleted slot with a new occupant may have the same callsign. */
const ELIGIBLE = `FROM json_each(?1) AS seats
  JOIN council_ballots AS b ON b.account_id = json_extract(seats.value, '$.account')
  JOIN saves AS s ON s.account_id = b.account_id AND s.game = json_extract(seats.value, '$.game')
  WHERE b.seal IS NULL AND b.chosen_at < json_extract(seats.value, '$.began')
    AND b.faction = json_extract(seats.value, '$.faction') AND b.faction = json_extract(s.body, '$.pledge')
    AND json_extract(s.body, '$.alias') IS json_extract(seats.value, '$.alias')
    AND json_extract(s.body, '$.intro.seed') IS json_extract(seats.value, '$.seed')`;

/** Look only at the seats of this flight. A Company can back different choices, even of different factions. */
export async function back(database: Db, war: War, result: Fought, now: number) {
  const votes: Backing[] = [];
  const seats = new Map<string, Voter>();
  // A reported pledge can back only one seat. Reject an inconsistent roster without losing the ground result.
  const remaining = [...result.pledges];
  if (result.out)
    for (const voter of result.voters ?? []) {
      if (seats.has(voter.account)) continue;
      const index = remaining.indexOf(voter.faction);
      if (index === -1 || slotOf(voter.slot) === null || !Number.isSafeInteger(voter.began) || voter.began > now)
        return { war, votes };
      remaining.splice(index, 1);
      seats.set(voter.account, voter);
    }
  if (!seats.size) return { war, votes };
  const players = [...seats.values()].map((seat) => ({ ...seat, game: savedGame(seat.slot) }));
  const { results } = await database
    .prepare(`SELECT b.account_id AS account, b.opened, b.region ${ELIGIBLE}`)
    .bind(JSON.stringify(players))
    .all<{ account: string; opened: number; region: string }>();
  for (const { account, opened, region } of results) {
    const seat = seats.get(account)!;
    const next = addVote(war, seat.faction, opened, region);
    if (next === war) continue;
    votes.push({ ...seat, game: savedGame(seat.slot), opened, region });
    war = next;
  }
  return { war, votes };
}

/** All the seats must still qualify, and the war must be the one they voted in. The first statement seals all
 *  their choices or none. A fresh seal lets the second know this very attempt succeeded, even when two rooms'
 *  reports or two deliveries of one report cross. D1 commits both together. */
export function seal(database: Db, version: number, body: string, votes: readonly Backing[]) {
  const stamp = crypto.randomUUID();
  return [
    database
      .prepare(
        `UPDATE council_ballots SET seal = ?4 WHERE account_id IN (
           WITH eligible AS (SELECT b.account_id ${ELIGIBLE}
             AND b.opened = json_extract(seats.value, '$.opened') AND b.region = json_extract(seats.value, '$.region'))
           SELECT account_id FROM eligible WHERE (SELECT count(*) FROM eligible) = ?2
             AND (SELECT version FROM war) = ?3
         )`,
      )
      .bind(JSON.stringify(votes), votes.length, version, stamp),
    database
      .prepare(
        `UPDATE war SET version = version + 1, body = ?1 WHERE version = ?2
           AND (SELECT seal FROM council_ballots WHERE account_id = ?3) = ?4`,
      )
      .bind(body, version, votes[0]!.account, stamp),
  ];
}
