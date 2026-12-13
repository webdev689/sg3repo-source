// The room a player plays alone, hosted by the same host as the rooms online, over a port whose other end the game's
// thread holds: the game speaks to it as to a room online, the same bytes, with no sign-in.

import type { Clock } from '../../../shared/rooms/clock.ts';
import { type Port, isClose, portSocket } from '../../../shared/rooms/portSocket.ts';
import { openRoomDoor } from '../../../shared/rooms/roomDoor.ts';
import { RoomHost, type SignIn } from '../../../shared/rooms/roomHost.ts';

/** A port the room hears on too. */
export interface RoomPort extends Port {
  addEventListener(type: 'message', listener: (event: { readonly data: unknown }) => void): void;
  start(): void;
}

/** Alone there is one player, and no ticket to ask about. */
const alone: SignIn = () => Promise.resolve({ account: 'alone' });

/** Hosts a room of the compiled `room-wasm` module over `port`, until the game leaves it or it fails. */
export function hostAlone(module: WebAssembly.Module, port: RoomPort, clock: Clock, failed: () => void): void {
  const host = new RoomHost(openRoomDoor(module), { clock, signIn: alone, failed });
  const socket = portSocket(port);
  host.open(socket, 'alone');
  port.addEventListener('message', ({ data }) => {
    if (!isClose(data)) return host.message(socket, data);
    host.closed(socket);
    port.close();
  });
  port.start();
}
