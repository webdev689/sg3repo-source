// A room hosted for the tests: the real room's WebAssembly, a clock stepped by hand, and pages that join it.

import { setImmediate } from 'node:timers/promises';
import { HandClock } from './clockForTests.ts';
import { PageSocket, helloBytes } from './pageForTests.ts';
import { type RoomDoor, openRoomDoor } from './roomDoor.ts';
import { PLACEHOLDER_AWAY_MS, RoomHost, type SignIn } from './roomHost.ts';
import { ROOM_WASM } from './roomWasmForTests.ts';

/** Each ticket signs in as the account it spells. */
const asSpelled: SignIn = (ticket) => Promise.resolve({ account: ticket });

/** A host over a room of its own, as online, the times it asked to start over, and its clock. */
export function hosted(signIn: SignIn = asSpelled, door: RoomDoor = openRoomDoor(ROOM_WASM)) {
  const clock = new HandClock();
  const restarts = { count: 0 };
  const failed = () => (restarts.count += 1);
  const host = new RoomHost(door, { clock, signIn, failed, awayMs: PLACEHOLDER_AWAY_MS });
  return { host, clock, restarts };
}

/** Lets what the host awaits (a sign-in) answer. */
export const settled = (): Promise<void> => setImmediate();

let tickets = 0;

/** How long a join may wait for its sign-in: the accounts' redeem hashes off the event loop, so a busy machine takes
 *  more turns of it, not more time. */
const SIGN_IN_WAIT_MS = 2000;

/** A page that opened a socket from `address` and said hello with `ticket` (a new account's by default), once the
 *  host has welcomed it or closed it, or has said nothing for `SIGN_IN_WAIT_MS`. */
export async function joined(host: RoomHost, address = '203.0.113.9', ticket = `account-${++tickets}`) {
  const page = new PageSocket();
  host.open(page, address);
  host.message(page, helloBytes(ticket));
  const until = performance.now() + SIGN_IN_WAIT_MS;
  while (page.received.length === 0 && page.closed === null && performance.now() < until) await settled();
  return page;
}

/** What a page's channel hears from the room, as the game's channels hand it on. */
export interface Hearing {
  message(bytes: Uint8Array): void;
  closed(code: number, reason: string): void;
}

/** A page's channel into `host`, as the game opens one: it says `hello` at once, and hears what the room sends and how
 *  it closes the socket. Closing it is the page leaving. */
export function channelInto(host: RoomHost, heard: Hearing, hello: Uint8Array, address = '203.0.113.9') {
  const socket = { send: (bytes: Uint8Array) => heard.message(bytes.slice()), close: heard.closed.bind(heard) };
  host.open(socket, address);
  host.message(socket, hello);
  return { send: (bytes: Uint8Array) => host.message(socket, bytes.slice()), close: () => host.closed(socket) };
}
