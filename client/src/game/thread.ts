// The game's thread as the page talks to it: the game's start, when the page asks for it, everything else the page
// says, and whatever fails on the thread that nothing caught, which reaches the page as a fault, which the page shows.
import { GpuRefused } from '../gpu/start.ts';
import type { RoomThread } from '../net/channels.ts';
import { answer } from '../platform/call.ts';
import { ArtNotLoaded } from '../platform/fetchArt.ts';
import type { Start, Started, ToGame, ToPage } from '../platform/messages.ts';
import type { Line } from '../platform/words.ts';
import { MissionNotLoaded } from '../rules/mission.ts';
import type { preload } from './bootParts.ts';
import type { runGame } from './game.ts';
import { described, PageLink } from './pageLink.ts';

/** The thread as it is served: its events, its way to the page, and its IndexedDB. */
export type Thread = Pick<DedicatedWorkerGlobalScope, 'addEventListener' | 'postMessage' | 'indexedDB'>;

/** The game's code, as the thread loads it: `game.ts`. */
export type Code = { readonly runGame: typeof runGame; readonly preload: typeof preload };

/** The start refused with `why`, its cause logged for whoever reads the console. */
function refused(why: Line, error: unknown): Started {
  console.error(`The game did not start (${why}):`, described(error));
  return { kind: 'refused', why };
}

/**
 * Serves the game's thread `thread`: as the page asks, begins what the game boots with, and starts the game on
 * `device` with its loaded `code`; alone, its room runs on a thread `startRoom` starts. The device and the code are
 * each awaited by the start, and marked handled at once, so a refusal that comes before the page asks is not taken for
 * a fault.
 */
export function serveThread(
  thread: Thread,
  device: Promise<GPUDevice>,
  code: Promise<Code>,
  startRoom: () => RoomThread,
): void {
  const send = (message: ToPage): void => {
    if (message.kind !== 'inspection') return thread.postMessage(message);
    const transfer: Transferable[] = [];
    if (message.actor) transfer.push(message.actor.data.buffer);
    if (message.vessel) transfer.push(message.vessel);
    thread.postMessage(message, transfer);
  };
  const link = new PageLink(send, thread.indexedDB);
  void device.catch(() => undefined);
  void code.catch(() => undefined);

  // Each marked handled, as told here: an error left so would reach the page as well, as if the thread's script failed.
  thread.addEventListener('error', (event) => {
    event.preventDefault();
    link.fault(event.error ?? event.message);
  });
  thread.addEventListener('unhandledrejection', (event) => {
    event.preventDefault();
    link.fault(event.reason);
  });
  thread.addEventListener('messageerror', () => link.fault('a message from the page could not be read'));

  /** Starts the game on the page's canvas; refused with the line that says why where it cannot. */
  const start = async (ask: Start): Promise<Started> => {
    link.begin(ask);
    const lineOf = (error: unknown): Line =>
      error instanceof GpuRefused
        ? error.line
        : error instanceof MissionNotLoaded || error instanceof ArtNotLoaded
          ? 'notLoaded'
          : 'notStarted';
    let gpu: GPUDevice;
    try {
      gpu = await device;
    } catch (error) {
      return refused(lineOf(error), error);
    }
    let game: Code;
    try {
      game = await code;
    } catch (error) {
      return refused('notLoaded', error);
    }
    try {
      await game.runGame(gpu, ask.canvas, ask.overlay, ask.foreground, link, startRoom);
    } catch (error) {
      return refused(lineOf(error), error);
    }
    return { kind: 'started' };
  };

  thread.addEventListener('message', (event: MessageEvent<ToGame>) => {
    const message = event.data;
    if (message.kind === 'ask') answer(message.id, () => start(message.ask), send);
    // Code that does not load is the start's to refuse.
    else if (message.kind === 'preload')
      code.then(
        (game) => game.preload(message.comes),
        () => undefined,
      );
    else link.heard(message);
  });
}
