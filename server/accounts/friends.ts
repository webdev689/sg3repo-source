/**
 * Friends: a player with a username asks another by theirs, who accepts or declines, and either may end it after. A
 * pair is one row whichever asked, so an ask that crosses one already made accepts it. And blocking, which ends what is
 * between two players and lets nothing the one blocked asks reach the other, who is never told.
 */

import type { Db } from './database.ts';

/** The most friends and asks one player keeps at once, and the most asks a player's list takes. */
export const FRIENDS_MOST = 100;

/** What an ask came to: null once done, else why not, in words for the player. */
export type Refusal = string | null;

/** A player asked something of, by their account. */
export interface Named {
  readonly id: string;
  readonly username: string;
}

export const NO_ONE = 'No player by that name.';
const NOT_ASKED = 'They have not asked you.';
const FULL = `At most ${FRIENDS_MOST} friends and requests.`;

/** The account holding a username, however it is typed; null for a name no account holds or none at all. */
export async function accountNamed(database: Db, name: unknown): Promise<Named | null> {
  if (typeof name !== 'string' || name.length > 40) return null;
  return database
    .prepare('SELECT id, username FROM accounts WHERE username_key = ?1')
    .bind(name.trim().toLowerCase())
    .first<Named>();
}

/** Whether `blocker` blocks `blocked`. */
export async function blocks(database: Db, blocker: string, blocked: string): Promise<boolean> {
  const found = await database
    .prepare('SELECT 1 AS yes FROM blocks WHERE blocker_id = ?1 AND blocked_id = ?2')
    .bind(blocker, blocked)
    .first<{ yes: number }>();
  return found !== null;
}

/** Asks `them` to be friends, or accepts their own ask that waits. */
export async function befriend(database: Db, own: string, them: string, now: number): Promise<Refusal> {
  // An ask of one who blocks the asker is answered as made, and never reaches them; one blocked must be unblocked.
  if (await blocks(database, own, them)) return 'Unblock them first.';
  if (await blocks(database, them, own)) return null;
  // Theirs was counted as they made it; the friend it makes must fit the acceptor's list, judged in the one statement
  // that accepts, so two at once cannot both pass it.
  const acceptTheirs = () =>
    database
      .prepare(
        `UPDATE friends SET accepted = 1 WHERE asker_id = ?1 AND asked_id = ?2 AND accepted = 0
         AND (SELECT COUNT(*) FROM friends WHERE asker_id = ?2 OR (asked_id = ?2 AND accepted = 1)) < ?3`,
      )
      .bind(them, own, FRIENDS_MOST)
      .run();
  if ((await acceptTheirs()).meta.changes === 1) return null;
  // Each player's count is their friends and their own asks, so strangers' asks cannot fill it. Counted as the ask is
  // made, so two at once cannot both take a list's last place.
  const count = (who: string) =>
    `(SELECT COUNT(*) FROM friends WHERE asker_id = ${who} OR (asked_id = ${who} AND accepted = 1))`;
  const made = await database
    .prepare(
      `INSERT OR IGNORE INTO friends (asker_id, asked_id, created_at) SELECT ?1, ?2, ?3
       WHERE ${count('?1')} < ?4 AND ${count('?2')} < ?4`,
    )
    .bind(own, them, now, FRIENDS_MOST)
    .run();
  if (made.meta.changes === 1) return null;
  // The pair has its row already: an ask of theirs made just now, which this one accepts, or one of before.
  if ((await acceptTheirs()).meta.changes === 1) return null;
  const between = await database
    .prepare(
      `SELECT accepted, asker_id = ?1 AS mine FROM friends
       WHERE (asker_id = ?1 AND asked_id = ?2) OR (asker_id = ?2 AND asked_id = ?1)`,
    )
    .bind(own, them)
    .first<{ accepted: number; mine: number }>();
  if (between) return between.accepted ? 'Already friends.' : between.mine ? 'Already asked.' : FULL;
  // No row between them: one of the two lists is full.
  const mine = await database
    .prepare(`SELECT ${count('?1')} AS count`)
    .bind(own)
    .first<{ count: number }>();
  return (mine?.count ?? 0) >= FRIENDS_MOST ? FULL : 'Their list is full.';
}

/** Ends what is between two players: a friendship, or an ask either way. */
export async function unfriend(database: Db, own: string, them: string): Promise<Refusal> {
  const ended = await database
    .prepare('DELETE FROM friends WHERE (asker_id = ?1 AND asked_id = ?2) OR (asker_id = ?2 AND asked_id = ?1)')
    .bind(own, them)
    .run();
  return ended.meta.changes === 0 ? NOT_ASKED : null;
}

/** Blocks a player, ending what is between them: a friendship or its ask, and invites either way. */
export async function block(database: Db, own: string, them: string, now: number): Promise<Refusal> {
  await database.batch([
    database
      .prepare('INSERT OR IGNORE INTO blocks (blocker_id, blocked_id, created_at) VALUES (?1, ?2, ?3)')
      .bind(own, them, now),
    database
      .prepare('DELETE FROM friends WHERE (asker_id = ?1 AND asked_id = ?2) OR (asker_id = ?2 AND asked_id = ?1)')
      .bind(own, them),
    database
      .prepare('DELETE FROM company_invites WHERE (from_id = ?1 AND to_id = ?2) OR (from_id = ?2 AND to_id = ?1)')
      .bind(own, them),
  ]);
  return null;
}

export async function unblock(database: Db, own: string, them: string): Promise<Refusal> {
  await database.prepare('DELETE FROM blocks WHERE blocker_id = ?1 AND blocked_id = ?2').bind(own, them).run();
  return null;
}
