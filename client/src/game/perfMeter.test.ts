import assert from 'node:assert/strict';
import { test } from 'node:test';
import type { PerfSaid } from '../platform/messages.ts';
import { PERF_EVERY, PerfMeter } from './perfMeter.ts';

/** A meter over a clock the test moves, and what it showed. */
function meterOver() {
  let now = 0;
  const shown: PerfSaid[] = [];
  const meter = new PerfMeter(
    (perf) => shown.push(perf),
    () => now,
  );
  /** A frame begun begun `begun` whose work takes `work` milliseconds. */
  const frame = (begun: number, work: number) => {
    now = begun;
    meter.start(begun);
    now += work;
    meter.end();
  };
  return { meter, shown, frame };
}

test("a readout averages the time between frames, its worst and the frame's own work, every PERF_EVERY frames", () => {
  const { shown, frame } = meterOver();
  let begun = 0;
  frame(begun, 1);
  for (let count = 0; count < PERF_EVERY; count++) frame((begun += count === 0 ? 40 : 10), 1);
  assert.equal(shown.length, 1);
  const [perf] = shown;
  assert.ok(perf);
  assert.ok(Math.abs(perf.frameMs - (40 + 10 * (PERF_EVERY - 1)) / PERF_EVERY) < 1e-9);
  assert.equal(perf.worstMs, 40);
  assert.equal(perf.cpuMs, 1);
  assert.equal(perf.gpuMs, null, 'no GPU clock, nothing timed');
});

test('a pause longer than a second (the page hidden) is not a frame', () => {
  const { shown, frame } = meterOver();
  let begun = 0;
  frame(begun, 1);
  frame((begun += 5000), 1);
  for (let count = 0; count < PERF_EVERY; count++) frame((begun += 10), 1);
  assert.equal(shown[0]?.worstMs, 10);
});

test("the GPU's time is the mean of the frames it timed, and its frames are begun and ended with the meter's", () => {
  const { meter, shown, frame } = meterOver();
  const timed: string[] = [];
  meter.timeWith({ start: () => timed.push('start'), finish: () => timed.push('finish') });
  frame(0, 1);
  assert.deepEqual(timed, ['start', 'finish']);
  meter.gpuTook(2);
  meter.gpuTook(4);
  for (let count = 1; count <= PERF_EVERY; count++) frame(count * 10, 1);
  assert.equal(shown[0]?.gpuMs, 3);
});
