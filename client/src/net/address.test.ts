import assert from 'node:assert/strict';
import { test } from 'node:test';
import { directorAsked, placeOf } from './address.ts';

const deployed = { rooms: 'wss://203.0.113.7', accounts: 'https://203.0.113.8' };

test('an address that names rooms and accounts on this machine plays online there', () => {
  assert.deepEqual(placeOf('?rooms=ws://127.0.0.1:8787&accounts=http://127.0.0.1:8788'), {
    kind: 'online',
    rooms: 'ws://127.0.0.1:8787',
    accounts: 'http://127.0.0.1:8788',
  });
  assert.deepEqual(placeOf('?rooms=ws://localhost:8787/a/path&accounts=http://[::1]:8788'), {
    kind: 'online',
    rooms: 'ws://localhost:8787',
    accounts: 'http://[::1]:8788',
  });
});

test('an address that names neither plays on the deployed game, or alone while there is none', () => {
  assert.deepEqual(placeOf(''), { kind: 'alone' });
  assert.deepEqual(placeOf('?perf', deployed), { kind: 'online', ...deployed });
});

test('an address that would send the session anywhere but this machine plays alone', (t) => {
  t.mock.method(console, 'warn', () => undefined);
  for (const search of [
    '?rooms=wss://203.0.113.7&accounts=http://127.0.0.1:8788',
    '?rooms=ws://127.0.0.1:8787&accounts=https://203.0.113.8',
    '?rooms=ws://127.0.0.1:8787&accounts=http://127.0.0.1@203.0.113.8:8788',
    '?rooms=ws://127.0.0.1:8787',
    '?rooms=http://127.0.0.1:8787&accounts=ws://127.0.0.1:8788',
    '?rooms=not a place&accounts=http://127.0.0.1:8788',
  ])
    assert.deepEqual(placeOf(search, deployed), { kind: 'alone' }, search);
});

test('director diagnostics are opt-in on this machine, including both loopback services for a Company', () => {
  const local = placeOf('?rooms=ws://127.0.0.1:8787&accounts=http://[::1]:8788');
  const remote = placeOf('', deployed);
  const enabled = '?operation=open&director=1';
  assert.ok(directorAsked(enabled, 'localhost', placeOf('')));
  assert.ok(directorAsked(enabled, '127.0.0.1', local));
  for (const search of ['', '?perf', '?director', '?director=0', '?director=10', '?x=director=1'])
    assert.equal(directorAsked(search, 'localhost', local), false, search);
  assert.equal(directorAsked(enabled, 'localhost.example', local), false);
  assert.equal(directorAsked(enabled, '[::1]', remote), false);
  assert.equal(
    directorAsked(enabled, 'localhost', {
      kind: 'online',
      accounts: 'http://localhost',
      rooms: deployed.rooms,
    }),
    false,
  );
});
