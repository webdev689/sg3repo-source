// Only the authenticated slot can supply a public tag. Never infer membership
// from a callsign or expose a save key in a public roster.
import { savedGame, SLOTS } from '../../shared/rooms/roomNames.ts';
import type { Db } from './database.ts';
import type { Present } from './places.ts';

export const games = JSON.stringify(Array.from({ length: SLOTS }, (_unused, slot) => savedGame(slot)));

// A passenger's berth survives departure from Court and replaces their orbit.
// Use the newest live berth, or the exact slot announced by Court or Orbit.
// Only a private request for one's own desk can read the last played save.
export const playingGame = (account: string, list: string, personal = false) =>
  `coalesce(
  (SELECT game FROM union_handles h JOIN union_positions p USING(actor)
    WHERE h.account_id=${account} AND p.until>?2 ORDER BY p.until DESC,game LIMIT 1),
  json_extract(${list}, '$[' || coalesce(
    (SELECT slot FROM places WHERE account_id=${account} AND slot>=0 AND until>?2),
    (SELECT slot FROM orbits WHERE account_id=${account} AND slot>=0 AND until>?2)) || ']')
  ${
    personal
      ? `,(SELECT game FROM saves WHERE account_id=${account}
    AND game IN(SELECT value FROM json_each(${list})) ORDER BY saved_at DESC,game LIMIT 1)`
      : ''
  })`;

// The private room binding supplies the verified players from attendance in
// one indexed query. Return only actual tags, never the whole Union roll.
export async function unionTags(database: Db, people: readonly Pick<Present, 'account' | 'slot'>[]) {
  if (!people.length) return [];
  const rows = people.map(({ account, slot }) => [account, slot, savedGame(slot)]);
  const { results } = await database
    .prepare(
      `
    SELECT account_id AS account,json_extract(entry.value,'$[1]') AS slot,tag
    FROM json_each(?1) AS entry JOIN union_handles
       ON account_id=json_extract(entry.value,'$[0]') AND game=json_extract(entry.value,'$[2]')
    WHERE tag!=''`,
    )
    .bind(JSON.stringify(rows))
    .all<{ account: string; slot: number; tag: string }>();
  return results;
}

/** Every Union with a member, its public name by its tag. */
export async function unionTitles(database: Db) {
  const { results } = await database
    .prepare(`SELECT DISTINCT value AS title FROM union_clock,json_each(json_remove(roll,'$._aboard'))`)
    .all<{ title: string }>();
  return new Map(results.map(({ title }) => [title.slice(-5, -1), title]));
}

// Read the roster from the same database batch as the active slot and Company.
export function publicMembership(database: Db, own: string, now: number) {
  return database
    .prepare(
      `SELECT json_remove(roll,'$._aboard') AS membership,json_extract(roll,'$._aboard') AS passengers,
    (SELECT actor FROM union_handles WHERE account_id=?1
    AND game=${playingGame('?1', '?3', true)}) AS actor FROM union_clock`,
    )
    .bind(own, now, games);
}
