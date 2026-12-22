/** An account's password: how long one is, whether the asker has shown the account is theirs, and changing it. */

import type { Db } from './database.ts';
import { bodyOf, json, refused, shown } from './http.ts';
import type { Asked } from './routes.ts';
import { hashPassword, passwordMatches } from './secrets.ts';
import type { Session } from './sessions.ts';

const PASSWORD_LEAST = 8;
export const PASSWORD_MOST = 200;

/** Why a password may not be taken, in words for the player, or null when it may. */
export const passwordRefusal = (password: string): string | null =>
  password.length < PASSWORD_LEAST || password.length > PASSWORD_MOST
    ? `Use a password of ${PASSWORD_LEAST} to ${PASSWORD_MOST} characters.`
    : null;

/** Whether an ask that a found browser must not make alone may go on: the session was opened with Discord, or
 *  `password` is the account's, or the account has none, its session being all there is. */
export async function proven(database: Db, session: Session, password: unknown): Promise<boolean> {
  if (session.byDiscord) return true;
  const row = await database
    .prepare('SELECT password FROM accounts WHERE id = ?1')
    .bind(session.account)
    .first<{ password: string | null }>();
  if (!row) return false;
  if (row.password === null) return true;
  return typeof password === 'string' && password.length <= PASSWORD_MOST && passwordMatches(password, row.password);
}

/** Changes the password of an account that has one, and ends its every other session, as whoever knew the old one may
 *  hold them. */
export async function changePassword({ request, deps: { database } }: Asked, session: Session): Promise<Response> {
  if (session.username === null) return refused(409, 'Register a username first: this account has no password.');
  const body = await bodyOf(request);
  const password = body?.['password'];
  if (typeof password !== 'string') return refused(400, 'Give a new password.');
  const unfit = passwordRefusal(password);
  if (unfit) return refused(400, unfit);
  if (!(await proven(database, session, body?.['current'])))
    return refused(403, 'That is not your password now: try again.');
  await database.batch([
    database
      .prepare('UPDATE accounts SET password = ?1 WHERE id = ?2')
      .bind(await hashPassword(password), session.account),
    database
      .prepare('DELETE FROM sessions WHERE account_id = ?1 AND token_hash <> ?2')
      .bind(session.account, session.hash),
  ]);
  return json({ account: shown(session) });
}
