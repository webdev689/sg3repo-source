import { fieldPace } from '../mission/fieldPace.ts';
import type { FrameGuard } from '../gpu/frameGuard.ts';

/** A frame's parts, run in order: the canvas sized to the page's latest view, first, so a step that fails each frame
 *  still leaves it drawn at the size it is shown; the game's step at the frame's time, milliseconds; what must go
 *  before the drawing (the frame's sound sent, so a slow draw does not hold it); and the drawing. `recover` runs before
 *  the drawing that follows one that failed, to put right what that one left half done. */
export interface FrameParts {
  resize(): void;
  step(now: number): void;
  beforeDraw(): void;
  recover(): void;
  draw(): void;
}

/** The most frames a second the battery saver draws. */
export const SAVER_FPS = 30;
/** How early, ms, a frame may come and still be drawn: a browser's frames wander a little off the screen's beat, and
 *  one a hair early must not wait a whole beat more. */
const EARLY_MS = 4;

/** What a frame's measure is told: as the frame begins, at its time, and as it ends. */
export interface FrameMeter {
  start(now: number): void;
  end(): void;
}

/** The GPU's queue, asked when the work handed it so far is done. */
export interface FrameQueue {
  onSubmittedWorkDone(): Promise<unknown>;
}

/**
 * Runs the game's frames as the browser offers them (`ask`, the thread's own `requestAnimationFrame`). Each part runs
 * under `guard`, so one that throws leaves the others, and the next frame, running. At most one frame waits on the
 * GPU while the next is drawn: a GPU that falls behind slows the frames rather than queueing work without end. At
 * most `most()` frames a second are drawn (every one where null), the battery saver's pace: a frame between is skipped
 * whole, and the rules step by the time that passed at the next one drawn.
 */
export function startFrames(
  parts: FrameParts,
  queue: FrameQueue,
  guard: FrameGuard,
  meter: FrameMeter | null,
  ask: (frame: (now: number) => void) => unknown,
  most: () => number | null = () => null,
): void {
  let inFlight: Promise<unknown> = Promise.resolve();
  let last = Number.NEGATIVE_INFINITY;
  let whole = true;
  const frame = (now: number): void => {
    const pace = most();
    if (pace !== null && now - last < 1000 / pace - EARLY_MS) return void ask(frame);
    last = now;
    fieldPace.sample(now, pace);
    meter?.start(now);
    guard.run(() => parts.resize());
    guard.run(() => parts.step(now));
    guard.run(() => parts.beforeDraw());
    if (!whole) guard.run(() => parts.recover());
    whole = guard.run(() => parts.draw());
    if (meter) guard.run(() => meter.end());
    const previous = inFlight;
    // A queue whose device is gone refuses: the device's loss says so itself, so here it only ends the wait.
    inFlight = queue.onSubmittedWorkDone().catch(() => undefined);
    void previous.then(() => ask(frame));
  };
  ask(frame);
}
