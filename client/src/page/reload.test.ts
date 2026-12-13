import assert from 'node:assert/strict';
import { test } from 'node:test';
import { reloadAllowed, reloadAllowedFor, type SessionKept } from './reload.ts';

/** A session store kept in a map. */
function sessionOf(): SessionKept {
  const kept = new Map<string, string>();
  return { getItem: (key) => kept.get(key) ?? null, setItem: (key, value) => void kept.set(key, value) };
}

test('the page reloads itself once a minute at most, so a device lost at every start never loops', () => {
  const session = sessionOf();
  assert.equal(
    reloadAllowed(() => session, 1_000_000),
    true,
  );
  assert.equal(
    reloadAllowed(() => session, 1_030_000),
    false,
    'not again within a minute',
  );
  assert.equal(
    reloadAllowed(() => session, 1_061_000),
    true,
    'a minute on, again',
  );
});

test('a clock set back after a reload holds the next back no more than a minute', () => {
  const session = sessionOf();
  assert.equal(
    reloadAllowed(() => session, 10_000_000),
    true,
  );
  assert.equal(
    reloadAllowed(() => session, 10_000_000 - 3_600_000 + 60_000),
    true,
    'set back an hour, a minute on',
  );
});

test('a page that keeps nothing never reloads itself', () => {
  const refused = () => {
    throw new DOMException('access is denied for this document', 'SecurityError');
  };
  assert.equal(reloadAllowed(refused, 1_000_000), false);
  const full: SessionKept = { getItem: () => null, setItem: refused };
  assert.equal(
    reloadAllowed(() => full, 1_000_000),
    false,
    'nor one that cannot keep when it last did',
  );
});

test('the page reloads for a new build once for each of its own, so a page the cache hands back never loops', () => {
  const session = sessionOf();
  assert.equal(
    reloadAllowedFor(() => session, 7),
    true,
  );
  assert.equal(
    reloadAllowedFor(() => session, 7),
    false,
    'the same build, again: no',
  );
  assert.equal(
    reloadAllowedFor(() => session, 8),
    true,
    'the next build may, once',
  );
  const refused = () => {
    throw new DOMException('access is denied for this document', 'SecurityError');
  };
  assert.equal(reloadAllowedFor(refused, 9), false, 'a page that keeps nothing never reloads itself');
});
