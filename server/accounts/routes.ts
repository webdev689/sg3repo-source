import { unions } from './unions.ts';
/**
 * The web API's routes as one table: each declares its method, its path, who may ask (`auth`), which of Cloudflare's
 * counts by address it meets first, its limits in the order they count, and the one answer it runs. `api.ts` holds
 * every route to what its entry declares, so no answer repeats a check.
 */

import {
  COURT,
  MISSION,
  RUN,
  VESSEL,
  missionRoom,
  runRoom,
  slotOf,
  soloRoom,
  vesselRoom,
} from '../../shared/rooms/roomNames.ts';
import type { ReadMission } from './commandMissionView.ts';
import { chat, reportChat } from './chat.ts';
import { commanders, deleteCommander } from './commanders.ts';
import { freshDeck } from './commandDuty.ts';
import { companyOf, leave } from './companies.ts';
import { crew } from './crews.ts';
import type { Db } from './database.ts';
import { type DiscordApp, callback, finishDiscord, startDiscord } from './discord.ts';
import { HEADERS, bodyOf, json, refused, shown } from './http.ts';
import { type Counter, HOUR, type Limit, MINUTE } from './limits.ts';
import { changePassword, proven } from './password.ts';
import { hashOf } from './secrets.ts';
import { copyFor } from './places.ts';
import { type Session, endSession, newSession } from './sessions.ts';
import { askOrbit } from './orbit.ts';
import { login, register } from './signIn.ts';
import { social, socialAsk } from './social.ts';
import { ROOM, newTicket } from './tickets.ts';
import { council, war } from './war.ts';

/** What the API runs on: the database, the clock, Cloudflare's counts by address (of sign-ins and new guests, and of
 *  asks that show a token) and by network (of every ask either counts, and chat's apart), the pages it lets in
 *  (`pageAllowed`), the commit the deploy came from, which the health answer names so the deploy can tell its own code
 *  answers, and the Discord app, null where its keys are not set. */
export interface Deps {
  readonly readMission?: ReadMission;
  readonly database: Db;
  readonly now: () => number;
  readonly signIns: Counter;
  readonly tokens: Counter;
  readonly networks: Counter;
  readonly chats: Counter;
  readonly pages: string;
  readonly commit: string;
  readonly discord: DiscordApp | null;
}

/** What every answer is given. `countName` counts the route's limits by username for a name once the answer has read
 *  one: a refusal when one is past its most, else null. */
export interface Asked {
  readonly request: Request;
  readonly deps: Deps;
  readonly now: number;
  readonly countName: (name: string) => Promise<Response | null>;
}

interface Common {
  readonly method: 'GET' | 'POST';
  readonly path: string;
  /** The count of Cloudflare's it meets first, by address, or none, and then the count by network. Open chat has one
   *  count alone, by network, so what it asks slows nobody's game. */
  readonly atCloudflare: 'signIns' | 'tokens' | 'chats' | null;
  readonly limits: readonly Limit[];
}

type Answer<Given extends unknown[]> = (asked: Asked, ...given: Given) => Response | Promise<Response>;

/** Who may ask: anyone; whoever shows a session token, live or not; a live session; or a live session of an account
 *  with no username yet. The answer is given what its `auth` found. */
export type Route = Common &
  (
    | { readonly auth: 'none'; readonly answer: Answer<[]> }
    | { readonly auth: 'token'; readonly answer: Answer<[token: string]> }
    | { readonly auth: 'live' | 'guest'; readonly answer: Answer<[session: Session]> }
  );

const health = ({ deps }: Asked) => json({ ok: true, commit: deps.commit, discord: deps.discord !== null });

/** A new guest, as every player starts: an account with no username, and a session for it. */
async function newGuest({ deps, now }: Asked): Promise<Response> {
  const id = crypto.randomUUID();
  await deps.database.prepare('INSERT INTO accounts (id, created_at) VALUES (?1, ?2)').bind(id, now).run();
  const account = shown({ account: id, username: null, discord: false });
  return json({ token: await newSession(deps.database, id, now, 'guest'), account });
}

/** Whose the session is, and whether what only the account's own player may do asks its password (`proven`). */
const whoSignedIn = (_asked: Asked, session: Session) =>
  json({
    account: shown(session),
    hasPassword: session.hasPassword,
    asksPassword: session.hasPassword && !session.byDiscord,
  });

/** Ends the session the token is, if it is one: a browser signing out ends its own session, and no other. */
async function logout({ deps }: Asked, token: string): Promise<Response> {
  await endSession(deps.database, await hashOf(token));
  return new Response(null, { status: 204, headers: HEADERS });
}

