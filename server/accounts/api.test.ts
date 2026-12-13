import assert from 'node:assert/strict';
import { test } from 'node:test';
import { API, accounts } from './accountsForTests.ts';
import { handle } from './api.ts';
import { BODY_MOST, bodyOf } from './http.ts';
import { HOUR } from './limits.ts';
import { ROUTES } from './routes.ts';
import { SESSION_IDLE_MS } from './sessions.ts';

test('every route declares its method, path, who may ask, and its limits, as this table shows', () => {
  const shown = ROUTES.map((route) => [
    `${route.method} ${route.path}`,
    route.auth,
    route.atCloudflare === null ? '' : `Cloudflare's ${route.atCloudflare} by address`,
    route.limits.map((limit) => `${limit.kind} by ${limit.by}: ${limit.most} in ${limit.window / 60_000} min`),
  ]);
  assert.deepEqual(shown, [
    ['GET /v1/health', 'none', '', []],
    ['POST /v1/guest', 'none', '', ['guest by network: 10 in 60 min', 'guests by everywhere: 500 in 60 min']],
    ['GET /v1/me', 'live', "Cloudflare's tokens by address", []],
    ['POST /v1/register', 'guest', "Cloudflare's tokens by address", ['register by address: 10 in 60 min']],
    [
      'POST /v1/login',
      'none',
      "Cloudflare's signIns by address",
      [
        'login by address: 20 in 10 min',
        'logins by network: 40 in 10 min',
        'name by name at network: 10 in 10 min',
        'name by name: 100 in 10 min',
      ],
    ],
    ['POST /v1/logout', 'token', "Cloudflare's tokens by address", []],
    ['POST /v1/ticket', 'live', "Cloudflare's tokens by address", ['ticket by account: 600 in 60 min']],
  ]);
});

test('a limit by account sits only on a route that knows the account', () => {
  for (const route of ROUTES.filter((each) => each.limits.some((limit) => limit.by === 'account')))
    assert.ok(route.auth === 'live' || route.auth === 'guest', route.path);
});

test('every route that needs a session refuses a request without one, or with a token that is none', async () => {
  const { ask } = accounts();
  for (const route of ROUTES.filter((each) => each.auth !== 'none')) {
    const none = await ask(route.method, route.path);
    assert.deepEqual([none.status, none.body['error']], [401, 'You are not signed in: sign in first.'], route.path);
    if (route.auth === 'token') continue;
    assert.equal((await ask(route.method, route.path, { token: 'f'.repeat(64) })).status, 401, route.path);
  }
});

test("every route for a live session refuses a named account's lapsed session, in words that say so", async () => {
  for (const route of ROUTES.filter((each) => each.auth === 'live' || each.auth === 'guest')) {
    const { ask, clock, named } = accounts();
    const token = await named('Mariner');
    clock.now += SESSION_IDLE_MS + HOUR;
    const body = route.method === 'POST' ? { room: 'test-a' } : undefined;
    const lapsed = await ask(route.method, route.path, { token, body });
    assert.deepEqual(
      [lapsed.status, lapsed.body['error']],
      [401, 'Your sign-in lapsed after 30 days away: sign in again.'],
    );
  }
});

test('a route for guests refuses an account that has a username', async () => {
  const { ask, named } = accounts();
  const token = await named('Mariner');
  for (const route of ROUTES.filter((each) => each.auth === 'guest')) {
    const refused = await ask(route.method, route.path, {
      token,
      body: { username: 'Other', password: 'long enough' },
    });
    assert.deepEqual(
      [refused.status, refused.body['error']],
      [409, 'This account already has a username: reload the page to see it.'],
      route.path,
    );
  }
});

test('an unknown address is not found, and a known one asked the wrong way names the right one', async () => {
  const { ask } = accounts();
  assert.deepEqual((await ask('GET', '/v1/nothing')).status, 404);
  const wrong = await ask('GET', '/v1/guest');
  assert.deepEqual([wrong.status, wrong.body['error']], [405, 'Use POST for this address.']);
  assert.equal(wrong.response.headers.get('Allow'), 'POST, OPTIONS');
});

