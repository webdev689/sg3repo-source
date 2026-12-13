// The game's own thread, started by the page with the canvas to draw on. It asks for the graphics device at once and
// loads the game's code meanwhile, so neither waits on the other. Whatever fails here that nothing catches reaches
// the page as a fault, which the page shows. Alone, the game's room runs on a thread this one starts.
import { GpuRefused, requestDevice } from '../gpu/start.ts';
import { answer } from '../platform/call.ts';
import type { Start, Started, ToGame, ToPage } from '../platform/messages.ts';
import type { Line } from '../platform/words.ts';
import { described, PageLink } from './pageLink.ts';

const send = (message: ToPage): void => postMessage(message);
const link = new PageLink(send, self.indexedDB);

/** Starts the thread a room played alone runs on: named here, as only a thread's entry names another's. */
const startRoom = () => new Worker(new URL('../room/roomWorker.ts', import.meta.url), { type: 'module' });

const device = requestDevice(navigator);
const code = import('./game.ts');
// Each is awaited by the start; marked handled now, so a refusal that comes first is not taken for a fault.
void device.catch(() => undefined);
void code.catch(() => undefined);

addEventListener('error', (event) => {
  event.preventDefault();
  link.fault(event.error ?? event.message);
});
addEventListener('unhandledrejection', (event) => {
  event.preventDefault();
  link.fault(event.reason);
});
addEventListener('messageerror', () => link.fault('a message from the page could not be read'));

addEventListener('message', (event: MessageEvent<ToGame>) => {
  const message = event.data;
  if (message.kind === 'ask') answer(message.id, () => start(message.ask), send);
  else link.heard(message);
});

/** The start refused with `why`, its cause logged for whoever reads the console. */
function refused(why: Line, error: unknown): Started {
  console.error(`The game did not start (${why}):`, described(error));
  return { kind: 'refused', why };
}

/** Starts the game on the page's canvas; refused with the line that says why where it cannot. */
async function start(ask: Start): Promise<Started> {
  link.begin(ask);
  const lineOf = (error: unknown): Line => (error instanceof GpuRefused ? error.line : 'notStarted');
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
}
