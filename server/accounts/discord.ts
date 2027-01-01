/**
 * Signing in with Discord, and linking it. The page asks to start with its own session, a guest's at least, and is
 * given Discord's address and a nonce it keeps; Discord sends the player to the callback, which takes them back to
 * the page with a one-time code; the page trades the code and its nonce for what came of it. Nothing is signed in or
 * linked before that, and only for the account that asked, so an address handed to another player does nothing.
 */

import type { Db } from './database.ts';
import { bodyOf, json, refused, shown, stringsOf } from './http.ts';
import { MINUTE } from './limits.ts';
import { proven } from './password.ts';
import type { Asked } from './routes.ts';
import { hashOf, randomToken } from './secrets.ts';
import { type Session, newSession } from './sessions.ts';

/** The Discord app's keys, and the way to reach Discord. */
export interface DiscordApp {
  readonly id: string;
  readonly secret: string;
  readonly fetch: typeof fetch;
}

/** How long a player has at Discord, and then a page to take the code it came back with. */
export const DISCORD_MS = 10 * MINUTE;
/** How long Discord may take to say who came. */
const PATIENCE_MS = 10_000;
const AUTHORIZE = 'https://discord.com/oauth2/authorize';
const TOKEN = 'https://discord.com/api/v10/oauth2/token';
const USER = 'https://discord.com/api/v10/users/@me';
const RUN_OUT = 'This Discord sign-in has run out: start it again from the game.';

/** Where Discord sends players back, which the Discord app must list as a redirect. */
const callbackOf = (request: Request): string => `${new URL(request.url).origin}/v1/discord/callback`;

/** The page to go back to: `given`, where it is at the origin that asks, which `handle` has let in already. */
function backTo(given: unknown, origin: string | null): string | null {
  if (typeof given !== 'string' || !URL.canParse(given)) return null;
  const url = new URL(given);
  url.hash = '';
  return url.origin === origin ? url.href : null;
}

/** An ask as it is kept, under the state or the code that finds it. */
interface Ask {
  readonly nonce_hash: string;
  readonly account_id: string;
  readonly back: string;
  readonly link: number;
  readonly discord_id: string | null;
}

async function keep(database: Db, key: string, ask: Ask, now: number): Promise<void> {
  await database
    .prepare(
      `INSERT INTO discord_asks (key_hash, nonce_hash, account_id, back, link, discord_id, expires_at)
       VALUES (?1, ?2, ?3, ?4, ?5, ?6, ?7)`,
    )
    .bind(await hashOf(key), ask.nonce_hash, ask.account_id, ask.back, ask.link, ask.discord_id, now + DISCORD_MS)
    .run();
}

/** The ask a state (or, once Discord has answered, a code) finds, once: null when spent, lapsed or never made. */
async function taken(database: Db, key: string, answered: boolean, now: number): Promise<Ask | null> {
  const row = await database
    .prepare(
      `DELETE FROM discord_asks WHERE key_hash = ?1 AND (discord_id IS NOT NULL) = ?2
       RETURNING nonce_hash, account_id, back, link, discord_id, expires_at`,
    )
    .bind(await hashOf(key), answered ? 1 : 0)
    .first<Ask & { expires_at: number }>();
  return row && row.expires_at > now ? row : null;
}

/** Starts a sign-in, or with `link` a link that never leaves the asking account for another. Either may end with
 *  Discord opening the asking account, so an account with a password shows it. */
export async function startDiscord({ request, deps, now }: Asked, session: Session): Promise<Response> {
  if (!deps.discord) return refused(503, 'Discord sign-in is not set up yet: use a username for now.');
  const body = await bodyOf(request);
  const back = backTo(body?.['back'], request.headers.get('Origin'));
  if (back === null) return refused(400, 'Not a page of the game: start from the game’s own page.');
  const link = body?.['link'] === true;
  if (!(await proven(deps.database, session, body?.['password'])))
    return refused(403, 'That is not your password: try again.');
  const [state, nonce] = [randomToken(), randomToken()];
  const ask = { nonce_hash: await hashOf(nonce), account_id: session.account, back, link: +link, discord_id: null };
  await keep(deps.database, state, ask, now);
  const to = new URL(AUTHORIZE);
  to.search = new URLSearchParams({
    client_id: deps.discord.id,
    response_type: 'code',
    scope: 'identify',
    state,
    redirect_uri: callbackOf(request),
  }).toString();
  return json({ to: to.href, nonce });
}

