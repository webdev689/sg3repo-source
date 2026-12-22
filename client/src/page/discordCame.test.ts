import assert from 'node:assert/strict';
import { test } from 'node:test';
import { discordCame } from './discordCame.ts';

/** The page opened at `hash`: what it came back with, and the address it is left at. */
function opened(hash: string) {
  let address: string | null = null;
  const place = { hash, pathname: '/play/', search: '?perf' };
  const came = discordCame(place, { replaceState: (_state, _title, to) => (address = String(to)) });
  return { came, address: address as string | null };
}

test('a page back from Discord takes the code and leaves none in its address', () => {
  assert.deepEqual(opened('#discord=done&code=abc'), { came: { code: 'abc' }, address: '/play/?perf' });
});

test('a sign-in cancelled or failed is known, and any other visit is left alone', () => {
  assert.equal(opened('#discord=cancelled').came, 'cancelled');
  assert.equal(opened('#discord=failed').came, 'failed');
  assert.equal(opened('#discord=done').came, 'failed', 'done with no code came to nothing');
  assert.deepEqual(opened('#elsewhere'), { came: null, address: null });
  assert.deepEqual(opened(''), { came: null, address: null });
});
