// The game's own thread, started by the page with the canvas to draw on. It asks for the graphics device at once and
// loads the game's code meanwhile, so neither waits on the other. Alone, the game's room runs on a thread this one
// starts.
import { requestDevice } from '../gpu/start.ts';
import type { DesktopAsk } from '../platform/desktop.ts';
import type { ToPage } from '../platform/messages.ts';
import { serveThread } from './thread.ts';

/** Starts the thread a room played alone runs on: named here, as only a thread's entry names another's. */
const startRoom = () => new Worker(new URL('../room/roomWorker.ts', import.meta.url), { type: 'module' });

/** Tells the desktop app, through the page, each step of the ask for the device. */
const tell = (ask: DesktopAsk) => self.postMessage({ kind: 'desktop', ask } satisfies ToPage);

serveThread(self, requestDevice(navigator, tell), import('./game.ts'), startRoom);
