import assert from 'node:assert/strict';
import { test } from 'node:test';
import { defaults, mix, options, style } from './look.ts';

test('each saved field falls back to its default alone when it is not a valid index', () => {
  assert.deepEqual(style({ face: 3, skin: 9, hair: 2.5, beard: '4', color: 5, officer: 1 }), {
    ...defaults,
    face: 3,
    color: 5,
    officer: false,
  });
  assert.deepEqual(style(null), { ...defaults, officer: false });
  assert.deepEqual(style({ officer: true, outfit: 2 }), { ...defaults, outfit: 2, officer: true });
});

test('the defaults are valid choices', () => {
  for (const [field, index] of Object.entries(defaults))
    assert.ok(index < options[field as keyof typeof options].length);
});

test('colours mix channel by channel, rounded', () => {
  assert.equal(mix('#000000', '#ffffff', 0.5), '#808080');
  assert.equal(mix('#93604e', '#293046', 0.32), '#71514b');
});
