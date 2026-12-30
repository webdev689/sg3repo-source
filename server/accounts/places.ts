/**
 * Who is in which copy of the city, as each copy says when a player comes or goes and once a minute: so friends land
 * in the same one, a player whose link dropped goes back to theirs, and no one holds more than their share of them.
 */

import { COURT_PLACES, slotOf } from '../../shared/rooms/roomNames.ts';
import { counterSeat, type Db } from './database.ts';

/** How long a copy's word that a player is there lasts: twice how often it says so, and a while. */
export const PLACE_MS = 150_000;
/** How long after that word it is not written again, as others come and go: the while. */
const AGAIN_MS = 30_000;
/** The most places one network holds across every copy: a whole city's, more than any home has, while the copies there
 *  are would take as many networks to fill. */
export const NETWORK_PLACES = COURT_PLACES;

/** A player in a shared place, the network they play from, as limits key it, and the slot of their commander there. */
export interface Present {
  readonly account: string;
  readonly network: string;
  readonly slot: number;
}

/** Keeps who is in copy `copy` now, those of them who `landed` since it last said taken from any other. Answers whom
 *  the copy lets go: those who landed in another since, and those past their network's share. */
export async function stay(
  database: Db,
  copy: number,
  people: readonly Present[],
  landed: readonly string[],
  now: number,
): Promise<string[]> {
  // A roster from before slots can keep the player visible, but cannot authorize purchases.
  const here = JSON.stringify(people.map(({ account, network, slot }) => ({ account, network, slot: slotOf(slot) })));
  // Those here already are written by how long their word lasts alone, which no index holds: all else of a row that a
  // copy says each minute is as it was.
  await database.batch([
    // Never renew a lapsed visit in place. The Court may have missed the
    // departure, and its old notice and volunteer replies belong to that visit.
    // A deleted commander leaves a -1 tombstone. Only a new landing can
    // replace it, even when a delayed roster arrives after the lease expired.
    database.prepare('DELETE FROM places WHERE copy = ?1 AND until <= ?2 AND slot IS NOT -1').bind(copy, now),
    database
      .prepare(
        `UPDATE places SET until = ?3 WHERE copy = ?2 AND until < ?4
         AND account_id IN (SELECT json_extract(value, '$.account') FROM json_each(?1))`,
      )
      .bind(here, copy, now + PLACE_MS, now + PLACE_MS - AGAIN_MS),
    database
      .prepare(
        `INSERT INTO places (account_id, copy, network, until, slot)
         SELECT accounts.id, ?2, json_extract(value, '$.network'), ?3, json_extract(value, '$.slot')
         FROM json_each(?1) JOIN accounts ON accounts.id = json_extract(value, '$.account') WHERE true
         ON CONFLICT (account_id) DO UPDATE SET copy = ?2, network = excluded.network, until = ?3, slot = excluded.slot
         WHERE CASE WHEN slot = -1 THEN account_id IN (SELECT value FROM json_each(?5))
           WHEN copy = ?2 THEN network != excluded.network OR slot IS NOT excluded.slot
           ELSE until <= ?4 OR account_id IN (SELECT value FROM json_each(?5)) END`,
      )
      .bind(here, copy, now + PLACE_MS, now, JSON.stringify(landed)),
    database
      .prepare(
        `DELETE FROM places WHERE copy = ?2
         AND account_id NOT IN (SELECT json_extract(value, '$.account') FROM json_each(?1))`,
      )
      .bind(here, copy),
  ]);
  const { results } = await database
    .prepare(
      `WITH here (id, network) AS
         (SELECT json_extract(value, '$.account'), json_extract(value, '$.network') FROM json_each(?1)),
       held AS (SELECT account_id, copy, row_number() OVER (PARTITION BY network ORDER BY rowid) AS place FROM places
         WHERE until > ?3 AND network IN (SELECT network FROM here))
       SELECT held.account_id AS id FROM held JOIN here ON here.id = held.account_id
       WHERE held.copy != ?2 OR held.place > ?4`,
    )
    .bind(here, copy, now, NETWORK_PLACES)
    .all<{ id: string }>();
  return results.map((row) => row.id);
}

/** The copy a player landing now is sent to first, and whether it is their own place kept: beside `beside`, a friend
 *  or one of their Company; else where they were a moment ago, as their link dropped; else where most of their Company
 *  are, else their friends. Null where none of them is in the city. */
export async function copyFor(
  database: Db,
  account: string,
  beside: string | null,
  now: number,
): Promise<{ readonly copy: number; readonly back: boolean } | null> {
  const row = await database
    .prepare(
      `WITH company (id) AS (SELECT account_id FROM company_members
         WHERE company_id = (SELECT company_id FROM company_members WHERE account_id = ?1)),
       friend (id) AS (SELECT CASE WHEN asker_id = ?1 THEN asked_id ELSE asker_id END FROM friends
         WHERE accepted = 1 AND (asker_id = ?1 OR asked_id = ?1)),
       near AS (SELECT copy, CASE WHEN account_id = ?1 THEN 2 WHEN username_key = ?2 THEN 3
           WHEN account_id IN (SELECT id FROM company) THEN 1 ELSE 0 END AS rank, account_id
         FROM places JOIN accounts ON accounts.id = account_id WHERE until > ?3
         AND (account_id = ?1 OR account_id IN (SELECT id FROM company) OR account_id IN (SELECT id FROM friend)))
       SELECT copy, max(account_id = ?1) AS back FROM near GROUP BY copy ORDER BY max(rank) DESC, count(*) DESC, copy LIMIT 1`,
    )
    .bind(account, beside?.toLowerCase() ?? null, now)
    .first<{ copy: number; back: number }>();
  return row && { copy: row.copy, back: row.back === 1 };
}

/** Whether the city currently has this exact commander at its counters. */
export async function inCity(
  database: Db,
  account: string,
  slot: number,
  now: number,
  relay = false,
): Promise<boolean> {
  const place = database.prepare(`SELECT 1 WHERE ?2 = ${counterSeat(relay, '?3')}`);
  return (await place.bind(account, slot, now).first()) !== null;
}
