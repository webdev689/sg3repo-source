/**
 * What the Discord bot may know of a member whose Discord is linked to an account: their commander's name and
 * faction. Nothing else leaves the accounts. A player has four commanders, each with a pledge of its own; theirs here
 * is the pledged one they played last, so a new commander with none yet takes no role away.
 */

import { SLOTS, savedGame } from '../../shared/rooms/roomNames.ts';
import type { Foundry } from '../../shared/armory.ts';
import type { Db } from './database.ts';

/** A linked member's commander: `name` null for a guest with none, `faction` null while none is pledged. */
export interface LinkedCommander {
  readonly name: string | null;
  readonly faction: Foundry | null;
}

/** The most Discord ids one ask of `linkedPledges` may name: a page of Discord's member list. */
export const PLEDGES_MOST = 1000;

/** The games whose files are commanders, as JSON for SQLite's json_each. */
const GAMES = JSON.stringify(Array.from({ length: SLOTS }, (_none, slot) => savedGame(slot)));

/** `field` of the commander last played among those with one, as SQL over an `accounts` row; `?1` is `GAMES`. */
const lastPlayed = (field: 'alias' | 'pledge') =>
  `(SELECT json_extract(body, '$.${field}') FROM saves WHERE account_id = accounts.id
    AND game IN (SELECT value FROM json_each(?1)) AND json_extract(body, '$.${field}') IS NOT NULL
    ORDER BY saved_at DESC LIMIT 1)`;

/** The commander of the account `discordId` is linked to; null when it is linked to none. */
export const linkedCommander = (database: Db, discordId: string): Promise<LinkedCommander | null> =>
  database
    .prepare(
      `SELECT coalesce(${lastPlayed('alias')}, username) AS name, ${lastPlayed('pledge')} AS faction
       FROM accounts WHERE discord_id = ?2`,
    )
    .bind(GAMES, discordId)
    .first<LinkedCommander>();

/** The faction of each of these Discord ids' commanders, null for none, so the bot keeps a server's faction roles in
 *  step. An id linked to no account is left out; more than `PLEDGES_MOST` answer nothing. */
export async function linkedPledges(
  database: Db,
  discordIds: readonly string[],
): Promise<Record<string, Foundry | null>> {
  if (discordIds.length > PLEDGES_MOST) return {};
  const { results } = await database
    .prepare(
      `SELECT discord_id AS id, ${lastPlayed('pledge')} AS faction FROM accounts
       WHERE discord_id IN (SELECT value FROM json_each(?2))`,
    )
    .bind(GAMES, JSON.stringify(discordIds.map(String)))
    .all<{ id: string; faction: Foundry | null }>();
  return Object.fromEntries(results.map(({ id, faction }) => [id, faction]));
}
