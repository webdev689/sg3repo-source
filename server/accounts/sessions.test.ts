import assert from 'node:assert/strict';
import { test } from 'node:test';
import { PASSWORD, accounts } from './accountsForTests.ts';
import { HOUR } from './limits.ts';
import { SESSIONS_KEPT, SESSION_IDLE_MS } from './sessions.ts';

test("a named account's session lapses after 30 days unseen, says so once, and is then gone", async () => {
  const { ask, clock, named } = accounts();
  const token = await named('Mariner');
  clock.now += SESSION_IDLE_MS + 1;
  const lapsed = await ask('GET', '/v1/me', { token });
  assert.deepEqual(
    [lapsed.status, lapsed.body['error']],
    [401, 'Your sign-in lapsed after 30 days away: sign in again.'],
  );
  const gone = await ask('GET', '/v1/me', { token });
  assert.deepEqual([gone.status, gone.body['error']], [401, 'You are not signed in: sign in first.']);
});

test("each sight keeps a named account's session 30 days more", async () => {
  const { ask, clock, named } = accounts();
  const token = await named('Mariner');
  for (let month = 0; month < 3; month++) {
    clock.now += SESSION_IDLE_MS - HOUR;
    assert.equal((await ask('GET', '/v1/me', { token })).status, 200, `month ${month}`);
  }
});

test("a guest's session never lapses: its token is the only way back to it", async () => {
  const { ask, clock, guest } = accounts();
  const token = await guest();
  clock.now += 10 * SESSION_IDLE_MS;
  assert.equal((await ask('GET', '/v1/me', { token })).status, 200);
});

test('a session is marked seen at most once an hour, however often it asks', async () => {
  const { ask, clock, deps, guest } = accounts();
  const token = await guest();
  const made = clock.now;
  const seen = async () =>
    (await deps.database.prepare('SELECT seen_at FROM sessions').first<{ seen_at: number }>())?.seen_at;
  let writes = 0;
  const { database } = deps;
  const counting = (sql: string) => (sql.startsWith('UPDATE sessions') && (writes += 1), database.prepare(sql));
  Object.assign(deps, { database: { ...database, prepare: counting } });
  for (let minute = 0; minute < 59; minute++) {
    clock.now += 60_000;
    await ask('GET', '/v1/me', { token });
  }
  assert.deepEqual([await seen(), writes], [made, 0], 'not within the hour');
  clock.now = made + HOUR;
  await ask('GET', '/v1/me', { token });
  await ask('GET', '/v1/me', { token });
  assert.deepEqual([await seen(), writes], [made + HOUR, 1], 'once the hour is up, once');
});

test('signing out ends that session and no other', async () => {
  const { ask, named, signIn } = accounts();
  const first = await named('Mariner');
  const second = (await signIn('Mariner')).body['token'] as string;
  assert.equal((await ask('POST', '/v1/logout', { token: second })).status, 204);
  assert.equal((await ask('GET', '/v1/me', { token: second })).status, 401);
  assert.equal((await ask('GET', '/v1/me', { token: first })).status, 200);
});

test('a session is read only from a bearer token of 64 lowercase hex, never a cookie or the address', async () => {
  const { ask, guest } = accounts();
  const token = await guest();
  assert.equal((await ask('GET', '/v1/me', { token })).status, 200);
  assert.equal((await ask('GET', '/v1/me', { token: token.toUpperCase() })).status, 401);
  assert.equal((await ask('GET', '/v1/me', { headers: { Authorization: token } })).status, 401, 'no Bearer');
  assert.equal((await ask('GET', '/v1/me', { headers: { Cookie: `session=${token}` } })).status, 401);
  assert.equal((await ask('GET', `/v1/me?token=${token}`)).status, 401);
});

test('an account keeps the sessions it used last: one sign-in more ends the one seen longest ago', async () => {
  const { ask, clock, named, rows, signIn } = accounts();
  const first = await named('Mariner');
  const later: string[] = [];
  for (let each = 1; each < SESSIONS_KEPT; each++) {
    clock.now += HOUR;
    later.push((await signIn('Mariner', PASSWORD, `198.51.100.${each}`)).body['token'] as string);
  }
  const [second = '', ...rest] = later;
  clock.now += HOUR;
  assert.equal((await ask('GET', '/v1/me', { token: first })).status, 200, 'the first, seen again');
  clock.now += HOUR;
  const newest = (await signIn('Mariner', PASSWORD, '192.0.2.1')).body['token'] as string;
  assert.equal(await rows('sessions'), SESSIONS_KEPT);
  assert.equal((await ask('GET', '/v1/me', { token: second })).status, 401, 'the one seen longest ago');
  for (const token of [first, ...rest, newest]) assert.equal((await ask('GET', '/v1/me', { token })).status, 200);
});
