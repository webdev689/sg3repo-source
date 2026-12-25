// What the rooms' Worker decides before any room's object is reached, so a request no room would take costs no object
// and no WebAssembly: its health, and each join it turns away.

import { PROTOCOL } from '../../generated/messages/ts/version.ts';
import { CLOSES, type Close } from '../../shared/rooms/closes.ts';
import { COURT, missionRoom, runRoom, soloRoom, vesselRoom } from '../../shared/rooms/roomNames.ts';
import { addressKey, addressOf, networkKey } from '../accounts/address.ts';
import type { Counter } from '../accounts/limits.ts';
import { pageAllowed } from '../accounts/pages.ts';

/** The Worker's settings this reads. */
export interface FrontSettings {
  /** The page origins allowed to join, apart by spaces; none set allows only the loopback address's. */
  readonly PAGES: string;
  /** The commit a deploy came from; empty here. */
  readonly COMMIT: string;
  /** What the rooms are built of (`build.ts`), by which a later deploy leaves them up; empty here. */
  readonly BUILD: string;
  /** Cloudflare's count of joins by address, kept before any room's object is reached. */
  readonly JOINS: Counter;
  /** Cloudflare's count of joins by network, kept after the count by address allows one. */
  readonly NETWORK_JOINS: Counter;
}

/** An answer of its own, a join turned away with a close the page reads, or the room a join goes to. */
export type Front = { readonly answer: Response } | { readonly refuse: Close } | { readonly room: string };

const ROOM_PATH = /^\/room\/([^/]+)$/;

/** A player's own two rooms, named after their account, or their Company's vessel or its mission, named after it: a
 *  ticket for any is given to them alone. */
const KINDS = [runRoom(''), soloRoom(''), vesselRoom(''), missionRoom('')].join('|');
const OWN_ROOM = new RegExp(`^(${KINDS})([0-9a-f]{8}(-[0-9a-f]{4}){3}-[0-9a-f]{12})$`);

/** The room a request asks to join, by its address, `/room/<name>`, if it is one that exists. */
export function roomOf(url: string): string | null {
  const name = ROOM_PATH.exec(new URL(url).pathname)?.[1];
  return name !== undefined && (name === COURT || OWN_ROOM.test(name)) ? name : null;
}

/** The Company whose vessel, or whose mission, the room `name` is, or null for any other room. */
export function companyIn(name: string): { readonly company: string; readonly place: 'vessel' | 'mission' } | null {
  const [, kind, company] = OWN_ROOM.exec(name) ?? [];
  if (company === undefined || kind === runRoom('') || kind === soloRoom('')) return null;
  return { company, place: kind === vesselRoom('') ? 'vessel' : 'mission' };
}

/** The account whose own missions the room `name` runs, or null for any other room. */
export function soloIn(name: string): string | null {
  const [, kind, account] = OWN_ROOM.exec(name) ?? [];
  return kind === soloRoom('') ? account! : null;
}

/** What a copy of the city with no place for the player answers, for the next to be asked. */
export const COPY_FULL = 503;
/** The most copies of the city there are: 32 hold 512 commanders.
 *  shortcut: a join asks each full copy in turn, so past a few dozen copies one object should count their places. */
const COPIES_MOST = 32;

/** A join of the city by its address: the copy its ticket was given for, where friends are, if it names one (`copy`),
 *  and whether the player's own place is kept there (`back`). A page that lies is only sent elsewhere first. */
export function copyAsked(url: string): { readonly copy: number; readonly back: boolean } {
  const { searchParams } = new URL(url);
  return { copy: Number(searchParams.get('copy')), back: searchParams.has('back') };
}

/** The answer to a join of the city: from the copy its address names, else from the first with a place, so commanders
 *  meet rather than spread out; null when none has one. A copy that fails is passed over, so one that is down does not
 *  close the city. Each copy is asked with its own number in the address, and with `back` only the one named. */
export async function joinCopy(
  request: Request,
  ask: (copy: string, request: Request) => Promise<Response>,
): Promise<Response | null> {
  const named = copyAsked(request.url).copy;
  const all = Array.from({ length: COPIES_MOST }, (_none, index) => index + 1);
  for (const copy of [...all.filter((each) => each === named), ...all.filter((each) => each !== named)]) {
    const url = new URL(request.url);
    url.searchParams.set('copy', String(copy));
    if (copy !== named) url.searchParams.delete('back');
    const answer = await ask(`${COURT}-${copy}`, new Request(url, request)).catch((error: unknown) => {
      console.error('A copy of the city did not answer:', error);
      return null;
    });
    if (answer && answer.status !== COPY_FULL) return answer;
  }
  return null;
}

function health(settings: FrontSettings): Response {
  return Response.json(
    { ok: true, commit: settings.COMMIT, build: settings.BUILD, protocol: PROTOCOL },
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
  // Joins of the places players share are counted apart, so a home whose pages keep asking for them still joins its own
  // stories.
  const apart = room === COURT || companyIn(room) ? `${COURT} ` : '';
  const counted =
    (await settings.JOINS.limit({ key: apart + addressKey(address) })).success &&
    (await settings.NETWORK_JOINS.limit({ key: apart + networkKey(address) })).success;
  return counted ? { room } : { refuse: CLOSES.crowded };
}
