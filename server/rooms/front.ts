// What the rooms' Worker decides before any room's object is reached, so a request no room would take costs no object
// and no WebAssembly: its health, and each join it turns away.

import { PROTOCOL } from '../../generated/messages/ts/version.ts';
import { CLOSES, type Close } from '../../shared/rooms/closes.ts';
import { COURT, runRoom } from '../../shared/rooms/roomNames.ts';
import { addressKey, addressOf, networkKey } from '../accounts/address.ts';
import type { Counter } from '../accounts/limits.ts';
import { pageAllowed } from '../accounts/pages.ts';

/** The Worker's settings this reads. */
export interface FrontSettings {
  /** The page origins allowed to join, apart by spaces; none set allows only the loopback address's. */
  readonly PAGES: string;
  /** The commit a deploy came from; empty here. */
  readonly COMMIT: string;
  /** Cloudflare's count of joins by address, kept before any room's object is reached. */
  readonly JOINS: Counter;
  /** Cloudflare's count of joins by network, kept after the count by address allows one. */
  readonly NETWORK_JOINS: Counter;
}

/** An answer of its own, a join turned away with a close the page reads, or the room a join goes to. */
export type Front = { readonly answer: Response } | { readonly refuse: Close } | { readonly room: string };

const ROOM_PATH = /^\/room\/([^/]+)$/;

/** A player's own room: named after their account, whose ticket alone joins it. */
const RUN_ROOM = new RegExp(`^${runRoom('')}[0-9a-f]{8}(-[0-9a-f]{4}){3}-[0-9a-f]{12}$`);

/** The room a request asks to join, by its address, `/room/<name>`, if it is one that exists. */
export function roomOf(url: string): string | null {
  const name = ROOM_PATH.exec(new URL(url).pathname)?.[1];
  return name !== undefined && (name === COURT || RUN_ROOM.test(name)) ? name : null;
}

/** What a copy of the city with no place for the player answers, for the next to be asked. */
export const COPY_FULL = 503;
/** The most copies of the city there are: 32 hold 512 commanders.
 *  shortcut: a join asks each full copy in turn, so past a few dozen copies one object should count their places. */
const COPIES_MOST = 32;

/** The answer to a join of the city from its first copy with a place, so commanders meet rather than spread out; null
 *  when none has one. A copy that fails is passed over, so one that is down does not close the city. */
export async function joinCopy(ask: (copy: string) => Promise<Response>): Promise<Response | null> {
  for (let copy = 1; copy <= COPIES_MOST; copy++) {
    const answer = await ask(`${COURT}-${copy}`).catch((error: unknown) => {
      console.error('A copy of the city did not answer:', error);
      return null;
    });
    if (answer && answer.status !== COPY_FULL) return answer;
  }
  return null;
}

function health(settings: FrontSettings): Response {
  return Response.json(
    { ok: true, commit: settings.COMMIT, protocol: PROTOCOL },
    { headers: { 'cache-control': 'no-store', 'access-control-allow-origin': '*' } },
  );
}

/** What becomes of a request. A page never reads a refused upgrade's status, so a join turned away for a reason the
 *  page acts on is taken and closed with that reason; a page this is not gets a plain refusal. A join that would
 *  reach a room is counted by its address last, so only those spend the count, and then by its network, so one
 *  address past its count spends none of its neighbours'. */
export async function front(request: Request, settings: FrontSettings): Promise<Front> {
  const url = new URL(request.url);
  if (url.pathname === '/health') return { answer: health(settings) };
  if (!ROOM_PATH.test(url.pathname)) return { answer: new Response('Not found', { status: 404 }) };
  if (request.headers.get('Upgrade') !== 'websocket')
    return { answer: new Response('A room is joined by WebSocket', { status: 426 }) };
  const origin = request.headers.get('Origin');
  if (origin === null || !pageAllowed(origin, settings.PAGES))
    return { answer: new Response('Not a page of the game', { status: 403 }) };
  if (url.searchParams.get('v') !== String(PROTOCOL)) return { refuse: CLOSES.updated };
  const room = roomOf(request.url);
  if (room === null) return { refuse: CLOSES.unknownRoom };
  const address = addressOf(request);
  // The city's joins are counted apart, so a home whose pages keep asking for it still joins its own stories.
  const apart = room === COURT ? `${COURT} ` : '';
  const counted =
    (await settings.JOINS.limit({ key: apart + addressKey(address) })).success &&
    (await settings.NETWORK_JOINS.limit({ key: apart + networkKey(address) })).success;
  return counted ? { room } : { refuse: CLOSES.crowded };
}