/** Ends every session of an account, this one with them: never a guest's, whose session is its only way back. */
async function logoutEverywhere({ deps }: Asked, { account, username, discord }: Session): Promise<Response> {
  if (username === null && !discord)
    return refused(409, 'Register a username or link Discord first: signed out, you could not come back.');
  await deps.database.prepare('DELETE FROM sessions WHERE account_id = ?1').bind(account).run();
  return new Response(null, { status: 204, headers: HEADERS });
}

/** Deletes the account with every row that hangs off it: its commanders, its sessions and its link to Discord. */
async function deleteAccount({ request, deps }: Asked, session: Session): Promise<Response> {
  if (!(await proven(deps.database, session, (await bodyOf(request))?.['password'])))
    return refused(403, 'That is not your password: your account is as it was.');
  // First, as the account's row takes with it the Company it leads.
  await leave(deps.database, session.account);
  await deps.database.prepare('DELETE FROM accounts WHERE id = ?1').bind(session.account).run();
  return json({ deleted: true });
}

async function ticket({ request, deps, now }: Asked, session: Session): Promise<Response> {
  const asked = await bodyOf(request);
  const named = asked?.['room'];
  // A player's own room and those of their Company, its vessel and its mission, are joined by the names the accounts
  // give them here, and no other player's by any.
  if (
    typeof named !== 'string' ||
    !ROOM.test(named) ||
    [runRoom(''), soloRoom(''), vesselRoom(''), missionRoom('')].some((own) => named.startsWith(own))
  )
    return refused(400, 'Name the room to join.');
  const company = named === VESSEL || named === MISSION ? await companyOf(deps.database, session.account) : null;
  let room = named;
  if (named === RUN) room = runRoom(session.account);
  else if (company) room = (named === VESSEL ? vesselRoom : missionRoom)(company.id);
  else if (named === VESSEL) return refused(403, 'You are not in a Company.');
  // Who is in no Company flies their missions in a room of their own.
  else if (named === MISSION) room = soloRoom(session.account);
  // A page from before the slots names none: it plays the first.
  const slot = slotOf(asked?.['slot'] ?? 0);
  if (slot === null) return refused(400, 'Name the commander to join with.');
  // The first run of a saved sign-in arrives before its first Social read. Never
  // treat an ordinary room reconnect or a transfer as another sign-in.
  const arrival =
    named === RUN && session.username !== null && asked?.['fresh'] === true
      ? freshDeck(deps.database, session.account, now)
      : [];
  const beside = asked?.['beside'];
  // The city's copy where their friends are; its Worker sends them to another where that one is full.
  const near =
    room === COURT && (await copyFor(deps.database, session.account, typeof beside === 'string' ? beside : null, now));
  return json({ ticket: await newTicket(deps.database, session.hash, room, slot, now, arrival), room, ...near });
}

/** Tries that may show a password: counted together by account, so a session found open is no way to guess it. */
const PROVING: Limit = { kind: 'proving', by: 'account', most: 10, window: 10 * MINUTE };

