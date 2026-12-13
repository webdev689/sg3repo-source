// What the game's frames cost, measured as they run, for the readout the page's address asks for with `?perf`: the
// time between frames and its worst, the game's own work in each, and the GPU's where the device has a clock
// (`GpuTimer`). Without `?perf` no meter is made, and nothing is measured or sent.
import type { PerfSaid } from '../platform/messages.ts';
import type { FrameMeter } from './frames.ts';

/** Frames each readout is averaged over: about 2 s at 60 frames a second. */
export const PERF_EVERY = 120;
/** A gap between frames longer than this is a pause (the page hidden, the thread stopped in a debugger), not a frame,
 *  and is left out. */
const PAUSE_MS = 1000;

/** The GPU's clock as the meter uses it: a frame's passes timed between `start` and `finish`. */
export interface FrameTimer {
  start(): void;
  finish(): void;
}

export class PerfMeter implements FrameMeter {
  private readonly show: (perf: PerfSaid) => void;
  private readonly clock: () => number;
  private timer: FrameTimer | null = null;
  private last: number | null = null;
  private interval = 0;
  private began = 0;
  private frames = 0;
  private frameMs = 0;
  private worstMs = 0;
  private cpuMs = 0;
  private gpuFrames = 0;
  private gpuMs = 0;

  /** A meter handing `show` each readout; `clock` is the thread's `performance.now()`. */
  constructor(show: (perf: PerfSaid) => void, clock: () => number = () => performance.now()) {
    [this.show, this.clock] = [show, clock];
  }

  /** Times the GPU's work with `timer`, which hands back each timed frame's milliseconds to `gpuTook`. */
  timeWith(timer: FrameTimer | null): void {
    this.timer = timer;
  }

  /** A frame's GPU milliseconds, as they come back. */
  gpuTook(milliseconds: number): void {
    this.gpuFrames++;
    this.gpuMs += milliseconds;
  }

  start(now: number): void {
    this.interval = this.last === null ? 0 : now - this.last;
    this.last = now;
    this.began = this.clock();
    this.timer?.start();
  }

  end(): void {
    this.timer?.finish();
    if (this.interval <= 0 || this.interval > PAUSE_MS) return;
    this.frames++;
    this.frameMs += this.interval;
    this.worstMs = Math.max(this.worstMs, this.interval);
    this.cpuMs += this.clock() - this.began;
    if (this.frames < PERF_EVERY) return;
    this.show({
      frameMs: this.frameMs / this.frames,
      worstMs: this.worstMs,
      cpuMs: this.cpuMs / this.frames,
      gpuMs: this.timer && this.gpuFrames > 0 ? this.gpuMs / this.gpuFrames : null,
    });
    [this.frames, this.frameMs, this.worstMs, this.cpuMs, this.gpuFrames, this.gpuMs] = [0, 0, 0, 0, 0, 0];
  }
}
