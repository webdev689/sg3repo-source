/** Sessions: a random token the browser keeps, kept here only as its hash; found from a request's bearer token. */

import type { Db } from './database.ts';
import { HOUR } from './limits.ts';
import { hashOf, randomToken } from './secrets.ts';

/** How long a named account's session lasts unseen, and how long a guest is kept unused. A guest's session never
 *  lapses: its token is the only way back to it. */
export const SESSION_IDLE_MS = 30 * 24 * HOUR;
/** How long a session's `seen_at` stands before a request moves it: an hour is fine enough for a 30-day lapse, and
 *  spares the database a write on every request. */
export const SEEN_EVERY_MS = HOUR;
/** The most sessions an account keeps, those it used last, so its sign-ins cannot fill the database: enough for every
 *  browser a player uses. */
export const SESSIONS_KEPT = 20;

/** Said of a named account's session unseen for `SESSION_IDLE_MS`. */
export const LAPSED = 'Your sign-in lapsed after 30 days away: sign in again.';

/** A live session: its account, the account's username (null for a guest) and the hash its token is kept by. */
export interface Session {
  readonly account: string;
  readonly username: string | null;
  readonly hash: string;
}

/** A request's session token, from `Authorization: Bearer <64 lowercase hex>` only: never a cookie or the address. */
export function bearerOf(request: Request): string | null {
  return /^Bearer ([0-9a-f]{64})$/.exec(request.headers.get('Authorization') ?? '')?.[1] ?? null;
}

/** A new session for an account: its token, which only the browser keeps. In the same write, the account's sessions
 *  past the `SESSIONS_KEPT` it used last, this one counted, end. */
export async function newSession(database: Db, account: string, now: number): Promise<string> {
  const token = randomToken();
  await database.batch([
    database
      .prepare(
        `DELETE FROM sessions WHERE account_id = ?1 AND token_hash NOT IN
         (SELECT token_hash FROM sessions WHERE account_id = ?1 ORDER BY seen_at DESC LIMIT ?2)`,
      )
      .bind(account, SESSIONS_KEPT - 1),
    database
      .prepare('INSERT INTO sessions (token_hash, account_id, seen_at) VALUES (?1, ?2, ?3)')
      .bind(await hashOf(token), account, now),
  ]);
  return token;
}

/** The live session a token is, seen now; `'lapsed'` for a named account's session unseen too long, which ends it; or
 *  null for none. */
export async function sessionOf(database: Db, token: string, now: number): Promise<Session | 'lapsed' | null> {
  const hash = await hashOf(token);
  const row = await database
    .prepare(
      `SELECT accounts.id, accounts.username, sessions.seen_at FROM sessions
       JOIN accounts ON accounts.id = sessions.account_id WHERE sessions.token_hash = ?1`,
    )
    .bind(hash)
    .first<{ id: string; username: string | null; seen_at: number }>();
  if (!row) return null;
  if (row.username !== null && row.seen_at < now - SESSION_IDLE_MS) {
    await endSession(database, hash);
    return 'lapsed';
  }
  if (row.seen_at <= now - SEEN_EVERY_MS) {
    await database.prepare('UPDATE sessions SET seen_at = ?1 WHERE token_hash = ?2').bind(now, hash).run();
  }
  return { account: row.id, username: row.username, hash };
}

/** Ends the session a token's hash names, with every ticket it took. */
export async function endSession(database: Db, hash: string): Promise<void> {
  await database.prepare('DELETE FROM sessions WHERE token_hash = ?1').bind(hash).run();
}
