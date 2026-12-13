/** Signing in with a username and password: a guest takes them (its account converted in place), and any browser
 *  signs in with them. */

import { json, refused, shown, stringsOf } from './http.ts';
import type { Asked } from './routes.ts';
import { NO_ONES_PASSWORD, hashPassword, keptWeaker, passwordMatches } from './secrets.ts';
import { type Session, newSession } from './sessions.ts';
import { USERNAME, skeleton, usernameRefusal } from './names.ts';

const PASSWORD_LEAST = 8;
const PASSWORD_MOST = 200;
const GIVE = 'Give a username and a password.';
const WRONG = 'Wrong username or password: try again.';
/** A guest's ask for an account that has a username already: the page that asked has not seen it yet. */
export const NAMED = 'This account already has a username: reload the page to see it.';

/** A guest takes a username and a password, in one conditional write: it lands only while the account has no
 *  username and no account holds the name or one that looks like it. */
export async function register({ request, deps }: Asked, session: Session): Promise<Response> {
  const given = await stringsOf(request, ['username', 'password']);
  if (!given) return refused(400, GIVE);
  const unfit = usernameRefusal(given.username);
  if (unfit) return refused(400, unfit);
  if (given.password.length < PASSWORD_LEAST || given.password.length > PASSWORD_MOST)
    return refused(400, `Use a password of ${PASSWORD_LEAST} to ${PASSWORD_MOST} characters.`);
  const [key, look] = [given.username.toLowerCase(), skeleton(given.username)];
  const named = await deps.database
    .prepare(
      `UPDATE accounts SET username = ?1, username_key = ?2, name_skeleton = ?3, password = ?4
       WHERE id = ?5 AND username IS NULL
       AND NOT EXISTS (SELECT 1 FROM accounts WHERE username_key = ?2 OR name_skeleton = ?3)`,
    )
    .bind(given.username, key, look, await hashPassword(given.password), session.account)
    .run();
  if (named.meta.changes !== 1) {
    const like = await deps.database
      .prepare('SELECT username_key = ?2 AS same FROM accounts WHERE name_skeleton = ?1')
      .bind(look, key)
      .first<{ same: number }>();
    // No account holds the name or one like it, so the write found this account named already, by an ask beside it.
    if (like === null) return refused(409, NAMED);
    const why = like.same === 0 ? "That name is too like another player's" : 'That username is taken';
    return refused(409, `${why}: choose another.`);
  }
  return json({ account: shown(session.account, given.username) });
}

/** A new session for the account a username and password name. An unknown name is checked against the password kept
 *  for no one, so it takes as long as a wrong password. A password kept at fewer iterations than today's is kept
 *  again at today's. */
export async function login({ request, deps, now, countName }: Asked): Promise<Response> {
  const given = await stringsOf(request, ['username', 'password']);
  if (!given) return refused(400, GIVE);
  // No account holds a name of another shape or a longer password, so either is refused before it is counted by name
  // or hashed.
  if (!USERNAME.test(given.username) || given.password.length > PASSWORD_MOST) return refused(401, WRONG);
  const slowed = await countName(given.username);
  if (slowed) return slowed;
  const row = await deps.database
    .prepare('SELECT id, username, password FROM accounts WHERE username_key = ?1')
    .bind(given.username.toLowerCase())
    .first<{ id: string; username: string; password: string | null }>();
  const { password } = given;
  const matches = await passwordMatches(password, row?.password ?? NO_ONES_PASSWORD);
  if (!row?.password || !matches) return refused(401, WRONG);
  if (keptWeaker(row.password)) {
    await deps.database
      .prepare('UPDATE accounts SET password = ?1 WHERE id = ?2 AND password = ?3')
      .bind(await hashPassword(password), row.id, row.password)
      .run();
  }
  return json({ token: await newSession(deps.database, row.id, now), account: shown(row.id, row.username) });
}
