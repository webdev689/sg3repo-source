import assert from 'node:assert/strict';
import { test } from 'node:test';
import { LinkMeasure } from './linkMeasure.ts';

test('the lag is smoothed as TCP smooths its round trip, from inputs sent to snapshots that took them', () => {
  const measure = new LinkMeasure();
  for (let sequence = 1; sequence <= 3; sequence++) measure.sent(sequence, sequence * 10);
  measure.snapshot(2, true, 120);
  assert.deepEqual(measure.measured, { lagMs: 100, strayMs: 50, lost: 0 });
  measure.snapshot(2, true, 130);
  assert.deepEqual(measure.measured, { lagMs: 100, strayMs: 50, lost: 0 }, 'an input is timed once');
  measure.snapshot(3, true, 90);
  assert.deepEqual(measure.measured, { lagMs: 100 + (60 - 100) / 8, strayMs: 50 + (40 - 50) / 4, lost: 0 });
});

test('the loss is the share of snapshots passed over, and a new join starts the measure again', () => {
  const measure = new LinkMeasure();
  for (const kept of [true, false, true, true]) measure.snapshot(0, kept, 0);
  assert.equal(measure.measured.lost, 0.25);
  measure.clear();
  assert.deepEqual(measure.measured, { lagMs: 0, strayMs: 0, lost: 0 });
});
