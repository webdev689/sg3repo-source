// The room a player plays alone, hosted by the same host as the rooms online, over a port whose other end the game's
// thread holds: the game speaks to it as to a room online, the same bytes, with no sign-in. The file the run resumes
// is the one the game's thread handed in, from its own store, and each file the run saves goes back over the port for
// the game's thread to keep there.

import type { Clock } from '../../../shared/rooms/clock.ts';
import { type Port, isClose, portSocket } from '../../../shared/rooms/portSocket.ts';
import { openRoomDoor } from '../../../shared/rooms/roomDoor.ts';
import { RoomHost, type Saves, type SignIn } from '../../../shared/rooms/roomHost.ts';

/** A port the room hears on too. */
export interface RoomPort extends Port {
  addEventListener(type: 'message', listener: (event: { readonly data: unknown }) => void): void;
  start(): void;
}

/** What the game's thread hands the room's thread as it starts it: the room's end of the port, and the file the game
 *  kept last (its JSON), or null for none. */
export interface RoomStart {
  readonly port: MessagePort;
  readonly saved: string | null;
}

/** Alone there is one player, and no ticket to ask about. The game's thread hands in the file of the slot it plays and
 *  keeps what comes back there, so the slot is the first here whichever it is. */
const alone: SignIn = () => Promise.resolve({ account: 'alone', slot: 0 });

/** Hosts a room of the compiled `room-wasm` module over `port`, its player's run made from `saved`, until the game
 *  leaves it or it fails. */
export function hostAlone(
  module: WebAssembly.Module,
  port: RoomPort,
  clock: Clock,
  failed: () => void,
  saved: string | null,
): void {
  let newest = saved;
  const saves: Saves = {
    load: () => Promise.resolve(newest),
    keep: (_commander, file) => {
      newest = file;
      port.postMessage({ kept: file }, []);
      return Promise.resolve(true);
    },
  };
  const host = new RoomHost(openRoomDoor(module), { clock, signIn: alone, saves, failed });
  const socket = portSocket(port);
  host.open(socket, 'alone');
  port.addEventListener('message', ({ data }) => {
    if (!isClose(data)) return host.message(socket, data);
    host.closed(socket);
    port.close();
  });
  port.start();
}
