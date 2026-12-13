// The testground's own thread, started by its page with the canvas to draw on: the game's thread served as the game's
// is, with the testground in place of the game, and the panel's messages heard as the testground's own. It asks for
// the graphics device at once and loads the testground's code meanwhile.
import { TICK_HZ } from '../../../generated/messages/ts/layout.ts';
import { serveThread } from '../game/thread.ts';
import { requestDevice } from '../gpu/start.ts';
import type { ToTestPage } from '../platform/testground.ts';
import { TestLink } from './link.ts';
import { standInWalker } from './walking.ts';

const link = new TestLink((message: ToTestPage) => self.postMessage(message));
// The stand-in walks the flat only: the walker's own wrapper takes its place once it is in.
const code = import('./testground.ts').then(({ runTestground }) => ({
  runGame: (device: GPUDevice, canvas: OffscreenCanvas, platform: Parameters<typeof runTestground>[2]) =>
    runTestground(device, canvas, platform, link, standInWalker(1 / TICK_HZ)),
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
