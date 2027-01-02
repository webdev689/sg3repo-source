// A pattern written over several lines is the same as on one.
import assert from 'node:assert/strict';
import { test } from 'node:test';
import { pattern } from './planRe.ts';

test('line breaks are no part of a pattern, and its own signs are', () => {
  const both = pattern`^(?:go first
    |\bgo \d+\/2)$`;
  assert.equal(both.source, /^(?:go first|\bgo \d+\/2)$/.source);
  assert.ok(both.test('go 1/2') && both.test('go first') && !both.test('go  first'));
});
