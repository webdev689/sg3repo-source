// Use completed pictures, including the GPU wait and the delay before the next draw request.
// The first few pictures may include streaming the starting tile, so warm those up separately.
import { button, lit, press, say, show } from './controls.ts';

export function samples() {
  const intervals: number[] = [];
  let last = 0,
    skip = 12;
  return (now: number) => {
    if (skip > 0) {
      skip--;
      last = now;
      return;
    }
    intervals.push(now - last);
    last = now;
    if (intervals.length < 180) return;
    const seconds = intervals.reduce((a, b) => a + b, 0) / 1000;
    intervals.sort((a, b) => a - b);
    return { fps: intervals.length / seconds, p95: intervals[Math.ceil(0.95 * intervals.length) - 1]! };
  };
}

export function measure() {
  let reading: ReturnType<typeof samples> | undefined;
  let prior: number | undefined;
  const finish = (result: string) => {
    reading = undefined;
    button('compare').disabled = false;
    prior = undefined;
    say('record', 'Benchmark');
    lit('record', false);
    say('result', result);
    show('result', !!result);
  };
  const cancel = () => {
    if (reading) finish('');
  };
  press('record', () => {
    if (reading) return cancel();
    reading = samples();
    button('compare').disabled = true;
    say('result', '12 warmup · 180 frames');
    show('result', true);
    say('record', 'Stop test');
    lit('record', true);
    button('record').blur();
  });
  document.addEventListener('visibilitychange', cancel);
  addEventListener('resize', cancel);
  return {
    cancel,
    frame(now: number, epoch: number) {
      if (!reading) return;
      if (prior !== undefined && prior !== epoch) return cancel();
      prior = epoch;
      const report = reading(now);
      if (report) finish(report.fps.toFixed(1) + ' fps · P95 ' + report.p95.toFixed(1) + ' ms');
    },
  };
}
