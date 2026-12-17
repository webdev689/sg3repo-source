import assert from 'node:assert/strict';
import { test } from 'node:test';
import { countTags, delivery, expression } from './speech.ts';

// The expected values are what ChatGPT's crew module gives for the same calls.

test('the officer counts the tags a three-bit mask holds', () => {
  assert.deepEqual([0, 1, 2, 3, 4, 5, 6, 7].map(countTags), [0, 1, 1, 2, 1, 2, 2, 3]);
});

test('the first line steps through its beats the same on every route, silent between them', () => {
  assert.equal(delivery(0.5), 4);
  assert.equal(delivery(4.0), 0);
  assert.equal(delivery(4.5), 2);
  assert.equal(delivery(9.0), 4);
  assert.equal(delivery(9.0, 7), 0);
});

test('one tag reads its name: the first slot shorter than the second, the third on its own beats', () => {
  assert.equal(delivery(5.0, 1), 1);
  assert.equal(delivery(5.4, 1), 0);
  assert.equal(delivery(5.0, 2), 3);
  assert.equal(delivery(5.0, 4), 2);
});

test('each face keeps its expression: the meeting, the wake and the idle talk', () => {
  assert.deepEqual(expression(1.1, false, 'meet', 0), { mouth: 0, blink: true, gaze: 0, down: false, brow: 0 });
  assert.deepEqual(expression(5.0, false, 'meet', 7), { mouth: 0, blink: false, gaze: -1, down: true, brow: -1 });
  assert.deepEqual(expression(0.3, false, 'wake'), { mouth: 0, blink: true, gaze: -1, down: true, brow: -1 });
  assert.deepEqual(expression(0.65, true), { mouth: 0, blink: false, gaze: 1, down: false, brow: 2 });
  assert.deepEqual(expression(3.85, false), { mouth: 0, blink: false, gaze: 0, down: false, brow: 0 });
});
