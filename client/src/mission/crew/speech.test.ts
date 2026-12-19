import assert from 'node:assert/strict';
import { test } from 'node:test';
import { countTags, delivery, expression, radioMouth } from './speech.ts';

// The expected values are what ChatGPT's crew module gives for the same calls.

test('the officer counts the tags a three-bit mask holds', () => {
  assert.deepEqual([0, 1, 2, 3, 4, 5, 6, 7].map(countTags), [0, 1, 1, 2, 1, 2, 2, 3]);
});

test('Venn delivers the same greeting for every team and pauses before reading the tags', () => {
  for (let mask = 0; mask < 8; mask++) {
    // Easy. [pause] Let me get a look at you. [pause]
    assert.deepEqual(
      [0.5, 1.2, 2.51, 2.8, 3.4, 4.3].map((t) => delivery(t, mask)),
      [4, 0, 3, 2, 0, 0],
    );
  }
  assert.equal(delivery(4.5), 1);
  assert.equal(delivery(9.0, 0), 3);
  assert.equal(delivery(9.0, 7), 0);
});

test('Iles, Okafor and Reyes have distinct openings and different pauses after their names', () => {
  // Iles finishes by 4.85. Okafor continues through 5.12. Reyes reaches the final closed mouth before 5.
  const one = (t: number) => [1, 2, 4].map((mask) => delivery(t, mask));
  assert.deepEqual(one(4.4), [2, 3, 1]);
  assert.deepEqual(one(4.44), [2, 3, 1]);
  assert.deepEqual(one(4.9), [0, 4, 1]);
  assert.deepEqual(one(4.96), [0, 3, 0]);
  assert.deepEqual(one(5), [0, 3, 0]);
  assert.deepEqual(one(5.4), [0, 0, 0]);
  assert.deepEqual(one(5.6), [3, 0, 0]);
  assert.deepEqual(one(5.68), [2, 0, 0]);
});

test('each face keeps its expression: the meeting, the wake and the idle talk', () => {
  assert.deepEqual(expression(1.1, false, 'meet', 0), { mouth: 0, blink: true, gaze: 0, down: false, brow: 0 });
  assert.deepEqual(expression(5.0, false, 'meet', 7), { mouth: 0, blink: false, gaze: -1, down: true, brow: -1 });
  assert.deepEqual(expression(0.3, false, 'wake'), { mouth: 0, blink: true, gaze: -1, down: true, brow: -1 });
  assert.deepEqual(expression(0.65, true), { mouth: 0, blink: false, gaze: 1, down: false, brow: 2 });
  assert.deepEqual(expression(3.85, false), { mouth: 0, blink: false, gaze: 0, down: false, brow: 0 });
});

test('a radio portrait opens on the vowel and closes for the pause between calls', () => {
  const line = 'Go. East?';
  assert.equal(radioMouth(line, 2, 0), 0);
  assert.equal(radioMouth(line, 2, 0.08), 3);
  assert.equal(radioMouth(line, 2, 0.36), 0);
  assert.equal(radioMouth(line, 2, 1.99), 0);
  const start = radioMouth(line, 2, 0.08);
  radioMouth('Iles.', 3, 0.14);
  assert.equal(radioMouth(line, 2, 0.08), start);
});
