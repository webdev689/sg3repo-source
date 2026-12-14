// The testspace's own thread, started by its page with the canvas to draw on: the game's thread served as the game's
// is, with the testspace in place of the game, and the paint panel's messages heard as the testspace's own. It asks
// for the graphics device at once and loads the testspace's code and the flight meanwhile.
import { serveThread } from '../game/thread.ts';
import { requestDevice } from '../gpu/start.ts';
import type { ToSpacePage } from '../platform/testspace.ts';
import { loadFlight } from '../rules/flight.ts';
import { SpaceLink } from './link.ts';

const link = new SpaceLink((message: ToSpacePage) => self.postMessage(message));
const code = Promise.all([import('./testspace.ts'), loadFlight()]).then(([{ runTestspace }, flight]) => ({
  runGame: (device: GPUDevice, canvas: OffscreenCanvas, platform: Parameters<typeof runTestspace>[2]) =>
    runTestspace(device, canvas, platform, link, flight),
}));
serveThread(
  self,
  requestDevice(navigator),
  code,
  () => {
    throw new Error('the testspace plays no room');
  },
  (message) => link.heard(message),
);
