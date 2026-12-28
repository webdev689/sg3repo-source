import type { Draw, Frame } from './messages.ts';
import type { VisualTier } from '../../client/src/mission/fieldPace.ts';
import { button, lit, press, say, show } from './controls.ts';

// The second sweep runs in reverse order. Keep camera, internal resolution and both clocks
// fixed throughout. Submitted worker time includes onSubmittedWorkDone, not the page's rAF wait.
const order = [2, 1, 0, 0, 1, 2] as const;
const warm = 5,
  take = 25;
export function comparison() {
  let block = 0,
    count = 0;
  const values = [[], [], []] as number[][];
  return {
    tier: () => order[block]!,
    record(tier: VisualTier, ms: number) {
      if (order[block] !== tier || !Number.isFinite(ms) || ms < 0) return;
      if (++count > warm) values[tier]!.push(ms);
      if (count < warm + take) return;
      count = 0;
      if (++block < order.length) return;
      return values.map((times) => {
        times.sort((a, b) => a - b);
        return { median: (times[take - 1]! + times[take]!) * 0.5, p95: times[Math.ceil(0.95 * times.length) - 1]! };
      });
    },
  };
}
export function compare() {
  let run: ReturnType<typeof comparison> | undefined;
  let held: Draw | undefined;
  const stop = (text = '') => {
    if (!run) return;
    run = undefined;
    held = undefined;
    say('compare', 'Compare tiers');
    lit('compare', false);
    button('record').disabled = false;
    say('result', text);
    show('result', !!text);
  };
  const cancel = () => stop();
  press('compare', () => {
    if (run) return stop();
    run = comparison();
    say('compare', 'Stop comparison');
    lit('compare', true);
    button('record').disabled = true;
    say('result', 'Holding view • 180 frames');
    show('result', true);
    button('compare').blur();
  });
  document.addEventListener('visibilitychange', cancel);
  addEventListener('resize', cancel);
  return {
    cancel,
    frozen: () => !!run,
    request(next: Draw) {
      if (!run) return next;
      if (held && next.epoch !== held.epoch) {
        stop();
        return next;
      }
      held ??= { ...next, cam: next.cam && { ...next.cam }, hit: undefined, motion: undefined, survey: undefined };
      return { ...held, tier: run.tier(), survey: next.survey };
    },
    result(frame: Frame) {
      if (!held || !run || frame.epoch !== held.epoch || frame.tier === undefined) return;
      const rows = run.record(frame.tier, frame.elapsed);
      if (!rows) return;
      const text = rows.map(
        ({ median, p95 }, i) => ['Low', 'Mid', 'Full'][i] + ' ' + median.toFixed(1) + ' / ' + p95.toFixed(1),
      );
      stop(held.width + '×' + held.height + ' • worker median / P95 ms • ' + text.reverse().join(' • '));
    },
  };
}
