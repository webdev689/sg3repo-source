/**
 * The web API's routes as one table: each declares its method, its path, who may ask (`auth`), which of Cloudflare's
 * counts by address it meets first, its limits in the order they count, and the one answer it runs. `api.ts` holds
 * every route to what its entry declares, so no answer repeats a check.
 */

import { slotOf } from '../../shared/rooms/roomNames.ts';
import { commanders, deleteCommander } from './commanders.ts';
import type { Db } from './database.ts';
import { HEADERS, bodyOf, json, refused, shown } from './http.ts';
import { type Counter, HOUR, type Limit, MINUTE } from './limits.ts';
import { hashOf } from './secrets.ts';
import { type Session, endSession, newSession } from './sessions.ts';
import { login, register } from './signIn.ts';
import { ROOM, newTicket } from './tickets.ts';

/** What the API runs on: the database, the clock, Cloudflare's counts by address (of sign-ins and new guests, and of
 *  asks that show a token) and by network (of every ask either counts), the pages it lets in (`pageAllowed`), and
 *  the commit the deploy came from, which the health answer names so the deploy can tell its own code answers. */
export interface Deps {
  readonly database: Db;
  readonly now: () => number;
  readonly signIns: Counter;
  readonly tokens: Counter;
  readonly networks: Counter;
  readonly pages: string;
  readonly commit: string;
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
  /** The count of Cloudflare's it meets first, by address, or none. Every one is followed by the count by network. */
  readonly atCloudflare: 'signIns' | 'tokens' | null;
  readonly limits: readonly Limit[];
}

type Answer<Given extends unknown[]> = (asked: Asked, ...given: Given) => Response | Promise<Response>;

/** Who may ask: anyone; whoever shows a session token, live or not; a live session; or a live guest's session. The
 *  answer is given what its `auth` found. */
export type Route = Common &
  (
    | { readonly auth: 'none'; readonly answer: Answer<[]> }
    | { readonly auth: 'token'; readonly answer: Answer<[token: string]> }
    | { readonly auth: 'live' | 'guest'; readonly answer: Answer<[session: Session]> }
  );

const health = ({ deps }: Asked) => json({ ok: true, commit: deps.commit });

/** A new guest, as every player starts: an account with no username, and a session for it. */
async function newGuest({ deps, now }: Asked): Promise<Response> {
  const id = crypto.randomUUID();
  await deps.database.prepare('INSERT INTO accounts (id, created_at) VALUES (?1, ?2)').bind(id, now).run();
  return json({ token: await newSession(deps.database, id, now), account: shown(id, null) });
}

const whoSignedIn = (_asked: Asked, session: Session) => json({ account: shown(session.account, session.username) });

/** Ends the session the token is, if it is one: a browser signing out ends its own session, and no other. */
async function logout({ deps }: Asked, token: string): Promise<Response> {
  await endSession(deps.database, await hashOf(token));
  return new Response(null, { status: 204, headers: HEADERS });
}

async function ticket({ request, deps, now }: Asked, session: Session): Promise<Response> {
  const asked = await bodyOf(request);
  const room = asked?.['room'];
  if (typeof room !== 'string' || !ROOM.test(room)) return refused(400, 'Name the room to join.');
  // A page from before the slots names none: it plays the first.
  const slot = slotOf(asked?.['slot'] ?? 0);
  if (slot === null) return refused(400, 'Name the commander to join with.');
  return json({ ticket: await newTicket(deps.database, session.hash, room, slot, now) });
}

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
    path: '/v1/ticket',
    auth: 'live',
    atCloudflare: 'tokens',
    // A page waiting at a full room spends a ticket on each try, one every 15 seconds at its slowest: 240 an hour. Two
    // tabs waiting take 480, which this stays above.
    limits: [{ kind: 'ticket', by: 'account', most: 600, window: HOUR }],
    answer: ticket,
  },
];
