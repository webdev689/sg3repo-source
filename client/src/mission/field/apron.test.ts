import assert from 'node:assert/strict';
import { test } from 'node:test';
import { craterRevision } from './apron.ts';

test('the soil is dug again when, and only when, a crater is cut, deepened or filled', () => {
  const pit = { x: 3, z: -100, radius: 2.6, depth: 0.36 };
  const none = craterRevision([]);
  const cut = craterRevision([pit]);
  assert.notEqual(cut, none);
  assert.equal(craterRevision([{ ...pit }]), cut, 'the same list, parsed again');
  const deeper = craterRevision([{ ...pit, depth: 0.4 }]);
  assert.notEqual(deeper, cut);
  assert.notEqual(craterRevision([]), deeper);
});
