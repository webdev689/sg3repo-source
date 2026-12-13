import assert from 'node:assert/strict';
import { test } from 'node:test';
import { WORDS } from './words.ts';

test('every line a player reads is one sentence of twelve words at most', () => {
  for (const line of Object.values(WORDS)) {
    assert.equal(line.split(/[.!?](\s|$)/).filter((part) => part.trim()).length, 1, line);
    assert.ok(line.split(/\s+/).length <= 12, line);
  }
});

test('no line pleads or shouts: no sorry, please or exclamation mark', () => {
  for (const line of Object.values(WORDS)) assert.doesNotMatch(line, /sorry|please|!/i, line);
});

test('no two lines say the same thing', () => {
  assert.equal(new Set(Object.values(WORDS)).size, Object.values(WORDS).length);
});
