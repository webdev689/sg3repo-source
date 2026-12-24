import assert from 'node:assert/strict';
import { test } from 'node:test';
import { delivery, expression, radioMouth } from './speech.ts';

// The expected values are what ChatGPT's crew module gives for the same calls.

test('Venn addresses the pilot by callsign and closes his mouth between the lines', () => {
  const said = (alias: string) => Array.from({ length: 1110 }, (_, i) => delivery(i / 60, alias));
  assert.ok(said('Mac').some(Boolean));
  assert.notDeepEqual(said('Kestrel_04'), said('Mac'));
  for (const t of [0.1, 0.35, 5.1, 5.45, 10.4, 10.75, 14.6, 14.9, 18.1, 18.5]) assert.equal(delivery(t), 0);
});

test('a sound direction occupies time without mouthing its label', () => {
  const script = '*static* Seek us. *screeching*';
  const shapes = Array.from({ length: 460 }, (_, i) => radioMouth(script, 4.6, i / 100));
  assert.ok(shapes.slice(0, 66).every((x) => x === 0));
  assert.ok(shapes.slice(66, 384).some(Boolean));
  assert.ok(shapes.slice(384).every((x) => x === 0));
});

test('each face keeps its expression: the meeting, the wake and the idle talk', () => {
  assert.deepEqual(expression(5.2, false, 'meet'), { mouth: 0, blink: true, gaze: -1, down: true, brow: 0 });
  assert.deepEqual(expression(10.45, false, 'meet'), { mouth: 0, blink: false, gaze: 0, down: true, brow: 0 });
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
