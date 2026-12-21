import assert from 'node:assert/strict';
import { test } from 'node:test';
import { LinkMeasure } from './linkMeasure.ts';

test('the lag is smoothed as TCP smooths its round trip, from inputs sent to answers that took them', () => {
  const measure = new LinkMeasure();
  for (let sequence = 1; sequence <= 3; sequence++) measure.sent(sequence, sequence * 10);
  measure.answer(2, 120);
  assert.deepEqual(measure.measured, { lagMs: 100, strayMs: 50 });
  measure.answer(2, 130);
  assert.deepEqual(measure.measured, { lagMs: 100, strayMs: 50 }, 'an input is timed once');
  measure.answer(3, 90);
  assert.deepEqual(measure.measured, { lagMs: 100 + (60 - 100) / 8, strayMs: 50 + (40 - 50) / 4 });
});

test('a new join starts the measure again', () => {
  const measure = new LinkMeasure();
  measure.sent(1, 0);
  measure.answer(1, 100);
  measure.clear();
  assert.deepEqual(measure.measured, { lagMs: 0, strayMs: 0 });
});