export const ROUTES: readonly Route[] = [
  { method: 'GET', path: '/v1/health', auth: 'none', atCloudflare: null, limits: [], answer: health },
  {
    method: 'POST',
    path: '/v1/guest',
    auth: 'none',
    // A new guest is a sign-in, and every ask writes a count, so Cloudflare's count keeps floods off the database.
    atCloudflare: 'signIns',
    // One network past its ten spends none of everywhere's count. Each refusal may meet a player's first try.
    limits: [
      { kind: 'guest', by: 'network', most: 10, window: HOUR, words: 'Too many new players from your network' },
      { kind: 'guests', by: 'everywhere', most: 500, window: HOUR, words: 'Too many new players this hour' },
    ],
    answer: newGuest,
  },
  { method: 'GET', path: '/v1/me', auth: 'live', atCloudflare: 'tokens', limits: [], answer: whoSignedIn },
  {
    method: 'GET',
    path: '/v1/commanders',
    auth: 'live',
    atCloudflare: 'tokens',
    limits: [],
    answer: commanders,
  },
  {
    method: 'POST',
    path: '/v1/commanders/delete',
    auth: 'live',
    atCloudflare: 'tokens',
    // Each is held for two seconds in the game, so a player deleting and starting over stays far under it.
    limits: [{ kind: 'delete', by: 'account', most: 60, window: HOUR }],
    answer: deleteCommander,
  },
  // Asked as a counter or the Commander ID opens and for each order there: nothing here is counted in the database.
  { method: 'POST', path: '/v1/union', auth: 'live', atCloudflare: 'tokens', limits: [], answer: unions },
  { method: 'POST', path: '/v1/crew', auth: 'live', atCloudflare: 'tokens', limits: [], answer: crew },
  {
    method: 'POST',
    path: '/v1/register',
    auth: 'guest',
    atCloudflare: 'tokens',
    // Its answer tells whether a name, or one like it, is taken, so tries are counted. By account first, so one
    // player's refused names never use up what the others at home or at school have left; then by address, and by
    // network, as the /64s of one IPv6 /48 are many, each with room for several players' tries.
    limits: [
      { kind: 'register', by: 'account', most: 10, window: HOUR },
      { kind: 'register', by: 'address', most: 60, window: HOUR },
      { kind: 'registers', by: 'network', most: 120, window: HOUR },
    ],
    answer: register,
  },
  {
    method: 'POST',
    path: '/v1/login',
    auth: 'none',
    atCloudflare: 'signIns',
    // Counted by address and by network, so the many /64s of one IPv6 /48 reach a password's hash no more than two
    // would. A name is counted from one network, so one network cannot lock it alone, and from everywhere, so many
    // meet a ceiling.
    limits: [
      { kind: 'login', by: 'address', most: 20, window: 10 * MINUTE },
      { kind: 'logins', by: 'network', most: 40, window: 10 * MINUTE },
      { kind: 'name', by: 'name at network', most: 10, window: 10 * MINUTE },
      { kind: 'name', by: 'name', most: 100, window: 10 * MINUTE },
    ],
    answer: login,
  },
  { method: 'POST', path: '/v1/logout', auth: 'token', atCloudflare: 'tokens', limits: [], answer: logout },
  {
    method: 'POST',
    path: '/v1/logout/everywhere',
    auth: 'live',
    atCloudflare: 'tokens',
    limits: [],
    answer: logoutEverywhere,
  },
  {
    method: 'POST',
    path: '/v1/password',
    auth: 'live',
    atCloudflare: 'tokens',
    limits: [PROVING],
    answer: changePassword,
  },
  {
    method: 'POST',
    path: '/v1/account/delete',
    auth: 'live',
    atCloudflare: 'tokens',
    limits: [PROVING],
    answer: deleteAccount,
  },
  {
    method: 'POST',
    path: '/v1/discord/start',
    auth: 'live',
    atCloudflare: 'tokens',
    limits: [PROVING],
    answer: startDiscord,
  },
  {
    method: 'GET',
    path: '/v1/discord/callback',
    auth: 'none',
    atCloudflare: 'signIns',
    // Each asks Discord twice, and a player comes back once for each start.
    limits: [{ kind: 'discord', by: 'address', most: 20, window: 10 * MINUTE }],
    answer: callback,
  },
  {
    method: 'POST',
    path: '/v1/discord/finish',
    auth: 'live',
    atCloudflare: 'tokens',
    limits: [],
    answer: finishDiscord,
  },
  {
    method: 'POST',
    path: '/v1/ticket',
    auth: 'live',
    atCloudflare: 'tokens',
    // A page waiting for a room spends a ticket on each try, one every 15 seconds at its slowest: 240 an hour. One in a
    // Company waits for three, its player's own, a shared place's and the mission's, and takes some 730, which this
    // stays above.
    limits: [{ kind: 'ticket', by: 'account', most: 900, window: HOUR }],
    answer: ticket,
  },
  // Asked every half minute by each game played, so nothing here is counted in the database.
  { method: 'POST', path: '/v1/social', auth: 'live', atCloudflare: 'tokens', limits: [], answer: social },
  // Reads occur while the player has chat open. The insert counts sent lines across all channels.
  { method: 'POST', path: '/v1/chat', auth: 'live', atCloudflare: 'chats', limits: [], answer: chat },
  {
    method: 'POST',
    path: '/v1/chat/report',
    auth: 'live',
    atCloudflare: 'tokens',
    limits: [{ kind: 'report', by: 'account', most: 20, window: HOUR }],
    answer: reportChat,
  },
  // Asked each minute by each player on a vessel's deck or on a mission.
  { method: 'GET', path: '/v1/war', auth: 'live', atCloudflare: 'tokens', limits: [], answer: war },
  {
    method: 'POST',
    path: '/v1/council',
    auth: 'live',
    atCloudflare: 'tokens',
    limits: [{ kind: 'council', by: 'account', most: 30, window: MINUTE }],
    answer: council,
  },
  { method: 'POST', path: '/v1/orbit', auth: 'live', atCloudflare: 'tokens', limits: [], answer: askOrbit },
  {
    method: 'POST',
    path: '/v1/social/ask',
    auth: 'live',
    atCloudflare: 'tokens',
    // Some reach another player, who meets them on screen.
    limits: [{ kind: 'social', by: 'account', most: 60, window: HOUR }],
    answer: socialAsk,
  },
];
