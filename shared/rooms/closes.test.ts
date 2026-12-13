import assert from 'node:assert/strict';
import { test } from 'node:test';
import { CLOSES } from './closes.ts';

const closes = Object.entries(CLOSES);

test('every reason fits in a close frame', () => {
  // A close frame holds 125 bytes: two for the code, the rest for the reason.
  for (const [what, { reason }] of closes) assert.ok(new TextEncoder().encode(reason).length <= 123, what);
});

test('every reason is one plain sentence of twelve words at most', () => {
  for (const [what, { reason }] of closes) {
    assert.match(reason, /^[A-Z][^.!?]*\.$/, what);
    assert.ok(reason.split(' ').length <= 12, what);
    assert.doesNotMatch(reason, /sorry|please/i, what);
  }
});

test("every code is one a room may send: one WebSocket defines for it, or one of the game's own", () => {
  for (const [what, { code }] of closes) assert.ok([1000, 1008, 1009, 1011, 1013].includes(code) || code >= 4000, what);
  for (const [what, { code }] of closes) assert.ok(code < 5000, what);
});
