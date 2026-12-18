// A room's socket over a MessagePort, for the room a player plays alone in a worker: the game's thread and the room
// trade the same bytes as over a WebSocket, a close as a small object, and each file the player's run saves, which the
// game's thread keeps in its own store.

import type { Close } from './closes.ts';
import type { Socket } from './roomHost.ts';

/** A file the player's run saved, its JSON, for the game's thread to keep. */
export interface Kept {
  readonly kept: string;
}

/** What a port carries: a message's bytes or a close, both ways, and a file the room kept, to the game's thread. */
export type PortFrame = ArrayBuffer | Close | Kept;

/** The little of a MessagePort a socket uses, as the browser's worker and Node both have it. */
export interface Port {
  postMessage(frame: PortFrame, transfer: ArrayBuffer[]): void;
  close(): void;
}

/** Whether a frame is a close: the side that sent it stops there. */
export function isClose(frame: unknown): frame is Close {
  return typeof frame === 'object' && frame !== null && 'code' in frame && 'reason' in frame;
}

/** Whether a frame is a file the room kept. */
export function isKept(frame: unknown): frame is Kept {
  return typeof frame === 'object' && frame !== null && 'kept' in frame && typeof frame.kept === 'string';
}

/** A room's socket that sends over `port`: each message's bytes copied once, and the copy moved across. */
export function portSocket(port: Port): Socket {
  return {
    send: (bytes) => {
      const frame = bytes.slice().buffer;
      port.postMessage(frame, [frame]);
    },
    close: (code, reason) => {
      port.postMessage({ code, reason }, []);
      port.close();
    },
  };
}
