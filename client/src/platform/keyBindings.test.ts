import { test } from 'node:test';
import assert from 'node:assert/strict';
import {
  bindingRows,
  bindingKeys,
  bindingError,
  bindKey,
  resetKeys,
  conflictFor,
  keyPresets,
  fieldAction,
  movementKeys,
  orbitalHint,
  readCustomKeys,
  captureKey,
  type FieldControls,
} from './keyBindings.ts';
import { freshPrefs, readPrefs } from './fieldPreferences.ts';

test('every action is reachable after every legal two-key swap, including after reload', () => {
  for (const { id: keyPreset } of keyPresets) {
    const prefs = { ...freshPrefs(false), keyPreset };
    const base = bindingKeys(prefs);
    const raw = (key: string) =>
      (
        ({
          Space: ' ',
          Shift: 'shift',
          '↑': 'arrowup',
          '↓': 'arrowdown',
          '←': 'arrowleft',
          '→': 'arrowright',
        }) as Record<string, string>
      )[key] ?? key.toLowerCase();
    for (const { id } of bindingRows) {
      for (const { id: other } of bindingRows) {
        if (id === other) continue;
        const assigned = base[other];
        assert.equal(conflictFor(prefs, id, assigned), other);
        const customKeys = bindKey(prefs, id, assigned);
        if (bindingError(prefs, id, assigned)) {
          assert.deepEqual(customKeys, {});
          continue;
        }
        const saved = readPrefs(JSON.stringify({ ...prefs, customKeys }), false);
        const after = bindingKeys(saved);
        assert.equal(after[id], assigned);
        assert.equal(after[other], base[id]);
        assert.equal(new Set(Object.values(after)).size, bindingRows.length);
        assert.equal(fieldAction(saved, raw(assigned)), fieldAction(prefs, raw(base[id])));
        assert.deepEqual(bindKey(saved, id, base[id]), {});
      }
    }
  }
});

test('each preset carries its own choices, even through a reset of another preset', () => {
  const first = { ...freshPrefs(true), customKeys: bindKey({}, 'orbitals', 'O') };
  const close = { ...first, keyPreset: 'close' } as const;
  const both = { ...close, customKeys: bindKey(close, 'forward', '↑') };
  assert.equal(orbitalHint(first), 'Tap O');
  assert.equal(orbitalHint(both), 'Tap Q');
  assert.equal(movementKeys(both), '↑ASD');
  assert.equal(fieldAction(first, 'q'), undefined);
  assert.equal(fieldAction(first, 'o'), 'q');
  assert.equal(fieldAction(both, 'w'), 'arrowup');
  assert.deepEqual(resetKeys(both), first.customKeys);
  assert.equal(bindingKeys(both), bindingKeys(both));
});

test('corruption in one preset cannot erase a valid swap or install an invalid key', () => {
  const classic = { forward: 'S', back: 'W' };
  for (const standard of [
    { forward: 'S' },
    { fire: 'Y' },
    { aim: '<svg>' },
    { orders: '7' },
    { lookUp: null },
    [],
    'wrong',
  ]) {
    const result = readCustomKeys({ classic, standard, close: { reload: 'L', garbage: 1 } });
    assert.deepEqual(result, { classic, close: { reload: 'L' } });
  }
  const prefs: FieldControls = { customKeys: { standard: { reload: '7' } } };
  assert.ok(bindingError(prefs, 'reload', 'T'));
  assert.ok(bindingError(prefs, 'orbitals', '1'));
  assert.equal(bindingError(prefs, 'primary', '9'), undefined);
});

test('capture follows gameplay normalization and excludes shortcuts and reserved controls', () => {
  for (const key of [
    'Escape',
    'Meta',
    'Enter',
    'Tab',
    'p',
    'y',
    'u',
    'h',
    '/',
    'Control',
    'F2',
    'Dead',
    'Unidentified',
  ])
    assert.equal(captureKey({ key, code: '' }), undefined, key);
  for (const reason of ['isComposing', 'repeat', 'metaKey', 'ctrlKey', 'altKey'])
    assert.equal(captureKey({ key: 'o', code: 'KeyO', [reason]: true }), undefined, reason);
  assert.equal(captureKey({ key: '!', code: 'Digit1' }), '1');
  assert.equal(captureKey({ key: '{', code: 'BracketLeft' }), '[');
  assert.equal(captureKey({ key: 'ArrowLeft', code: 'ArrowLeft' }), '←');
  assert.equal(captureKey({ key: ' ', code: 'Space' }), 'Space');
  assert.equal(captureKey({ key: 'Shift', code: 'ShiftLeft' }), 'Shift');
});
