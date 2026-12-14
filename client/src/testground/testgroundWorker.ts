// The testground's own thread, started by its page with the canvas to draw on: the game's thread served as the game's
// is, with the testground in place of the game, and the panel's messages heard as the testground's own. It asks for
// the graphics device at once and loads the testground's code and the walker meanwhile. Alone, the testground's room
// runs on a thread this one starts, as the game's does.
import { serveThread } from '../game/thread.ts';
import { requestDevice } from '../gpu/start.ts';
import type { ToTestPage } from '../platform/testground.ts';
import { loadWalker } from '../rules/walker.ts';
import { TestLink } from './link.ts';

/** Starts the thread a room played alone runs on: named here, as only a thread's entry names another's. */
const startRoom = () => new Worker(new URL('../room/roomWorker.ts', import.meta.url), { type: 'module' });

const link = new TestLink((message: ToTestPage) => self.postMessage(message));
const code = Promise.all([import('./testground.ts'), loadWalker()]).then(([{ runTestground }, walker]) => ({
  runGame: (
    device: GPUDevice,
    canvas: OffscreenCanvas,
    platform: Parameters<typeof runTestground>[2],
    roomThread: Parameters<typeof runTestground>[3],
  ) => runTestground(device, canvas, platform, roomThread, link, walker),
}));
serveThread(self, requestDevice(navigator), code, startRoom, (message) => link.heard(message));
