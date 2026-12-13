// The game's own thread, started by the page with the canvas to draw on. It asks for the graphics device at once and
// loads the game's code meanwhile, so neither waits on the other. Alone, the game's room runs on a thread this one
// starts.
import { requestDevice } from '../gpu/start.ts';
import { serveThread } from './thread.ts';

/** Starts the thread a room played alone runs on: named here, as only a thread's entry names another's. */
const startRoom = () => new Worker(new URL('../room/roomWorker.ts', import.meta.url), { type: 'module' });

serveThread(self, requestDevice(navigator), import('./game.ts'), startRoom);
