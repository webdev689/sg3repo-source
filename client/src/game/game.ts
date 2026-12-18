// The game, once its thread has a device: the canvas configured, the renderer made and the mission loaded together,
// the room joined, and the frames begun. Each frame plays the ticks its time adds up to, the mission's run stepped and
// its fingerprint handed to the room's link, and draws nothing yet. Loaded by the thread's entry while the device is
// asked for, so the two come at once.
import { realClock } from '../../../shared/rooms/clock.ts';
import { fitted, sizeCanvas } from '../gpu/canvasSize.ts';
import { FrameGuard } from '../gpu/frameGuard.ts';
import { GpuTimer } from '../gpu/gpuTimer.ts';
import { Renderer } from '../gpu/renderer.ts';
import { configureCanvas, watchDevice } from '../gpu/start.ts';
import { type RoomThread, dialFor } from '../net/channels.ts';
import { openMissionLink } from '../net/missionLink.ts';
import type { View } from '../platform/messages.ts';
import type { Platform } from '../platform/platform.ts';
import { type MissionOptions, loadMission } from '../rules/mission.ts';
import { FixedStep } from './fixedStep.ts';
import { startFrames } from './frames.ts';
import { PLACEHOLDER_LOOK } from './look.ts';
import { PerfMeter } from './perfMeter.ts';

/** The settings the run starts with, until the page offers them. */
const OPTIONS: MissionOptions = { assist: false, story: false, steady: false };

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
  const [renderer, mission] = await Promise.all([
    Renderer.create(device, navigator.gpu.getPreferredCanvasFormat(), PLACEHOLDER_LOOK),
    loadMission(),
  ]);
  const said = { line: platform.say.bind(platform), outdated: platform.outdated.bind(platform) };
  const room = openMissionLink(dialFor(platform, startRoom), OPTIONS, said, realClock);
  room.onStart(({ saved, seed }) => mission.make(saved === null ? null : JSON.parse(saved), OPTIONS, seed));
  addEventListener('online', () => room.networkBack());
  const meter = platform.perfShown
    ? new PerfMeter((perf) => platform.showPerf({ ...perf, link: room.measured }))
    : null;
  const timer = meter && GpuTimer.forDevice(device, (milliseconds) => meter.gpuTook(milliseconds));
  meter?.timeWith(timer);
  const steps = new FixedStep();
  let laidOut: View | null = null;
  let size = fitted(platform.view, device.limits.maxTextureDimension2D);
  let last: number | null = null;
  startFrames(
    {
      resize: () => {
        if (platform.view === laidOut) return;
        laidOut = platform.view;
        size = sizeCanvas(canvas, laidOut, device.limits.maxTextureDimension2D);
      },
      step: (now) => {
        platform.takeInput();
        const seconds = last === null ? 0 : (now - last) / 1000;
        last = now;
        for (let ticks = steps.advance(seconds); ticks > 0; ticks--) {
          if (mission.state() !== null) mission.tick({});
          mission.events();
          room.ticked({}, mission.fingerprint());
        }
      },
      beforeDraw: () => platform.sound.flush(),
      draw: () => renderer.draw(context.getCurrentTexture(), [], size, timer?.writes()),
    },
    device.queue,
    new FrameGuard((error) => platform.fault(error)),
    meter,
    requestAnimationFrame,
  );
}
