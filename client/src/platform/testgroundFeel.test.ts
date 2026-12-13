import assert from 'node:assert/strict';
import { test } from 'node:test';
import { FEEL, feelLine, feelOf } from './testgroundFeel.ts';

test('a kept feel is read back, each number held to its slider, and anything else leaves it as made', () => {
  assert.deepEqual(feelOf(null), FEEL);
  assert.deepEqual(feelOf('not json'), FEEL);
  const kept = feelOf(JSON.stringify({ arc: false, arcTrail: 9, kickStrength: -1, lunge: 'no', light: false }));
  assert.deepEqual(kept, { ...FEEL, arc: false, arcTrail: 2.5, kickStrength: 0, light: false });
});

test('the feel reads as a line to copy', () => {
  assert.equal(
    feelLine({ ...FEEL, kick: false, arcTrail: 1.5 }),
    'Swing arc: brightness 1, trail 1.5; Camera kick: off; Lunge: distance 1; Light: on',
  );
});
