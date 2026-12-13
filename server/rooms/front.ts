// What the rooms' Worker decides before any room's object is reached, so a request no room would take costs no object
// and no WebAssembly: its health, and each join it turns away.

import { PROTOCOL } from '../../generated/messages/ts/version.ts';
import { CLOSES, type Close } from '../../shared/rooms/closes.ts';
import { ROOM_NAMES } from '../../shared/rooms/roomNames.ts';
import { addressKey, addressOf } from '../accounts/address.ts';

/** A count Cloudflare keeps by key, as its rate limit binding does: whether one more ask is allowed. */
export interface Counter {
  limit(options: { key: string }): Promise<{ success: boolean }>;
}

/** The Worker's settings this reads. */
export interface FrontSettings {
  /** The page origins allowed to join, apart by spaces; none set allows only the loopback address's. */
  readonly PAGES: string;
  /** The commit a deploy came from; empty here. */
  readonly COMMIT: string;
  /** Cloudflare's count of joins by address, kept before any room's object is reached. */
  readonly JOINS: Counter;
}

/** An answer of its own, a join turned away with a close the page reads, or the room a join goes to. */
export type Front = { readonly answer: Response } | { readonly refuse: Close } | { readonly room: string };

const ROOM_PATH = /^\/room\/([^/]+)$/;
const LOOPBACK = new Set(['localhost', '127.0.0.1', '[::1]']);

/** Whether a page at `origin` may join: one of `PAGES`, or with none set, one on the loopback address. */
function allowed(origin: string | null, pages: string): boolean {
  if (origin === null) return false;
  const listed = pages.split(/\s+/).filter(Boolean);
  if (listed.length > 0) return listed.includes(origin);
  return URL.canParse(origin) && LOOPBACK.has(new URL(origin).hostname);
}

/** The room a request asks to join, by its address, `/room/<name>`, if it is one that exists. */
export function roomOf(url: string): string | null {
  const name = ROOM_PATH.exec(new URL(url).pathname)?.[1];
  return name !== undefined && ROOM_NAMES.includes(name) ? name : null;
}

function health(settings: FrontSettings): Response {
  return Response.json(
    { ok: true, commit: settings.COMMIT, protocol: PROTOCOL },
    { headers: { 'cache-control': 'no-store', 'access-control-allow-origin': '*' } },
  );
}

/** What becomes of a request. A page never reads a refused upgrade's status, so a join turned away for a reason the
 *  page acts on is taken and closed with that reason; a page this is not gets a plain refusal. A join that would
 *  reach a room is counted by its address last, so only those spend the count. */
export async function front(request: Request, settings: FrontSettings): Promise<Front> {
  const url = new URL(request.url);
  if (url.pathname === '/health') return { answer: health(settings) };
  if (!ROOM_PATH.test(url.pathname)) return { answer: new Response('Not found', { status: 404 }) };
  if (request.headers.get('Upgrade') !== 'websocket')
    return { answer: new Response('A room is joined by WebSocket', { status: 426 }) };
  if (!allowed(request.headers.get('Origin'), settings.PAGES))
    return { answer: new Response('Not a page of the game', { status: 403 }) };
  if (url.searchParams.get('v') !== String(PROTOCOL)) return { refuse: CLOSES.updated };
  const room = roomOf(request.url);
  if (room === null) return { refuse: CLOSES.unknownRoom };
  const counted = await settings.JOINS.limit({ key: addressKey(addressOf(request)) });
  return counted.success ? { room } : { refuse: CLOSES.crowded };
}