/** The Discord account that approved, by the code Discord gave, or null when Discord would not say. */
async function discordId(request: Request, app: DiscordApp, code: string): Promise<string | null> {
  const signal = AbortSignal.timeout(PATIENCE_MS);
  const granted = await app.fetch(TOKEN, {
    method: 'POST',
    headers: { 'Content-Type': 'application/x-www-form-urlencoded' },
    body: new URLSearchParams({
      client_id: app.id,
      client_secret: app.secret,
      grant_type: 'authorization_code',
      code,
      redirect_uri: callbackOf(request),
    }),
    signal,
  });
  if (!granted.ok) return null;
  const grant: unknown = await granted.json();
  const { access_token: access } = grant as { access_token?: unknown };
  if (typeof access !== 'string') return null;
  const user = await app.fetch(USER, { headers: { Authorization: `Bearer ${access}` }, signal });
  if (!user.ok) return null;
  const said: unknown = await user.json();
  const { id } = said as { id?: unknown };
  return typeof id === 'string' && /^\d{1,24}$/.test(id) ? id : null;
}

/** Where Discord sends the player: takes them back to their page, which finds in its address's fragment a code, or
 *  that they cancelled, or that Discord did not say who they are. */
export async function callback({ request, deps, now }: Asked): Promise<Response> {
  const { discord, database } = deps;
  const asked = new URL(request.url).searchParams;
  const ask = await taken(database, asked.get('state') ?? '', false, now);
  if (!ask || !discord) return refused(400, RUN_OUT);
  const came = async (): Promise<Record<string, string>> => {
    const given = asked.get('code');
    if (!given) return { discord: 'cancelled' };
    const id = await discordId(request, discord, given).catch((error: unknown) => {
      console.error('accounts: Discord did not answer:', error);
      return null;
    });
    if (id === null) return { discord: 'failed' };
    const code = randomToken();
    await keep(database, code, { ...ask, discord_id: id }, now);
    return { discord: 'done', code };
  };
  const back = new URL(ask.back);
  back.hash = new URLSearchParams(await came()).toString();
  return new Response(null, { status: 302, headers: { Location: back.href, 'Cache-Control': 'no-store' } });
}

/** What a sign-in came to, for the account that began it: a session of the account its Discord is linked to, or
 *  Discord linked to its own. */
export async function finishDiscord({ request, deps, now }: Asked, session: Session): Promise<Response> {
  const { database } = deps;
  const given = await stringsOf(request, ['code', 'nonce']);
  const ask = given && (await taken(database, given.code, true, now));
  if (!ask || ask.account_id !== session.account || ask.nonce_hash !== (await hashOf(given.nonce)))
    return refused(400, RUN_OUT);
  const owner = await database
    .prepare('SELECT id, username FROM accounts WHERE discord_id = ?1')
    .bind(ask.discord_id)
    .first<{ id: string; username: string | null }>();
  if (owner && ask.link && owner.id !== session.account)
    return refused(409, 'That Discord is linked to another Stargrim account: sign in with Discord to play it.');
  if (owner) {
    const token = await newSession(database, owner.id, now, 'discord');
    return json({ token, account: shown({ account: owner.id, username: owner.username, discord: true }) });
  }
  const linked = await database
    .prepare('UPDATE accounts SET discord_id = ?1 WHERE id = ?2 AND discord_id IS NULL')
    .bind(ask.discord_id, session.account)
    .run();
  if (linked.meta.changes !== 1) return refused(409, 'Your account is already linked to another Discord.');
  return json({ account: shown({ ...session, discord: true }) });
}
