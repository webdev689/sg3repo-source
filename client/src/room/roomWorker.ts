// The room a player plays alone, on a thread of its own: the game's thread starts this worker and hands it one end of
// a channel, which is the room's socket, and the file its store kept last (`soloRoom.ts`). It ticks itself, off the
// game's frames.

import { realClock } from '../../../shared/rooms/clock.ts';
import { CLOSES } from '../../../shared/rooms/closes.ts';
import { type RoomStart, hostAlone } from './soloRoom.ts';

const module = WebAssembly.compileStreaming(fetch(new URL('../../../generated/wasm/room.wasm', import.meta.url)));

addEventListener(
  'message',
  (event: MessageEvent<RoomStart>) => {
    const { port, saved } = event.data;
    // A room that fails closes the port as failed, and the game starts a new worker. One that never loads (its
    // WebAssembly missing, or from another build) closes it as not loaded, which another worker would not mend.
    module
      .then((compiled) => hostAlone(compiled, port, realClock, () => close(), saved))
      .catch((error: unknown) => {
        console.error('The room could not load:', error);
        port.postMessage(CLOSES.notLoaded);
        close();
      });
  },
  { once: true },
);
