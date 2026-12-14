import assert from 'node:assert/strict';
import { test } from 'node:test';
import { standingAt } from '../rules/walker.ts';
import { PLACEHOLDER_SMOOTHING, Smoothing } from './smoothing.ts';

test('a correction is drawn from where the body was, and falls away over a moment', () => {
  const smoothing = new Smoothing();
  smoothing.moved(standingAt(1, 0, 0.25, 0), standingAt(0.5, 0, 0, 0));
  assert.deepEqual(smoothing.eased(0), { x: 0.5, y: 0, z: 0.25 });
  const settle = PLACEHOLDER_SMOOTHING.settleSeconds;
  assert.ok(Math.abs(smoothing.eased(settle).x - 0.5 / Math.E) < 1e-12);
  assert.deepEqual(smoothing.eased(1), { x: 0, y: 0, z: 0 }, 'gone once too small to see');
});

test('a correction too far to glide is drawn at once', () => {
  const smoothing = new Smoothing();
  smoothing.moved(standingAt(0, 0, 0, 0), standingAt(0, 0, PLACEHOLDER_SMOOTHING.snapUnits + 1, 0));
  assert.deepEqual(smoothing.eased(0), { x: 0, y: 0, z: 0 });
  smoothing.moved(null, standingAt(0, 1, 0, 0));
  assert.deepEqual(smoothing.eased(0), { x: 0, y: 0, z: 0 }, 'the first word from the room is no correction');
});
