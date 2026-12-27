/**
 * Each account's saves, one for each name a game is kept under, for the rooms: a room loads a player's when
 * they join and keeps it each time the game saves, so a commander resumes where they left off from any machine. The
 * rooms are trusted (their service binding is the only way in), but a save is bounded all the same.
 */

import { savedGame, SLOTS } from '../../shared/rooms/roomNames.ts';
import { dressed } from './crews.ts';
import type { Db } from './database.ts';
import { paidUp } from './earnings.ts';

/** The most a save holds, bytes of its JSON: a profile is a few hundred, and the most the rules ever write is under
 *  this (`crates/mission/src/haul_tests.rs`). */
export const SAVE_MOST = 12_288;
/** A game's name, as the rooms give it. */
export const GAME = /^[a-z0-9.-]{1,64}$/;

/** The save `account` keeps for `game`, with what missions paid its commander since and the outfits their crew bought,
 *  or null when it has none. One loaded to be `played` is `saved_at` now: a commander who comes back and has nothing to
 *  save is still the one last played. One a mission's room looks at as it settles is not, as its player may have left
 *  for another. */
export async function loadSave(
  database: Db,
  account: string,
  game: string,
  now: number,
  played = true,
): Promise<string | null> {
  if (!GAME.test(game)) return null;
  const read = `body, (SELECT body FROM earnings WHERE account_id = ?1 AND game = ?2) AS earned,
    (SELECT json_extract(body, '$.market.outfits') FROM crews WHERE account_id = ?1 AND game = ?2) AS outfits`;
  const asked = played
    ? database
        .prepare(`UPDATE saves SET saved_at = ?3 WHERE account_id = ?1 AND game = ?2 RETURNING ${read}`)
        .bind(account, game, now)
    : database.prepare(`SELECT ${read} FROM saves WHERE account_id = ?1 AND game = ?2`).bind(account, game);
  const row = await asked.first<{ body: string; earned: string | null; outfits: string | null }>();
  return row && dressed(paidUp(row.body, row.earned), row.outfits);
}

/** Keeps `body` as the save of `account` for `game`, in place of the one before, or as the `first`; false when it is
 *  refused (a game not named as one, a body past SAVE_MOST or not JSON), the account is gone, or the save it was to
 *  replace is: the player deleted that commander while a room still played them. */
export async function keepSave(
  database: Db,
  account: string,
  game: string,
  body: string,
  now: number,
  first?: boolean,
) {
  if (!GAME.test(game) || new TextEncoder().encode(body).length > SAVE_MOST) return false;
  try {
    JSON.parse(body);
  } catch {
    return false;
  }
  // A delayed room may still have the former commander's file after a slot was reused.
  // A legacy file with no seed is a different commander from a seeded file with the same name.
  if (first === false) {
    const kept = await database
      .prepare(
        `UPDATE saves SET body = ?3, saved_at = ?4 WHERE account_id = ?1 AND game = ?2
        AND json_extract(body, '$.alias') IS json_extract(?3, '$.alias')
        AND json_type(body, '$.intro.seed') IS json_type(?3, '$.intro.seed')
        AND json_extract(body, '$.intro.seed') IS json_extract(?3, '$.intro.seed')`,
      )
      .bind(account, game, body, now)
      .run();
    return kept.meta.changes > 0;
  }
  const kept = await database
    .prepare(
      `INSERT INTO saves (account_id, game, body, saved_at) SELECT id, ?2, ?3, ?4 FROM accounts WHERE id = ?1
       ON CONFLICT (account_id, game) DO UPDATE SET body = excluded.body, saved_at = excluded.saved_at
       WHERE ?5 = 0 OR saves.body = excluded.body`,
    )
    .bind(account, game, body, now, Number(first === true))
    .run();
  return kept.meta.changes > 0;
}

/** Forgets the save of `account` for `game`, where it has one. */
export async function deleteSave(database: Db, account: string, game: string): Promise<void> {
  const remove = database.prepare('DELETE FROM saves WHERE account_id = ?1 AND game = ?2').bind(account, game);
  const slot = Array.from({ length: SLOTS }, (_none, i) => savedGame(i)).indexOf(game);
  if (slot < 0) {
    await remove.run();
    return;
  }
  // NULL is reserved for a city room that predates slots and can attest on its next poll.
  // A deleted slot requires an actual arrival before a heartbeat can authorize a replacement.
  await database.batch([
    remove,
    database.prepare('UPDATE places SET slot = -1 WHERE account_id = ?1 AND slot = ?2').bind(account, slot),
  ]);
}
