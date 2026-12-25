import assert from 'node:assert/strict';
import { test } from 'node:test';
import { radioMouth } from './speech.ts';

// The expected values are what ChatGPT's crew module gives for the same calls.

test('a sound direction occupies time without mouthing its label', () => {
  const script = '*static* Seek us. *screeching*';
  const shapes = Array.from({ length: 460 }, (_, i) => radioMouth(script, 4.6, i / 100));
  assert.ok(shapes.slice(0, 66).every((x) => x === 0));
  assert.ok(shapes.slice(66, 384).some(Boolean));
  assert.ok(shapes.slice(384).every((x) => x === 0));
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
