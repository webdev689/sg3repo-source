// The game, once its thread has a device: the canvas configured, the renderer made and combat loaded together,
// the room joined, and the frames begun. Each frame plays the ticks its time adds up to, each with the controls held,
// and draws every body the room's link reports from above, north up, the view on the player's own. Loaded by the
// thread's entry while the device is asked for, so the two come at once.
import { realClock } from '../../../shared/rooms/clock.ts';
import { fitted, sizeCanvas } from '../gpu/canvasSize.ts';
import { FrameGuard } from '../gpu/frameGuard.ts';
import { GpuTimer } from '../gpu/gpuTimer.ts';
import { Renderer } from '../gpu/renderer.ts';
import { configureCanvas, watchDevice } from '../gpu/start.ts';
import { type RoomThread, dialFor } from '../net/channels.ts';
import { openRoomLink } from '../net/roomLink.ts';
import type { View } from '../platform/messages.ts';
import type { Platform } from '../platform/platform.ts';
import { loadCombat } from '../rules/combat.ts';
import { type Body, placeOf } from '../rules/walker.ts';
import { Camera, type Point } from './camera.ts';
import { HeldControls } from './controls.ts';
import { FixedStep } from './fixedStep.ts';
import { startFrames } from './frames.ts';
import { PLACEHOLDER_LOOK } from './look.ts';
import { PerfMeter } from './perfMeter.ts';

/** Where a body's feet are drawn from above: x east to the right, y south down, so north is up. */
function drawnAt(body: Body): Point {
  const { x, y } = placeOf(body);
  return { x, y: -y };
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
  const [renderer, combat] = await Promise.all([
    Renderer.create(device, navigator.gpu.getPreferredCanvasFormat(), PLACEHOLDER_LOOK),
    loadCombat(),
  ]);
  const said = { line: platform.say.bind(platform), outdated: platform.outdated.bind(platform) };
  const room = openRoomLink(dialFor(platform, startRoom), combat, said, realClock);
  addEventListener('online', () => room.networkBack());
  const meter = platform.perfShown
    ? new PerfMeter((perf) => platform.showPerf({ ...perf, link: room.measured }))
    : null;
  const timer = meter && GpuTimer.forDevice(device, (milliseconds) => meter.gpuTook(milliseconds));
  meter?.timeWith(timer);
  const [controls, steps, camera] = [new HeldControls(), new FixedStep(), new Camera()];
  let laidOut: View | null = null;
  let size = fitted(platform.view, device.limits.maxTextureDimension2D);
  let last: number | null = null;
  let bodies: Point[] = [];
  startFrames(
    {
      resize: () => {
        if (platform.view === laidOut) return;
        laidOut = platform.view;
        size = sizeCanvas(canvas, laidOut, device.limits.maxTextureDimension2D);
      },
      step: (now) => {
        controls.heard(platform.takeInput());
        const seconds = last === null ? 0 : (now - last) / 1000;
        last = now;
        for (let ticks = steps.advance(seconds); ticks > 0; ticks--) room.tick(controls.now(platform.pad));
        const { own, others } = room.drawn(seconds, steps.share);
        const centre = camera.follow(own && drawnAt(own), seconds);
        const drawn = [...others.values(), ...(own ? [own] : [])].map(drawnAt);
        bodies = drawn.map(({ x, y }) => ({ x: x - centre.x, y: y - centre.y }));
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
