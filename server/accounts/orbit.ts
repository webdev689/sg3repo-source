/**
 * Whose vessels are round a planet together: up to `ORBIT_PLACES` players, each aboard their own vessel or their
 * Company's, which has a place there as long as one of them says they are aboard. All others see of it is read from its
 * players' files except whether a menu currently covers the level badge.
 */

import { ORBIT_PLACES, savedGame, slotOf } from '../../shared/rooms/roomNames.ts';
import { games } from './unionTags.ts';
import { companyOf } from './companies.ts';
import type { Db } from './database.ts';
import { bodyOf, json, refused } from './http.ts';
import type { Asked } from './routes.ts';
import type { Session } from './sessions.ts';
import { commanderOf } from './vessels.ts';

/** How long a player's word that they are aboard lasts: three of their game's, which says so each half minute. */
export const ORBIT_MS = 100_000;
/** How near its end it is written again: every other one of the game's, as each is a row. */
const AGAIN_MS = 60_000;

/** A vessel others see: its place, how it looks, and who is aboard, each by their username (null for a guest), their
 *  callsign and their level. */
interface Neighbour {
  readonly place: number;
  readonly name: string;
  readonly livery: number;
  readonly pledge: string | null;
  readonly modules: number;
  readonly crew: {
    readonly account: string | null;
    readonly name: string;
    readonly level: number;
    readonly busy?: boolean;
    readonly tag?: string;
  }[];
}

/** What a player's row says of them: the account whose vessel they are aboard, where it is, and what others see. */
interface Aboard {
  readonly slot: number;
  readonly ship: string;
  readonly planet: string;
  readonly callsign: string;
  readonly vessel: string;
  readonly livery: number;
  readonly pledge: string | null;
  readonly modules: number;
  readonly level: number;
  readonly busy: number;
}

/** The row of one round a planet, by the id of their account and its username. */
interface Row extends Aboard {
  readonly id: string;
  readonly account: string | null;
  readonly place: number;
  readonly tag: string | null;
  readonly until: number;
}

/** Everyone round the planet in the copy `account` is in, by their places, each vessel's own commander first. */
async function around(database: Db, account: string, now: number): Promise<Row[]> {
  const { results } = await database
    .prepare(
      `SELECT account_id AS id, username AS account, ship, planet, place, until, callsign, vessel, livery, pledge,
         modules, level, busy, slot, (SELECT tag FROM union_handles WHERE account_id=orbits.account_id
         AND game=CASE WHEN orbits.slot>=0 THEN json_extract(?3,'$['||orbits.slot||']') END) AS tag FROM orbits JOIN accounts ON accounts.id = account_id WHERE until > ?2
       AND (planet, copy) = (SELECT planet, copy FROM orbits WHERE account_id = ?1)`,
    )
    .bind(account, now, games)
    .all<Row>();
  // Sorted here, as the database would count each row it sorted as one more read.
  const visiting = ({ id, ship }: Row) => (id === ship ? 0 : 1);
  return results.sort((a, b) => a.place - b.place || visiting(a) - visiting(b) || (a.id < b.id ? -1 : 1));
}

/** Gives the vessel `account` is aboard its place, and keeps that they are. One statement, so two who come at once are
 *  not given one place: that their vessel has already, unless another has it too, else the lowest free in the copy the
 *  player is in, or the first with room for them. A Company is never parted, so its members may take a copy past its
 *  fifty players, though not past fifty vessels. Every write expires ORBIT_MS after the request began,
 *  so an earlier request that finishes late must not replace one with a later expiry.
 *  shortcut: friends are not brought to one copy, until more than one copy fills. */
