import assert from 'node:assert/strict';
import { test } from 'node:test';
import { probeOf } from '../rules/rules.ts';
import { PLACEHOLDER_SMOOTHING, Smoothing } from './smoothing.ts';

test('a correction is drawn from where the probe was, and falls away over a moment', () => {
  const smoothing = new Smoothing();
  smoothing.moved(probeOf(1, 0, 0, 0), probeOf(0.5, 0, 0, 0));
  assert.deepEqual(smoothing.eased(0), { x: 0.5, y: 0 });
  const settle = PLACEHOLDER_SMOOTHING.settleSeconds;
  assert.ok(Math.abs(smoothing.eased(settle).x - 0.5 / Math.E) < 1e-12);
  assert.deepEqual(smoothing.eased(1), { x: 0, y: 0 }, 'gone once too small to see');
});

test('a correction too far to glide is drawn at once', () => {
  const smoothing = new Smoothing();
  smoothing.moved(probeOf(0, 0, 0, 0), probeOf(0, PLACEHOLDER_SMOOTHING.snapUnits + 1, 0, 0));
  assert.deepEqual(smoothing.eased(0), { x: 0, y: 0 });
  smoothing.moved(null, probeOf(0, 1, 0, 0));
  assert.deepEqual(smoothing.eased(0), { x: 0, y: 0 }, 'the first word from the room is no correction');
});
