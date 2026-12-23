/**
 * The vessel a Company is aboard together: its leader's. The vessel's room asks here who of those in it may stay, and
 * whose colours it flies.
 */

import { SLOTS, savedGame } from '../../shared/rooms/roomNames.ts';
import type { Db } from './database.ts';
import { blocked } from './names.ts';
import type { Present } from './places.ts';

/** A commander's vessel as their file has it: its name, empty where others should not read it, its livery's code, and
 *  the Foundry whose mark it wears. */
export interface Vessel {
  readonly name: string;
  readonly livery: number;
  readonly pledge: string | null;
}

/** Whom of `people`, those in the vessel of `company`, to let go, as they are not in it; and the vessel: that of the
 *  commander its leader has aboard, else the one they played last, or null where they have none yet. */
export async function aboard(
  database: Db,
  company: string,
  people: readonly Present[],
): Promise<{ gone: string[]; vessel: Vessel | null }> {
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
  if (!first) return { gone, vessel: null };
  const there = people.find(({ account }) => account === first.leader)?.slot;
  const slots = there === undefined ? Array.from({ length: SLOTS }, (_none, slot) => slot) : [there];
  // A file from before the vessels were named has none: its page flies the Iron Vow, as a name of null has it here.
  const row = await database
    .prepare(
      `SELECT json_extract(body, '$.intro.vessel') AS name, json_extract(body, '$.intro.livery') AS livery,
         json_extract(body, '$.pledge') AS pledge
       FROM saves WHERE account_id = ?1 AND game IN (SELECT value FROM json_each(?2))
       AND json_extract(body, '$.cleared') = 1 ORDER BY saved_at DESC LIMIT 1`,
    )
    .bind(first.leader, JSON.stringify(slots.map(savedGame)))
    .first<{ name: string | null; livery: number | null; pledge: string | null }>();
  if (!row) return { gone, vessel: null };
  const name = row.name ?? 'Iron Vow';
  return { gone, vessel: { name: blocked(name) ? '' : name, livery: row.livery ?? 0, pledge: row.pledge } };
}
