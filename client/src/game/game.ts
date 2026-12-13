// The game, once its thread has a device: the canvas configured, the renderer made, and the frames begun. Loaded by
// the thread's entry while the device is asked for, so the two come at once.
import { fitted } from '../gpu/canvasSize.ts';
import { FrameGuard } from '../gpu/frameGuard.ts';
import { GpuTimer } from '../gpu/gpuTimer.ts';
import { type Body, Renderer } from '../gpu/renderer.ts';
import { configureCanvas, watchDevice } from '../gpu/start.ts';
import type { View } from '../platform/messages.ts';
import type { Platform } from '../platform/platform.ts';
import { startFrames } from './frames.ts';
import { PerfMeter } from './perfMeter.ts';
import { newProbe, PLACEHOLDER_LOOK } from './probe.ts';

/** Starts the game on `device`, drawing into `canvas`, with what it has of the page in `platform`. Done once the
 *  first frame is asked for. */
export async function runGame(device: GPUDevice, canvas: OffscreenCanvas, platform: Platform): Promise<void> {
  watchDevice(device, { lost: (why) => platform.deviceLost(why), fault: (error) => platform.fault(error) });
  const context = configureCanvas(device, canvas);
  const renderer = await Renderer.create(device, navigator.gpu.getPreferredCanvasFormat(), PLACEHOLDER_LOOK);
  const bodies: Body[] = [newProbe()];
  const meter = platform.perfShown ? new PerfMeter((perf) => platform.showPerf(perf)) : null;
  const timer = meter && GpuTimer.forDevice(device, (milliseconds) => meter.gpuTook(milliseconds));
  meter?.timeWith(timer);
  let laidOut: View | null = null;
  let size = fitted(platform.view, device.limits.maxTextureDimension2D);
  startFrames(
    {
      step: () => {
        // The part that brings the room and prediction moves the probe by this input; until then it is let go.
        platform.takeInput();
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
