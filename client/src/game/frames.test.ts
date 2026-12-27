import assert from 'node:assert/strict';
import { test } from 'node:test';
import { FrameGuard } from '../gpu/frameGuard.ts';
import { type FrameParts, startFrames } from './frames.ts';

/** The browser's frames, offered when the test says, and a GPU queue whose work is done when the test says. */
function frameSource() {
  const asked: ((now: number) => void)[] = [];
  const working: (() => void)[] = [];
  const queue = { onSubmittedWorkDone: () => new Promise<unknown>((done) => working.push(() => done(undefined))) };
  const offer = (now: number) => {
    const next = asked.shift();
    assert.ok(next, 'a frame was asked for');
    next(now);
  };
  const settled = () => new Promise((resolve) => setTimeout(resolve, 0));
  return { asked, working, queue, offer, settled, ask: (frame: (now: number) => void) => asked.push(frame) };
}

/** Frame parts that record their order. */
function partsRecording(said: string[], failing: Partial<Record<keyof FrameParts, boolean>> = {}): FrameParts {
  const part = (name: keyof FrameParts) => () => {
    said.push(name);
    if (failing[name]) throw new Error(`${name} failed`);
  };
  return {
    resize: part('resize'),
    step: part('step'),
    beforeDraw: part('beforeDraw'),
    recover: part('recover'),
    draw: part('draw'),
  };
}

test("each frame sizes the canvas, steps, sends what goes before the drawing, then draws, at the browser's time", () => {
  const { offer, queue, ask } = frameSource();
  const said: string[] = [];
  const parts = partsRecording(said);
  startFrames({ ...parts, step: (now) => said.push(`step ${now}`) }, queue, new FrameGuard(() => undefined), null, ask);
  offer(16);
  assert.deepEqual(said, ['resize', 'step 16', 'beforeDraw', 'draw']);
});

test('at most one frame waits on the GPU: the next is asked for only once the frame before it is done', async () => {
  const { asked, working, offer, settled, queue, ask } = frameSource();
  startFrames(partsRecording([]), queue, new FrameGuard(() => undefined), null, ask);
  offer(0);
  await settled();
  assert.equal(asked.length, 1, 'the first frame has none before it to wait on');
  offer(16);
  await settled();
  assert.equal(asked.length, 0, 'the second waits on the first');
  working.shift()?.();
  await settled();
  assert.equal(asked.length, 1, 'asked once the first is done');
});

test('a part that throws leaves the other parts, and the frames, running', async () => {
  const { asked, working, offer, settled, queue, ask } = frameSource();
  const said: string[] = [];
  const reported: unknown[] = [];
  startFrames(partsRecording(said, { step: true }), queue, new FrameGuard((error) => reported.push(error)), null, ask);
  offer(0);
  await settled();
  offer(16);
  working.shift()?.();
  await settled();
  assert.deepEqual(said, ['resize', 'step', 'beforeDraw', 'draw', 'resize', 'step', 'beforeDraw', 'draw']);
  assert.equal(reported.length, 1, 'reported once');
  assert.equal(asked.length, 1, 'the next frame is asked for');
});

test('a drawing that fails is put right before the next one, and only then', async () => {
  const { offer, settled, ask } = frameSource();
  const said: string[] = [];
  const failing = { draw: true };
  const queue = { onSubmittedWorkDone: () => Promise.resolve() };
  startFrames(partsRecording(said, failing), queue, new FrameGuard(() => undefined), null, ask);
  offer(0);
  failing.draw = false;
  for (const now of [16, 32]) {
    await settled();
    offer(now);
  }
  const drawn = said.filter((part) => part === 'draw' || part === 'recover');
  assert.deepEqual(drawn, ['draw', 'recover', 'draw', 'draw']);
});

test('a queue whose device is gone refuses, and the frames go on with nothing left unhandled', async () => {
  const { asked, offer, settled, ask } = frameSource();
  const unhandled: unknown[] = [];
  const heard = (reason: unknown) => unhandled.push(reason);
  process.on('unhandledRejection', heard);
  try {
    const refusing = { onSubmittedWorkDone: () => Promise.reject(new Error('the device is gone')) };
    startFrames(partsRecording([]), refusing, new FrameGuard(() => undefined), null, ask);
    offer(0);
    await settled();
    offer(16);
    await settled();
    assert.equal(asked.length, 1, 'the next frame is asked for');
    assert.deepEqual(unhandled, []);
  } finally {
    process.off('unhandledRejection', heard);
  }
});

test('the meter is told as each frame begins, at its time, and as it ends', () => {
  const { offer, queue, ask } = frameSource();
  const said: string[] = [];
  const meter = { start: (now: number) => said.push(`start ${now}`), end: () => said.push('end') };
  startFrames(partsRecording(said), queue, new FrameGuard(() => undefined), meter, ask);
  offer(5);
  assert.deepEqual(said, ['start 5', 'resize', 'step', 'beforeDraw', 'draw', 'end']);
});

test('the battery saver draws at most 30 frames a second, a frame between skipped whole and asked for again', async () => {
  const { working, offer, settled, queue, ask } = frameSource();
  const steps: number[] = [];
  const parts = { ...partsRecording([]), step: (now: number) => steps.push(now) };
  let saving = true;
  startFrames(parts, queue, new FrameGuard(() => undefined), null, ask, () => (saving ? 30 : null));
  for (const now of [0, 16.7, 33.3, 50, 66.7]) {
    offer(now);
    working.shift()?.();
    await settled();
  }
  assert.deepEqual(steps, [0, 33.3, 66.7], 'a frame a hair early still drawn on the second beat');
  saving = false;
  offer(83.3);
  assert.deepEqual(steps, [0, 33.3, 66.7, 83.3], 'every frame drawn once it is off');
});
