// The testspace's own thread, started by its page with the canvas to draw on: the game's thread served as the game's
// is, with the testspace in place of the game, and the paint panel's messages heard as the testspace's own. It asks
// for the graphics device at once and loads the testspace's code and the flight meanwhile. Alone, the testspace's room
// runs on a thread this one starts, as the game's does.
import { serveThread } from '../game/thread.ts';
import { requestDevice } from '../gpu/start.ts';
import type { ToSpacePage } from '../platform/testspace.ts';
import { loadFlight } from '../rules/flight.ts';
import { SpaceLink } from './link.ts';

/** Starts the thread a room played alone runs on: named here, as only a thread's entry names another's. */
const startRoom = () => new Worker(new URL('../room/roomWorker.ts', import.meta.url), { type: 'module' });

const link = new SpaceLink((message: ToSpacePage) => self.postMessage(message));
const code = Promise.all([import('./testspace.ts'), loadFlight()]).then(([{ runTestspace }, flight]) => ({
  runGame: (
    device: GPUDevice,
    canvas: OffscreenCanvas,
    platform: Parameters<typeof runTestspace>[2],
    roomThread: Parameters<typeof runTestspace>[3],
  ) => runTestspace(device, canvas, platform, roomThread, link, flight),
}));
serveThread(self, requestDevice(navigator), code, startRoom, (message) => link.heard(message));
