// The testground's own thread, started by its page with the canvas to draw on: the game's thread served as the game's
// is, with the testground in place of the game, and the panel's messages heard as the testground's own. It asks for
// the graphics device at once and loads the testground's code and the walker meanwhile.
import { serveThread } from '../game/thread.ts';
import { requestDevice } from '../gpu/start.ts';
import type { ToTestPage } from '../platform/testground.ts';
import { loadWalker } from '../rules/walker.ts';
import { TestLink } from './link.ts';

const link = new TestLink((message: ToTestPage) => self.postMessage(message));
const code = Promise.all([import('./testground.ts'), loadWalker()]).then(([{ runTestground }, walker]) => ({
  runGame: (device: GPUDevice, canvas: OffscreenCanvas, platform: Parameters<typeof runTestground>[2]) =>
    runTestground(device, canvas, platform, link, walker),
}));
serveThread(
  self,
  requestDevice(navigator),
  code,
  () => {
    throw new Error('the testground plays no room');
  },
  (message) => link.heard(message),
);
