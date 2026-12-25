import assert from 'node:assert/strict';
import { test } from 'node:test';
import { struckOf } from './rounds.ts';

test('what a round throws up is of what the rules say it struck', () => {
  const thrown = ['wall', 'paved', 'metal', 'crate', 'soil'].map(struckOf);
  assert.deepEqual(thrown, ['stone', 'stone', 'metal', 'metal', 'soil']);
});
