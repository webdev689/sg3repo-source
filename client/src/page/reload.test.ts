import assert from 'node:assert/strict';
import { test } from 'node:test';
import { reloadAllowed, type SessionKept } from './reload.ts';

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
