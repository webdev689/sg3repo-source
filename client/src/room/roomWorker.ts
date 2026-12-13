// The room a player plays alone, on a thread of its own: the game's thread starts this worker and hands it one end of
// a channel, which is the room's socket (`soloRoom.ts`). It ticks itself, off the game's frames.

import { realClock } from '../../../shared/rooms/clock.ts';
import { CLOSES } from '../../../shared/rooms/closes.ts';
import { hostAlone } from './soloRoom.ts';

const module = WebAssembly.compileStreaming(fetch(new URL('../../../generated/wasm/room.wasm', import.meta.url)));

addEventListener(
  'message',
  (event: MessageEvent<MessagePort>) => {
    const port = event.data;
    // A room that fails, or never loads, closes the port as failed; the game starts a new worker.
    module
      .then((compiled) => hostAlone(compiled, port, realClock, () => close()))
      .catch(() => {
        port.postMessage(CLOSES.failed);
        close();
      });
  },
  { once: true },
);
