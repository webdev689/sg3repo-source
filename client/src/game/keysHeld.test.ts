import assert from 'node:assert/strict';
import { test } from 'node:test';
import type { InputEvent } from '../platform/input.ts';
import { KeysHeld } from './keysHeld.ts';

const key = (code: string, down: boolean, key = code, repeat = false): InputEvent => ({
  kind: 'key',
  code,
  key,
  down,
  repeat,
});

test('a key let go while Cmd was down is not held once Cmd comes up, as macOS sends it no keyup', () => {
  const keys = new KeysHeld({ crouch: ['KeyC'] });
  keys.heard([key('MetaLeft', true, 'Meta'), key('KeyC', true)]);
  assert.ok(keys.isHeld('crouch'));
  keys.heard([key('MetaLeft', false, 'Meta')]);
  assert.equal(keys.isHeld('crouch'), false);
});

test('a click while the pointer is free asks for the lock and presses nothing; a held key repeats no press', () => {
  const keys = new KeysHeld({ swing: ['button0'], jump: ['Space'] });
  assert.equal(keys.heard([{ kind: 'button', button: 0, down: true }]), true);
  assert.equal(keys.wasPressed('swing'), false);
  keys.heard([{ kind: 'lock', held: true }, { kind: 'button', button: 0, down: true }, key('Space', true)]);
  assert.ok(keys.wasPressed('swing') && keys.wasPressed('jump'));
  keys.heard([key('Space', true, ' ', true)]);
  assert.equal(keys.wasPressed('jump'), false);
  assert.ok(keys.isHeld('jump'));
});
