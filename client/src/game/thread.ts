// The game's thread as the page talks to it: the game's start, when the page asks for it, everything else the page
// says, and whatever fails on the thread that nothing caught, which reaches the page as a fault, which the page shows.
import { GpuRefused } from '../gpu/start.ts';
import type { RoomThread } from '../net/channels.ts';
import { answer } from '../platform/call.ts';
import type { Start, Started, ToGame, ToPage } from '../platform/messages.ts';
import type { Line } from '../platform/words.ts';
import { CombatNotLoaded } from '../rules/combat.ts';
import type { runGame } from './game.ts';
import { described, PageLink } from './pageLink.ts';

/** The thread as it is served: its events, its way to the page, and its IndexedDB. */
export type Thread = Pick<DedicatedWorkerGlobalScope, 'addEventListener' | 'postMessage' | 'indexedDB'>;

/** The start refused with `why`, its cause logged for whoever reads the console. */
function refused(why: Line, error: unknown): Started {
  console.error(`The game did not start (${why}):`, described(error));
  return { kind: 'refused', why };
}

/**
 * Serves the game's thread `thread`: as the page asks, starts the game on `device` with its loaded `code`; alone, its
 * room runs on a thread `startRoom` starts. The device and the code are each awaited by the start, and marked handled
 * at once, so a refusal that comes before the page asks is not taken for a fault. A page with messages of its own
 * (the testground's) has them heard by `own` first, which answers whether it took one.
 */
export function serveThread(
  thread: Thread,
  device: Promise<GPUDevice>,
  code: Promise<{ readonly runGame: typeof runGame }>,
  startRoom: () => RoomThread,
  own: (message: { readonly kind: string }) => boolean = () => false,
): void {
  const send = (message: ToPage): void => thread.postMessage(message);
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
      error instanceof GpuRefused ? error.line : error instanceof CombatNotLoaded ? 'notLoaded' : 'notStarted';
    let gpu: GPUDevice;
    try {
      gpu = await device;
    } catch (error) {
      return refused(lineOf(error), error);
    }
    let game: Awaited<typeof code>;
    try {
      game = await code;
    } catch (error) {
      return refused('notLoaded', error);
    }
    try {
      await game.runGame(gpu, ask.canvas, link, startRoom);
    } catch (error) {
      return refused(lineOf(error), error);
    }
    return { kind: 'started' };
  };

  thread.addEventListener('message', (event: MessageEvent<ToGame>) => {
    const message = event.data;
    if (message.kind === 'ask') answer(message.id, () => start(message.ask), send);
    else if (!own(message)) link.heard(message);
  });
}
