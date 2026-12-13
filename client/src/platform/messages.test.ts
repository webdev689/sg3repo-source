import assert from 'node:assert/strict';
import { test } from 'node:test';
import { unhandled } from './messages.ts';

test('a message no case handles throws, naming its kind', () => {
  assert.throws(() => unhandled('stop' as never), /kind "stop"/);
});
