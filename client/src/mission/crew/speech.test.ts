import assert from 'node:assert/strict';
import { test } from 'node:test';
import { countTags, delivery, expression, radioMouth } from './speech.ts';

// The expected values are what ChatGPT's crew module gives for the same calls.

test('the officer counts the tags a three-bit mask holds', () => {
  assert.deepEqual([0, 1, 2, 3, 4, 5, 6, 7].map(countTags), [0, 1, 1, 2, 1, 2, 2, 3]);
});

test('Venn addresses the same pilot across all eight branches and pauses to read the tags', () => {
  const greeting = (alias: string, mask: number) =>
    Array.from({ length: 240 }, (_, i) => delivery(i / 60, mask, alias));
  const short = greeting('Mac', 0);
  assert.ok(short.some(Boolean));
  for (let mask = 0; mask < 8; mask++) {
    assert.deepEqual(greeting('Mac', mask), short);
    assert.notDeepEqual(greeting('Kestrel_04', mask), short);
    for (const t of [0.1, 0.35, 4, 4.1, 4.29, 9.95, 10]) assert.equal(delivery(t, mask), 0);
  }
});

test('a sound direction occupies time without mouthing its label', () => {
  const script = '*static* Seek us. *screeching*';
  const shapes = Array.from({ length: 460 }, (_, i) => radioMouth(script, 4.6, i / 100));
  assert.ok(shapes.slice(0, 72).every((x) => x === 0));
  assert.ok(shapes.slice(72, 355).some(Boolean));
  assert.ok(shapes.slice(355).every((x) => x === 0));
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