async function board(database: Db, account: string, aboard: Aboard, now: number): Promise<void> {
  const { ship, planet, callsign, vessel, livery, pledge, modules, level, busy, slot } = aboard;
  // Recheck the slot in the insert so an earlier read cannot restore a commander deleted meanwhile.
  await database
    .prepare(
      `INSERT INTO orbits (account_id, ship, planet, copy, place, callsign, vessel, livery, pledge, until, modules,
         level, busy, slot)
       WITH RECURSIVE near AS (SELECT account_id = ?1 AS own, ship, copy, place FROM orbits
           WHERE planet = ?3 AND until > ?8),
         held AS (SELECT copy, place FROM near WHERE ship = ?2 AND NOT EXISTS (SELECT 1 FROM near AS other
           WHERE other.copy = near.copy AND other.place = near.place AND other.ship != ?2) LIMIT 1),
         room (copy) AS (SELECT coalesce((SELECT copy FROM held),
           (SELECT copy FROM near GROUP BY copy HAVING sum(NOT own) < ${ORBIT_PLACES}
             ORDER BY max(own) DESC, copy LIMIT 1),
           (SELECT max(copy) + 1 FROM near), 0)),
         spots (place) AS (SELECT 0 UNION ALL SELECT place + 1 FROM spots WHERE place < ${ORBIT_PLACES - 1})
       SELECT ?1, ?2, ?3, copy, coalesce((SELECT place FROM held), (SELECT min(place) FROM (SELECT place FROM spots
         EXCEPT SELECT near.place FROM near WHERE near.copy = room.copy AND NOT own))),
         ?4, ?5, ?6, ?7, ?9, ?11, ?12, ?13, ?14 FROM room
       WHERE EXISTS (SELECT 1 FROM saves WHERE account_id = ?1 AND game = ?15
           AND json_extract(body, '$.cleared') = 1)
       AND NOT EXISTS (SELECT 1 FROM union_handles h JOIN union_positions p USING(actor)
          WHERE p.until > ?8 AND ((h.account_id = ?1 AND h.game = ?15) OR (?1 != ?2 AND h.account_id = ?2)))
       ON CONFLICT (account_id) DO UPDATE SET ship = excluded.ship, planet = excluded.planet, copy = excluded.copy,
         place = excluded.place, callsign = excluded.callsign, vessel = excluded.vessel, livery = excluded.livery,
         pledge = excluded.pledge, until = excluded.until, modules = excluded.modules, level = excluded.level,
         busy = excluded.busy, slot = excluded.slot
       WHERE until <= ?9 AND (until < ?10 OR (ship, planet, callsign, vessel, livery, pledge, modules, level, busy, slot)
         IS NOT (excluded.ship, excluded.planet, excluded.callsign, excluded.vessel, excluded.livery, excluded.pledge,
          excluded.modules, excluded.level, excluded.busy, excluded.slot))`,
    )
    .bind(
      ...[account, ship, planet, callsign, vessel, livery, pledge],
      ...[now, now + ORBIT_MS, now + AGAIN_MS, modules, level, busy, slot, savedGame(slot)],
    )
    .run();
}

/** Whether all `mine` says is as it was, and no other vessel among those `there` has its place. */
const stands = (mine: Row, aboard: Aboard, there: readonly Row[]): boolean =>
  (Object.keys(aboard) as (keyof Aboard)[]).every((each) => mine[each] === aboard[each]) &&
  !there.some(({ ship, place }) => place === mine.place && ship !== mine.ship);

/** Keeps that `account` is on the deck with the commander in `slot`, and answers the place their vessel has and the
 *  other vessels round the planet with it. A commander whose file has no vessel yet is round none. */
export async function orbit(
  database: Db,
  account: string,
  slot: number,
  now: number,
  busy = false,
): Promise<{ readonly place: number; readonly ships: Neighbour[] }> {
  const [own, company] = await Promise.all([commanderOf(database, account, slot), companyOf(database, account)]);
  if (!own) {
    // An empty or uncleared slot leaves the previous vessel, unless a newer request already boarded.
    await database
      .prepare('DELETE FROM orbits WHERE account_id = ?1 AND until <= ?2')
      .bind(account, now + ORBIT_MS)
      .run();
    return { place: 0, ships: [] };
  }
  const leader = company?.leader ?? account;
  // While a leader has no vessel yet, each member is aboard their own.
  const theirs = leader === account ? null : await commanderOf(database, leader, undefined, now);
  const [ship, { planet, vessel }] = theirs ? [leader, theirs] : [account, own];
  const aboard: Aboard = {
    ...{ slot, ship, planet, callsign: own.callsign, level: own.level, busy: Number(busy) },
    ...{ vessel: vessel.name, livery: vessel.livery, pledge: vessel.pledge, modules: vessel.modules },
  };
  // Whoever has their place already only says they are there still, which reads none of the rest of the planet's. Those
  // of a Company always ask for theirs, as that brings together one parted over two copies.
  let there = company ? [] : await around(database, account, now);
  const mine = there.find(({ id }) => id === account);
  if (!mine || !stands(mine, aboard, there)) {
    await board(database, account, aboard, now);
    there = await around(database, account, now);
  } else if (mine.until < now + AGAIN_MS) {
    const again = database.prepare('UPDATE orbits SET until = ?2 WHERE account_id = ?1 AND until < ?2 AND slot = ?3');
    await again.bind(account, now + ORBIT_MS, slot).run();
  }
  const ships = new Map<string, Neighbour>();
  for (const row of there) {
    const known = ships.get(row.ship);
    const crew = known?.crew ?? [];
    crew.push({
      account: row.account,
      name: row.callsign,
      level: row.level,
      ...(row.tag && { tag: row.tag }),
      ...(row.busy === 1 && { busy: true }),
    });
    const { place, vessel: name, livery, pledge, modules } = row;
    if (!known) ships.set(row.ship, { place, name, livery, pledge, modules, crew });
  }
  const place = ships.get(ship)?.place ?? 0;
  ships.delete(ship);
  return { place, ships: [...ships.values()] };
}

/** The player's game says which commander is on deck, and is told whose vessels are round the planet with theirs. */
export async function askOrbit({ request, deps, now }: Asked, { account }: Session): Promise<Response> {
  const body = await bodyOf(request);
  const slot = slotOf(body?.['slot']);
  if (slot === null) return refused(400, 'Name the commander on deck.');
  return json(await orbit(deps.database, account, slot, now, body?.['busy'] === true));
}