test('any page may ask, and no answer is kept in a cache', async () => {
  const { ask } = accounts();
  const preflight = await ask('OPTIONS', '/v1/login');
  assert.equal(preflight.status, 204);
  assert.equal(preflight.response.headers.get('Access-Control-Allow-Headers'), 'Authorization, Content-Type');
  for (const answer of [preflight, await ask('POST', '/v1/guest'), await ask('GET', '/v1/me')]) {
    assert.equal(answer.response.headers.get('Access-Control-Allow-Origin'), '*');
    assert.equal(answer.response.headers.get('Cache-Control'), 'no-store');
  }
});

test('a page on any origin may read how long a refusal asks it to wait', async () => {
  const { ask } = accounts();
  for (let each = 0; each < 10; each++) await ask('POST', '/v1/guest');
  const slowed = await ask('POST', '/v1/guest');
  assert.equal(slowed.status, 429);
  assert.equal(slowed.response.headers.get('Access-Control-Expose-Headers'), 'Retry-After');
});

test('health names the commit the deploy stamped, so the deploy can tell its own code answers', async () => {
  const { deps } = accounts();
  const answer = await handle(new Request(`${API}/v1/health`), { ...deps, commit: 'abc123' });
  assert.deepEqual(await answer.json(), { ok: true, commit: 'abc123' });
});

test('a write a constraint refuses is answered 409, and any other failure 500, both as plain JSON', async (t) => {
  const logged = t.mock.method(console, 'error', () => undefined);
  const { ask, deps } = accounts();
  const failing = (message: string) => ({
    ...deps.database,
    prepare: () => {
      throw new Error(message);
    },
  });
  Object.assign(deps, { database: failing('UNIQUE constraint failed: accounts.id') });
  const raced = await ask('POST', '/v1/guest');
  assert.deepEqual(
    [raced.status, raced.body],
    [409, { error: 'Someone else changed that at the same moment: try again.' }],
  );
  Object.assign(deps, { database: failing('the database is not answering') });
  const failed = await ask('POST', '/v1/guest');
  assert.deepEqual([failed.status, failed.body], [500, { error: 'Something went wrong: try again.' }]);
  assert.equal(failed.response.headers.get('Access-Control-Allow-Origin'), '*');
  assert.equal(logged.mock.callCount(), 2, 'each is logged');
});

test('a body past its cap is refused, whether its length is declared or only counted', async () => {
  const fits = JSON.stringify({ username: 'x'.repeat(BODY_MOST - 20) });
  const over = JSON.stringify({ username: 'x'.repeat(BODY_MOST) });
  const post = (body: string | ReadableStream<Uint8Array>, headers: Record<string, string> = {}) =>
    new Request(API, { method: 'POST', body, headers, duplex: 'half' });
  const streamed = (text: string) => {
    const bytes = new TextEncoder().encode(text);
    return new ReadableStream<Uint8Array>({
      start(controller) {
        for (let offset = 0; offset < bytes.length; offset += 500)
          controller.enqueue(bytes.slice(offset, offset + 500));
        controller.close();
      },
    });
  };
  assert.notEqual(await bodyOf(post(fits)), null);
  assert.equal(await bodyOf(post(over)), null);
  assert.equal(await bodyOf(post('{}', { 'Content-Length': String(BODY_MOST + 1) })), null, 'declared too long');
  assert.notEqual(await bodyOf(post(streamed(fits))), null);
  assert.equal(await bodyOf(post(streamed(over))), null, 'no length declared: counted as it comes');
  assert.equal(await bodyOf(post('[1, 2]')), null, 'no object');
  assert.equal(await bodyOf(post('not json')), null);
});

test('every route that reads a token is counted at Cloudflare by address first, before the database is reached', async () => {
  const { ask, deps } = accounts();
  const keys = new Set<string>();
  let statements = 0;
  const { database } = deps;
  Object.assign(deps, {
    tokens: { limit: ({ key }: { key: string }) => (keys.add(key), Promise.resolve({ success: false })) },
    database: { ...database, prepare: (sql: string) => ((statements += 1), database.prepare(sql)) },
  });
  for (const route of ROUTES.filter((each) => each.auth !== 'none')) {
    const slowed = await ask(route.method, route.path, { token: 'f'.repeat(64), from: '2001:db8:4c:1::1' });
    assert.deepEqual(
      [slowed.status, slowed.body['error']],
      [429, 'Too many tries from here: wait a minute.'],
      route.path,
    );
  }
  assert.equal(statements, 0, 'refused before the database is asked');
  assert.deepEqual([...keys], ['2001:db8:4c:1::/64']);
});
