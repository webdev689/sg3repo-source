// The two ways the game reaches its room, which carry the same bytes: a WebSocket to the rooms online, and a channel
// to a room on a thread of its own when the game plays alone. Each is opened by a dial, which says hello on it.

import { PROTOCOL } from '../../../generated/messages/ts/version.ts';
import { CLOSES } from '../../../shared/rooms/closes.ts';
import { isClose, portSocket } from '../../../shared/rooms/portSocket.ts';
import { ROOM_NAMES } from '../../../shared/rooms/roomNames.ts';
import type { Platform } from '../platform/platform.ts';
import type { Line } from '../platform/words.ts';
import { AccountLink, NotReached, SignInDown, TooManyNewPlayers, TooManyTries } from './accounts.ts';
import { placeOf } from './address.ts';
import { helloBytes } from './wire.ts';

/** What a channel hears: a message's bytes, and its close, once. */
export interface Heard {
  message(bytes: Uint8Array): void;
  closed(code: number, reason: string): void;
}

/** A channel to the room, as the game uses it: what it sends, and letting it go, after which it hears nothing. */
export interface Channel {
  send(bytes: Uint8Array<ArrayBuffer>): void;
  close(): void;
}

/** Opens a channel to the room and says hello on it. Fails with `Unreached` when it cannot. */
export interface Dial {
  (heard: Heard): Promise<Channel>;
  /** The room is online, where a join spends a ticket and takes the room from the player's other tabs. */
  readonly online?: boolean;
}

/** A dial that failed, with the line that says why, and how long to wait at least before the next (0: no more than
 *  the connection's own wait). */
export class Unreached extends Error {
  readonly line: Line;
  readonly waitMs: number;

  constructor(line: Line, waitMs = 0) {
    super(`the room was not reached: ${line}`);
    [this.line, this.waitMs] = [line, waitMs];
  }
}

/** A dial to the room `room` at the rooms `rooms` (an origin), signed in by `accounts`: each join takes a new ticket,
 *  and the socket's address names this build's protocol, which the rooms turn away when it is not theirs. The player
 *  joins in a ship when `flies`. */
export function dialOnline(
  rooms: string,
  room: string,
  accounts: AccountLink,
  open: (url: string) => WebSocket = (url) => new WebSocket(url),
  flies = false,
): Dial {
  const dial: Dial = async (heard) => {
    const ticket = await accounts.ticket(room).catch((error: unknown) => {
      if (error instanceof TooManyNewPlayers) throw new Unreached('tooManyNewPlayers', error.waitMs);
      if (error instanceof TooManyTries) throw new Unreached('tooManyTries', error.waitMs);
      if (error instanceof NotReached) throw new Unreached('rejoining');
      throw error instanceof SignInDown ? new Unreached('signInDown') : error;
    });
    const socket = open(`${rooms}/room/${encodeURIComponent(room)}?v=${PROTOCOL}`);
    socket.binaryType = 'arraybuffer';
    let closed = false;
    socket.addEventListener('open', () => socket.send(helloBytes(ticket, flies)));
    socket.addEventListener('message', (event: MessageEvent<unknown>) => {
      if (!closed && event.data instanceof ArrayBuffer) heard.message(new Uint8Array(event.data));
    });
    socket.addEventListener('close', (event) => {
      if (!closed) heard.closed(event.code, event.reason);
      closed = true;
    });
    return {
      send: (bytes) => socket.send(bytes),
      close: () => {
        closed = true;
        socket.close(CLOSES.left.code);
      },
    };
  };
  return Object.assign(dial, { online: true });
}

/** The room's thread, as the game starts it. */
export interface RoomThread {
  postMessage(message: unknown, transfer: Transferable[]): void;
  terminate(): void;
  addEventListener(type: 'error', listener: (event: Event) => void): void;
}

/** A dial to a room alone: each join starts a new room's thread (`startRoom`) and hands it one end of a channel, which
 *  is the room's socket. A thread whose script does not load is a room that did not load; one that fails while
 *  running, a room that failed. */
export function dialAlone(startRoom: () => RoomThread, flies = false): Dial {
  return (heard) => {
    const thread = startRoom();
    const { port1: port, port2: theirs } = new MessageChannel();
    let closed = false;
    const close = (): void => {
      closed = true;
      port.close();
      thread.terminate();
    };
    const lost = (code: number, reason: string): void => {
      if (closed) return;
      close();
      heard.closed(code, reason);
    };
    port.addEventListener('message', ({ data }: MessageEvent<unknown>) => {
      if (isClose(data)) lost(data.code, data.reason);
      else if (!closed && data instanceof ArrayBuffer) heard.message(new Uint8Array(data));
    });
    // Marked handled, or it would reach the game's thread as well, as a fault. A script that did not load fires a
    // plain error event; an error uncaught while running, an ErrorEvent, which carries it.
    thread.addEventListener('error', (event) => {
      event.preventDefault();
      const ran = 'error' in event;
      console.error('The room alone failed:', ran ? event.error : 'its script did not load');
      const close = ran ? CLOSES.failed : CLOSES.notLoaded;
      lost(close.code, close.reason);
    });
    port.start();
    thread.postMessage(theirs, [theirs]);
    const socket = portSocket(port);
    socket.send(helloBytes('', flies));
    return Promise.resolve({ send: (bytes) => socket.send(bytes), close });
  };
}

/** How the game reaches its room, as the page's address chooses: online, signed in by the accounts there, or alone,
 *  in a room on a thread `startRoom` starts. The game joins the first room there is, in a ship when `flies`. */
export function dialFor(
  platform: Pick<Platform, 'search' | 'store'>,
  startRoom: () => RoomThread,
  flies = false,
): Dial {
  const place = placeOf(platform.search);
  if (place.kind === 'alone') return dialAlone(startRoom, flies);
  const accounts = new AccountLink(place.accounts, platform.store);
  return dialOnline(place.rooms, ROOM_NAMES[0], accounts, undefined, flies);
}
