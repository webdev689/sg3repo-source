import assert from 'node:assert/strict';
import { test } from 'node:test';
import { EFFECTS, FEEL, feelLine, feelOf, GROUPS } from './testgroundFeel.ts';

test('a kept feel is read back, each number held to its slider, and anything else leaves it as made', () => {
  assert.deepEqual(feelOf(null), FEEL);
  assert.deepEqual(feelOf('not json'), FEEL);
  const kept = feelOf(
    JSON.stringify({ arc: false, arcTrail: 9, kickStrength: -1, lunge: 'no', light: false, boltLinger: 0.1 }),
  );
  assert.deepEqual(kept, { ...FEEL, arc: false, arcTrail: 2.5, kickStrength: 0, boltLinger: 0.25 });
});

test('the feel as made has every effect on and every slider at 1, each named once', () => {
  const names = EFFECTS.flatMap(([name, , sliders]) => [name, ...sliders.map(([key]) => key)]);
  assert.equal(new Set(names).size, names.length);
  assert.deepEqual(Object.keys(FEEL).sort(), [...names].sort());
  for (const [name, , sliders] of EFFECTS) {
    assert.equal(FEEL[name], true);
    for (const [key, , least, most] of sliders) assert.ok(FEEL[key] === 1 && least <= 1 && most >= 1, key);
  }
  assert.deepEqual(
    GROUPS.map(([group]) => group),
    ['Swings', 'Shots'],
  );
});

test('the feel reads as a line to copy', () => {
  const line = feelLine({ ...FEEL, kick: false, arcTrail: 1.5, bolt: false, shakeLength: 2 });
  assert.ok(line.startsWith('Swing arc: brightness 1, trail 1.5; Camera kick: off; Lunge: distance 1; '), line);
  assert.ok(line.includes('; Shake: strength 1, length 2; '), line);
  assert.ok(line.includes('; Bolt: off; '), line);
});
