/**
 * A commander's vessel as their file has it, and the one a Company is aboard together: its leader's. The vessel's room
 * asks here who of those in it may stay, and whose colours it flies.
 */

import { careerOf } from '../../shared/crew/commanderCareer.ts';
import { hangarOf } from '../../shared/crew/hangar.ts';
import { SLOTS, savedGame } from '../../shared/rooms/roomNames.ts';
import type { Db } from './database.ts';
import { blocked, callsignOf, reserved } from './names.ts';
import type { Present } from './places.ts';

/** A commander's vessel as their file has it: its name, empty where others should not read it, its livery's code, the
 *  Foundry whose mark it wears, the levels of its modules, two bits each, the vehicles in its hangar, as `hangarOf`
 *  numbers them, and the coat on the steel inside it. */
export interface Vessel {
  readonly name: string;
  readonly livery: number;
  readonly pledge: string | null;
  readonly modules: number;
  readonly hangar: number;
  readonly interior: number;
}

/** The vessel a Company is aboard, at its leader's planet. */
export interface Flown extends Vessel {
  readonly planet: string;
}

/** The livery of a vessel from before they were painted: no paint's code, so every page shows its bare steel. */
export const UNPAINTED = -1;

/** What others see of a commander who has a vessel: their callsign, their level, the planet they are at and it. */
export interface Commander {
  readonly callsign: string;
  readonly level: number;
  readonly planet: string;
  readonly vessel: Vessel;
}

/** The commander `account` has in `slot`, or the one of theirs last played where it is not said; null for one with no
 *  vessel yet, whose story has not come that far. */
export async function commanderOf(database: Db, account: string, slot?: number): Promise<Commander | null> {
  const slots = slot === undefined ? Array.from({ length: SLOTS }, (_none, each) => each) : [slot];
  const row = await database
    .prepare(
      `SELECT json_extract(body, '$.alias') AS alias, json_extract(body, '$.planet') AS planet,
         json_extract(body, '$.intro.vessel') AS name, json_extract(body, '$.intro.livery') AS livery,
         json_extract(body, '$.pledge') AS pledge, json_extract(body, '$.intro.modules') AS modules,
         json_extract(body, '$.intro.interior') AS interior,
         coalesce(json_extract(body, '$.haul.bank.credits'), 0) + coalesce(
           (SELECT json_extract(earnings.body, '$.credits') FROM earnings
             WHERE (earnings.account_id, earnings.game) = (saves.account_id, saves.game))
           - coalesce(json_extract(body, '$.haul.paid[0]'), 0), 0) AS earned,
         json_extract(body, '$.intro.ordnance') AS ranks
       FROM saves WHERE account_id = ?1 AND game IN (SELECT value FROM json_each(?2))
       AND json_extract(body, '$.cleared') = 1 ORDER BY saved_at DESC LIMIT 1`,
    )
    .bind(account, JSON.stringify(slots.map(savedGame)))
    .first<
      Record<'alias' | 'planet' | 'name' | 'pledge' | 'ranks', string | null> &
        Record<'livery' | 'modules' | 'interior' | 'earned', number | null>
    >();
  if (!row) return null;
  // A file from before the vessels were named has none: its page flies the Iron Vow, as a name of null has it here.
  const name = row.name ?? 'Iron Vow';
  return {
    callsign: callsignOf(row.alias),
    level: careerOf(row.earned ?? 0).level,
    planet: row.planet ?? 'Raum',
    vessel: {
      name: blocked(name) || reserved(name) ? '' : name,
      livery: row.livery ?? UNPAINTED,
      pledge: row.pledge,
      modules: row.modules ?? 0,
      hangar: hangarOf(JSON.parse(row.ranks ?? 'null')),
      interior: row.interior ?? 0,
    },
  };
}

/** Whom of `people`, those in the vessel of `company` or on its mission, to let go, as they are not in it; who leads
 *  it, which on the mission of a player in no Company, named after their account, is that player; and the vessel: that
 *  of the commander its leader has there, else the one they played last, or null where they have none yet. */
export async function aboard(
  database: Db,
  company: string,
  people: readonly Present[],
): Promise<{ gone: string[]; vessel: Flown | null; leader: string | null }> {
  const { results } = await database
    .prepare(
      `SELECT account_id AS member, leader_id AS leader FROM company_members
       JOIN companies ON companies.id = company_id WHERE company_id = ?1`,
    )
    .bind(company)
    .all<{ member: string; leader: string }>();
  const members = new Set(results.map(({ member }) => member));
  const gone = people.filter(({ account }) => !members.has(account)).map(({ account }) => account);
  const [first] = results;
  if (!first) {
    const own = people.filter(({ account }) => account === company);
    return { gone: gone.filter((account) => account !== company), vessel: null, leader: own[0]?.account ?? null };
  }
  const there = people.find(({ account }) => account === first.leader)?.slot;
  const leader = await commanderOf(database, first.leader, there);
  return { gone, vessel: leader && { ...leader.vessel, planet: leader.planet }, leader: first.leader };
}
