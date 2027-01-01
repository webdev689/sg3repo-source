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
    route.atCloudflare === null
      ? ''
      : `Cloudflare's ${route.atCloudflare} by ${route.atCloudflare === 'chats' ? 'network' : 'address'}`,
    route.limits.map((limit) => `${limit.kind} by ${limit.by}: ${limit.most} in ${limit.window / 60_000} min`),
  ]);
  assert.deepEqual(shown, [
    ['GET /v1/health', 'none', '', []],
    [
      'POST /v1/guest',
      'none',
      "Cloudflare's signIns by address",
      ['guest by network: 10 in 60 min', 'guests by everywhere: 500 in 60 min'],
    ],
    ['GET /v1/me', 'live', "Cloudflare's tokens by address", []],
    ['GET /v1/commanders', 'live', "Cloudflare's tokens by address", []],
    ['POST /v1/commanders/delete', 'live', "Cloudflare's tokens by address", ['delete by account: 60 in 60 min']],
    ['POST /v1/union', 'live', "Cloudflare's tokens by address", []],
    ['POST /v1/crew', 'live', "Cloudflare's tokens by address", []],
    [
      'POST /v1/register',
      'guest',
      "Cloudflare's tokens by address",
      ['register by account: 10 in 60 min', 'register by address: 60 in 60 min', 'registers by network: 120 in 60 min'],
    ],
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
    ['POST /v1/logout/everywhere', 'live', "Cloudflare's tokens by address", []],
    ['POST /v1/password', 'live', "Cloudflare's tokens by address", ['proving by account: 10 in 10 min']],
    ['POST /v1/account/delete', 'live', "Cloudflare's tokens by address", ['proving by account: 10 in 10 min']],
    ['POST /v1/discord/start', 'live', "Cloudflare's tokens by address", ['proving by account: 10 in 10 min']],
    ['GET /v1/discord/callback', 'none', "Cloudflare's signIns by address", ['discord by address: 20 in 10 min']],
    ['POST /v1/discord/finish', 'live', "Cloudflare's tokens by address", []],
    ['POST /v1/ticket', 'live', "Cloudflare's tokens by address", ['ticket by account: 900 in 60 min']],
    ['POST /v1/social', 'live', "Cloudflare's tokens by address", []],
    ['POST /v1/chat', 'live', "Cloudflare's chats by network", []],
    ['POST /v1/chat/report', 'live', "Cloudflare's tokens by address", ['report by account: 20 in 60 min']],
    ['GET /v1/war', 'live', "Cloudflare's tokens by address", []],
    ['POST /v1/council', 'live', "Cloudflare's tokens by address", ['council by account: 30 in 1 min']],
    ['POST /v1/orbit', 'live', "Cloudflare's tokens by address", []],
    ['POST /v1/social/ask', 'live', "Cloudflare's tokens by address", ['social by account: 60 in 60 min']],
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

/** The game's page on this machine, which the accounts allow while a deploy lists no page of its own. */
const PAGE = 'http://127.0.0.1:5173';

test("a page elsewhere is refused before anything is counted, so it cannot spend its visitors' addresses", async () => {
  const { ask, deps } = accounts();
  let [counted, statements] = [0, 0];
  const counting = { limit: () => ((counted += 1), Promise.resolve({ success: true })) };
  const { database } = deps;
  Object.assign(deps, {
    signIns: counting,
    tokens: counting,
    database: { ...database, prepare: (sql: string) => ((statements += 1), database.prepare(sql)) },
  });
  // A page's simple request: no preflight comes first, so the answer is all that can refuse it.
  const plain = { 'Content-Type': 'text/plain;charset=UTF-8' };
  for (const Origin of ['https://elsewhere.test', 'null', 'http://localhost.elsewhere.test']) {
    for (const [path, body] of [
      ['/v1/login', { username: 'Mariner', password: 'guess guess' }],
      ['/v1/guest', undefined],
    ] as const) {
      const refused = await ask('POST', path, { body, headers: { ...plain, Origin } });
      assert.deepEqual(
        [refused.status, refused.body['error']],
        [403, 'Not a page of the game: play on the game’s own page.'],
        `${Origin} ${path}`,
      );
      assert.equal(refused.response.headers.get('Access-Control-Allow-Origin'), null, 'nor may it read the refusal');
    }
  }
  assert.deepEqual([counted, statements], [0, 0]);
});

test("the game's page is answered as its own, never kept, and may read how long a refusal asks it to wait", async () => {
  const { ask } = accounts();
  const asked = await ask('POST', '/v1/guest', { headers: { Origin: PAGE } });
  assert.equal(asked.status, 200);
  for (let each = 1; each < 10; each++) await ask('POST', '/v1/guest', { headers: { Origin: PAGE } });
  const slowed = await ask('POST', '/v1/guest', { headers: { Origin: PAGE } });
  assert.equal(slowed.status, 429);
  for (const answer of [asked, slowed]) {
    assert.equal(answer.response.headers.get('Access-Control-Allow-Origin'), PAGE);
    assert.equal(answer.response.headers.get('Vary'), 'Origin');
    assert.equal(answer.response.headers.get('Cache-Control'), 'no-store');
  }
  assert.equal(slowed.response.headers.get('Access-Control-Expose-Headers'), 'Retry-After');
  assert.ok(Number(slowed.response.headers.get('Retry-After')) > 0);
});

test("the game's page is let ask with its token, and a page elsewhere is not", async () => {
  const { ask } = accounts();
  const preflight = await ask('OPTIONS', '/v1/ticket', { headers: { Origin: PAGE } });
  assert.equal(preflight.status, 204);
  assert.equal(preflight.response.headers.get('Access-Control-Allow-Origin'), PAGE);
  assert.equal(preflight.response.headers.get('Access-Control-Allow-Headers'), 'Authorization, Content-Type');
  assert.equal(preflight.response.headers.get('Access-Control-Allow-Methods'), 'GET, POST, OPTIONS');
  const elsewhere = await ask('OPTIONS', '/v1/ticket', { headers: { Origin: 'https://elsewhere.test' } });
  assert.equal(elsewhere.status, 403);
  assert.equal(elsewhere.response.headers.get('Access-Control-Allow-Origin'), null);
});

test('a deploy lists the pages it allows, and then no other, the loopback address included', async () => {
  const { ask, deps } = accounts();
  Object.assign(deps, { pages: 'https://other.test https://game.test' });
  assert.equal((await ask('POST', '/v1/guest', { headers: { Origin: 'https://game.test' } })).status, 200);
  assert.equal((await ask('POST', '/v1/guest', { headers: { Origin: PAGE } })).status, 403);
});

test('a request with no origin, as a script sends, is answered for no page', async () => {
  const { ask } = accounts();
  const answer = await ask('POST', '/v1/guest');
  assert.equal(answer.status, 200);
  assert.equal(answer.response.headers.get('Access-Control-Allow-Origin'), null);
});

test('a request with no token spends no count, so a page elsewhere cannot spend one with an image', async () => {
  const { ask, deps } = accounts();
  let counted = 0;
  Object.assign(deps, { tokens: { limit: () => ((counted += 1), Promise.resolve({ success: true })) } });
  for (const route of ROUTES.filter((each) => each.auth !== 'none'))
    assert.equal((await ask(route.method, route.path)).status, 401, route.path);
  assert.equal(counted, 0);
});

test('health names the commit the deploy stamped, and whether Discord sign-in is set up', async () => {
  const { deps } = accounts();
  const answer = await handle(new Request(`${API}/v1/health`), { ...deps, commit: 'abc123' });
  assert.deepEqual(await answer.json(), { ok: true, commit: 'abc123', discord: false });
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
  const failed = await ask('POST', '/v1/guest', { headers: { Origin: PAGE } });
  assert.deepEqual([failed.status, failed.body], [500, { error: 'Sign-in failed on our side: try again soon.' }]);
  assert.equal(failed.response.headers.get('Access-Control-Allow-Origin'), PAGE, 'which the page may read');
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
  for (const route of ROUTES.filter((each) => each.auth !== 'none' && each.atCloudflare !== 'chats')) {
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

test('every route Cloudflare counts is counted by network too, once its address count allows it', async () => {
  const { ask, deps } = accounts();
  const counts = new Map<string, number>();
  let statements = 0;
  const { database } = deps;
  const network = {
    limit: ({ key }: { key: string }) => {
      counts.set(key, (counts.get(key) ?? 0) + 1);
      return Promise.resolve({ success: (counts.get(key) ?? 0) <= 2 });
    },
  };
  Object.assign(deps, {
    networks: network,
    chats: network,
    database: { ...database, prepare: (sql: string) => ((statements += 1), database.prepare(sql)) },
  });
  for (const route of ROUTES.filter((each) => each.atCloudflare !== null)) {
    counts.clear();
    const from = (address: string) => ask(route.method, route.path, { token: 'f'.repeat(64), from: address });
    for (const address of ['2001:db8:4c:1::1', '2001:db8:4c:2::1'])
      assert.notEqual((await from(address)).status, 429, `${route.path} from ${address}`);
    const before = statements;
    const slowed = await from('2001:db8:4c:3::1');
    assert.equal(slowed.status, 429, `${route.path}: a third /64 of the same /48`);
    assert.equal(statements, before, 'refused before the database is asked');
    assert.notEqual((await from('2001:db8:4d::1')).status, 429, 'another /48');
    assert.deepEqual([...counts.keys()], ['2001:db8:4c::/48', '2001:db8:4d::/48']);
  }
});

test("an ask Cloudflare's count by address refuses spends none of its network's", async () => {
  const { ask, deps } = accounts();
  let counted = 0;
  Object.assign(deps, {
    signIns: { limit: () => Promise.resolve({ success: false }) },
    networks: { limit: () => ((counted += 1), Promise.resolve({ success: true })) },
  });
  assert.equal((await ask('POST', '/v1/guest')).status, 429);
  assert.equal(counted, 0);
});

test('open chat never spends the count everything else at its address shares', async () => {
  const { ask, deps } = accounts();
  const spent: string[] = [];
  const count = (name: string) => ({ limit: () => (spent.push(name), Promise.resolve({ success: true })) });
  Object.assign(deps, { tokens: count('tokens'), networks: count('networks'), chats: count('chats') });
  await ask('POST', '/v1/chat', { token: 'f'.repeat(64) });
  assert.deepEqual(spent, ['chats']);
});
