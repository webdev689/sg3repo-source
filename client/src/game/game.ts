// The game, once its thread has a device: the canvas configured, the renderer made and the rules loaded together, the
// room joined, and the frames begun. Each frame plays the ticks its time adds up to, each with the controls held, and
// draws every body the room's link reports, the view on the player's own probe. Loaded by the thread's entry while the
// device is asked for, so the two come at once.
import { realClock } from '../../../shared/rooms/clock.ts';
import { ROOM_NAMES } from '../../../shared/rooms/roomNames.ts';
import { fitted } from '../gpu/canvasSize.ts';
import { FrameGuard } from '../gpu/frameGuard.ts';
import { GpuTimer } from '../gpu/gpuTimer.ts';
import { type Body, Renderer } from '../gpu/renderer.ts';
import { configureCanvas, watchDevice } from '../gpu/start.ts';
import { AccountLink } from '../net/accounts.ts';
import { placeOf } from '../net/address.ts';
import { type Dial, type RoomThread, dialAlone, dialOnline } from '../net/channels.ts';
import { openRoomLink } from '../net/roomLink.ts';
import type { View } from '../platform/messages.ts';
import type { Platform } from '../platform/platform.ts';
import { loadRules } from '../rules/rules.ts';
import { Camera } from './camera.ts';
import { HeldControls } from './controls.ts';
import { FixedStep } from './fixedStep.ts';
import { startFrames } from './frames.ts';
import { PerfMeter } from './perfMeter.ts';
import { PLACEHOLDER_LOOK } from './probe.ts';

/** How the game reaches its room, as the page's address chooses: online, signed in by the accounts there, or alone,
 *  in a room on a thread `startRoom` starts. The game joins the first room there is. */
function dialFor(platform: Platform, startRoom: () => RoomThread): Dial {
  const place = placeOf(platform.search);
  if (place.kind === 'alone') return dialAlone(startRoom);
  return dialOnline(place.rooms, ROOM_NAMES[0], new AccountLink(place.accounts, platform.store));
}

/** Starts the game on `device`, drawing into `canvas`, with what it has of the page in `platform`; alone, its room
 *  runs on a thread `startRoom` starts. Done once the first frame is asked for. */
export async function runGame(
  device: GPUDevice,
  canvas: OffscreenCanvas,
  platform: Platform,
  startRoom: () => RoomThread,
): Promise<void> {
  watchDevice(device, { lost: (why) => platform.deviceLost(why), fault: (error) => platform.fault(error) });
  const context = configureCanvas(device, canvas);
  const [renderer, rules] = await Promise.all([
    Renderer.create(device, navigator.gpu.getPreferredCanvasFormat(), PLACEHOLDER_LOOK),
    loadRules(),
  ]);
  const said = { line: platform.say.bind(platform), outdated: platform.outdated.bind(platform) };
  const room = openRoomLink(dialFor(platform, startRoom), rules, said, realClock);
  const meter = platform.perfShown
    ? new PerfMeter((perf) => platform.showPerf({ ...perf, link: room.measured }))
    : null;
  const timer = meter && GpuTimer.forDevice(device, (milliseconds) => meter.gpuTook(milliseconds));
  meter?.timeWith(timer);
  const [controls, steps, camera] = [new HeldControls(), new FixedStep(), new Camera()];
  let laidOut: View | null = null;
  let size = fitted(platform.view, device.limits.maxTextureDimension2D);
  let last: number | null = null;
  let bodies: Body[] = [];
  startFrames(
    {
      step: (now) => {
        controls.heard(platform.takeInput());
        const seconds = last === null ? 0 : (now - last) / 1000;
        last = now;
        for (let ticks = steps.advance(seconds); ticks > 0; ticks--) room.tick(controls.now(platform.pad));
        const { own, others } = room.drawn(seconds, steps.share);
        const centre = camera.follow(own, seconds);
        bodies = [...others, ...(own ? [own] : [])].map(({ x, y }) => ({ x: x - centre.x, y: y - centre.y }));
        if (platform.view === laidOut) return;
        laidOut = platform.view;
        size = fitted(laidOut, device.limits.maxTextureDimension2D);
        if (canvas.width !== size.width || canvas.height !== size.height)
          [canvas.width, canvas.height] = [size.width, size.height];
      },
      beforeDraw: () => platform.sound.flush(),
      draw: () => renderer.draw(context.getCurrentTexture(), bodies, size, timer?.writes()),
    },
    device.queue,
    new FrameGuard((error) => platform.fault(error)),
    meter,
    requestAnimationFrame,
  );
}
