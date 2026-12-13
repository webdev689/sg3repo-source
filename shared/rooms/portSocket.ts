// A room's socket over a MessagePort, for the room a player plays alone in a worker: the game's thread and the room
// trade the same bytes as over a WebSocket, and a close as a small object.

import type { Close } from './closes.ts';
import type { Socket } from './roomHost.ts';

/** What a port carries both ways: a message's bytes, or a close. */
export type PortFrame = ArrayBuffer | Close;

/** The little of a MessagePort a socket uses, as the browser's worker and Node both have it. */
export interface Port {
  postMessage(frame: PortFrame, transfer: ArrayBuffer[]): void;
  close(): void;
}

/** Whether a frame is a close: the side that sent it stops there. */
export function isClose(frame: unknown): frame is Close {
  return typeof frame === 'object' && frame !== null && 'code' in frame && 'reason' in frame;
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
