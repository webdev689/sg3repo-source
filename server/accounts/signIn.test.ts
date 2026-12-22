import assert from 'node:assert/strict';
import { test } from 'node:test';
import { PASSWORD, accounts } from './accountsForTests.ts';
import { ITERATIONS, NO_ONES_PASSWORD, hashPassword, passwordMatches } from './secrets.ts';

/** A password kept as an older deploy might have kept it: at `iterations`, in the same scheme. */
async function keptAt(password: string, iterations: number): Promise<string> {
  const salt = crypto.getRandomValues(new Uint8Array(16));
  const key = await crypto.subtle.importKey('raw', new TextEncoder().encode(password), 'PBKDF2', false, ['deriveBits']);
  const bits = await crypto.subtle.deriveBits({ name: 'PBKDF2', hash: 'SHA-256', salt, iterations }, key, 256);
  const base64 = (bytes: Uint8Array) => btoa(String.fromCharCode(...bytes));
  return `pbkdf2-sha256$${iterations}$${base64(salt)}$${base64(new Uint8Array(bits))}`;
}

test('a guest takes a username and password, and signs in with them from another browser', async () => {
  const { ask, guest, signIn } = accounts();
  const token = await guest();
  const before = await ask('GET', '/v1/me', { token });
  const named = await ask('POST', '/v1/register', { body: { username: 'Mariner', password: PASSWORD }, token });
  assert.equal(named.status, 200);
  const account = { ...(before.body['account'] as object), username: 'Mariner' };
  assert.deepEqual(named.body['account'], account, 'the same account, converted in place');
  assert.deepEqual((await ask('GET', '/v1/me', { token })).body['account'], account);
  const elsewhere = await signIn('mariner');
  assert.equal(elsewhere.status, 200);
  assert.notEqual(elsewhere.body['token'], token, 'a new session for a new browser');
  assert.deepEqual(elsewhere.body['account'], account);
});

test('a username is one however it is typed', async () => {
  const { ask, guest, named } = accounts();
  await named('Mariner');
  const taken = await ask('POST', '/v1/register', {
    body: { username: 'MARINER', password: PASSWORD },
    token: await guest(),
  });
  assert.deepEqual([taken.status, taken.body['error']], [409, 'That username is taken: choose another.']);
});

test('a guest taking two usernames at once keeps one', async () => {
  const { ask, guest } = accounts();
  const token = await guest();
  const both = await Promise.all(
    ['Mariner', 'Sailor'].map((username) =>
      ask('POST', '/v1/register', { body: { username, password: PASSWORD }, token }),
    ),
  );
  assert.deepEqual(both.map(({ status, body }) => [status, body['error']]).sort(), [
    [200, undefined],
    [409, 'This account already has a username: reload the page to see it.'],
  ]);
});

test("a name that only looks like another's is refused in words apart from a taken one", async () => {
  const { ask, guest, named } = accounts();
  await named('Mariner');
  const like = await ask('POST', '/v1/register', {
    body: { username: 'Mar1ner', password: PASSWORD },
    token: await guest(),
  });
  assert.deepEqual([like.status, like.body['error']], [409, "That name is too like another player's: choose another."]);
});

test('a username of the wrong shape, with a blocked word, or speaking for the game is refused before it is kept', async () => {
  const { ask, guest, rows } = accounts();
  const token = await guest();
  let asked = 0;
  // Each from an address of its own, so no limit stands in the way.
  const register = (username: string, password = PASSWORD) =>
    ask('POST', '/v1/register', { body: { username, password }, token, from: `198.51.100.${(asked += 1)}` });
  for (const username of ['ab', '1Mariner', 'Mari ner', 'x'.repeat(21)]) {
    const said = await register(username);
    assert.deepEqual(
      [said.status, said.body['error']],
      [400, 'Use 3 to 20 letters, digits or underscores, starting with a letter.'],
    );
  }
  for (const username of ['Admin_Ray', 'Stargrim', 'Gm_Ray']) {
    assert.deepEqual((await register(username)).body['error'], 'That name is not allowed: choose another.', username);
  }
  assert.equal((await register('Mariner', 'short')).body['error'], 'Use a password of 8 to 200 characters.');
  assert.equal((await register('Mariner', 'x'.repeat(201))).status, 400);
  assert.equal(
    (await ask('POST', '/v1/register', { body: { username: 'Mariner' }, token, from: '192.0.2.1' })).status,
    400,
  );
  const kept = await ask('GET', '/v1/me', { token });
  assert.deepEqual((kept.body['account'] as { username: unknown }).username, null);
  assert.equal(await rows('accounts'), 1);
});

test('a password is kept salted and matches only itself; the password kept for no one matches nothing', async () => {
  const kept = await hashPassword('correct horse');
  assert.match(kept, /^pbkdf2-sha256\$100000\$[A-Za-z0-9+/]{22}==\$[A-Za-z0-9+/]{43}=$/);
  assert.notEqual(kept, await hashPassword('correct horse'), 'each salt is its own');
  assert.equal(await passwordMatches('correct horse', kept), true);
  assert.equal(await passwordMatches('correct horsf', kept), false);
  for (const password of ['', 'correct horse', '\u0000'.repeat(8)])
    assert.equal(await passwordMatches(password, NO_ONES_PASSWORD), false, JSON.stringify(password));
});

test('a password kept in another scheme, or past what a Worker derives, matches nothing', async () => {
  const kept = await hashPassword('correct horse');
  assert.equal(await passwordMatches('correct horse', kept.replace('pbkdf2-sha256', 'pbkdf2-sha1')), false);
  assert.equal(await passwordMatches('correct horse', kept.replace('$100000$', `$${ITERATIONS + 1}$`)), false);
  assert.equal(await passwordMatches('correct horse', `${kept}$more`), false);
});

test("a password kept at fewer iterations is kept again at today's count when its owner signs in", async () => {
  const { deps, named, signIn } = accounts();
  await named('Mariner');
  const older = await keptAt(PASSWORD, 1000);
  await deps.database.prepare('UPDATE accounts SET password = ?1').bind(older).run();
  assert.equal((await signIn('Mariner', 'wrong password')).status, 401);
  const stored = () => deps.database.prepare('SELECT password FROM accounts').first<{ password: string }>();
  assert.equal((await stored())?.password, older, 'a wrong password changes nothing');
  assert.equal((await signIn('Mariner')).status, 200);
  const renewed = (await stored())?.password ?? '';
  assert.match(renewed, /^pbkdf2-sha256\$100000\$/);
  assert.equal(await passwordMatches(PASSWORD, renewed), true);
  assert.equal((await signIn('Mariner')).status, 200, 'and still signs in');
});

test('a wrong password and a name no one holds are refused in the same words, after the same hashing', async (context) => {
  const { named, signIn } = accounts();
  await named('Mariner');
  const derived = context.mock.method(crypto.subtle, 'deriveBits');
  const iterations = () => derived.mock.calls.map((call) => (call.arguments[0] as { iterations: number }).iterations);
  const wrong = await signIn('Mariner', 'wrong password');
  const hashedWrong = iterations();
  derived.mock.resetCalls();
  const unknown = await signIn('Nobody');
  assert.deepEqual([wrong.status, wrong.body], [401, { error: 'Wrong username or password: try again.' }]);
  assert.deepEqual([unknown.status, unknown.body], [wrong.status, wrong.body]);
  assert.deepEqual([hashedWrong, iterations()], [[ITERATIONS], [ITERATIONS]], 'a name no one holds takes as long');
});

test('a password longer than any account can hold signs in no one, though it begins with the right one', async () => {
  const { ask, guest, signIn } = accounts();
  const password = 'p'.repeat(200);
  const token = await guest();
  assert.equal((await ask('POST', '/v1/register', { body: { username: 'Mariner', password }, token })).status, 200);
  const longer = await signIn('Mariner', `${password}more`);
  assert.deepEqual([longer.status, longer.body['error']], [401, 'Wrong username or password: try again.']);
  assert.equal((await signIn('Mariner', password)).status, 200);
});

test('a name no account can hold is refused before it is counted by name or hashed', async () => {
  const { rows, signIn } = accounts();
  const refused = await signIn('no such name!');
  assert.deepEqual([refused.status, refused.body['error']], [401, 'Wrong username or password: try again.']);
  const counted = await rows("limits WHERE key LIKE 'name:%'");
  assert.equal(counted, 0, 'no count was kept by that name');
});

test('guesses at one name from one address are slowed, but its owner elsewhere still signs in', async () => {
  const { named, signIn } = accounts();
  await named('Mariner');
  for (let guess = 0; guess < 10; guess++)
    assert.equal((await signIn('Mariner', `guess ${guess}`, '198.51.100.1')).status, 401);
  assert.equal((await signIn('Mariner', PASSWORD, '198.51.100.1')).status, 429, 'the guessing address waits');
  assert.equal((await signIn('Mariner', PASSWORD, '198.51.100.2')).status, 200, 'the owner, elsewhere, signs in');
});

test('guesses at one name from the /64s of one IPv6 /48 share its ten', async () => {
  const { named, signIn } = accounts();
  await named('Mariner');
  for (let net = 0; net < 10; net++)
    assert.equal((await signIn('Mariner', 'wrong password', `2001:db8:4c:${net.toString(16)}::1`)).status, 401);
  assert.equal((await signIn('Mariner', PASSWORD, '2001:db8:4c:ff::1')).status, 429, 'another /64 of the same /48');
  assert.equal((await signIn('Mariner', PASSWORD, '2001:db8:4d::1')).status, 200, 'the owner, in another /48');
});

test('sign-ins from the /64s of one IPv6 /48 meet a ceiling of their own', async () => {
  const { signIn } = accounts();
  const tries = Array.from({ length: 40 }, (_slot, each) =>
    signIn(`Name${each}`, PASSWORD, `2001:db8:4c:${(each % 4).toString(16)}::1`),
  );
  for (const tried of await Promise.all(tries)) assert.equal(tried.status, 401);
  assert.equal((await signIn('Mariner', PASSWORD, '2001:db8:4c:ff::1')).status, 429, 'another /64 of the same /48');
  assert.equal((await signIn('Mariner', PASSWORD, '2001:db8:4d::1')).status, 401, 'another /48 is not slowed');
});

test('guesses at one name are counted as one however its letters are typed', async () => {
  const { named, signIn } = accounts();
  await named('Mariner');
  for (let guess = 0; guess < 10; guess++)
    await signIn(guess % 2 === 0 ? 'mariner' : 'MARINER', `guess ${guess}`, '198.51.100.1');
  assert.equal((await signIn('Mariner', PASSWORD, '198.51.100.1')).status, 429);
});

test('guesses at one name from many addresses meet a ceiling', async () => {
  const { named, signIn } = accounts();
  await named('Mariner');
  const guesses = Array.from({ length: 100 }, (_slot, each) => signIn('Mariner', 'wrong password', `198.51.${each}.1`));
  for (const guessed of await Promise.all(guesses)) assert.equal(guessed.status, 401);
  assert.equal((await signIn('Mariner', PASSWORD, '192.0.2.1')).status, 429, 'the 101st, from a new address');
  assert.equal((await signIn('Other', PASSWORD, '192.0.2.1')).status, 401, 'other names are not slowed');
});

test('one address is slowed after twenty sign-ins in ten minutes, whatever names it tries', async () => {
  const { clock, signIn } = accounts();
  const tries = await Promise.all(Array.from({ length: 20 }, (_slot, each) => signIn(`Name${each}`)));
  for (const tried of tries) assert.equal(tried.status, 401);
  assert.equal((await signIn('Mariner')).status, 429);
  assert.equal((await signIn('Mariner', PASSWORD, '198.51.100.1')).status, 401, 'another address is not');
  clock.now += 10 * 60_000;
  assert.equal((await signIn('Mariner')).status, 401, 'the next window');
});

test('sign-ins are counted at Cloudflare by address first, before the database is reached', async () => {
  const { deps, named, signIn } = accounts();
  await named('Mariner');
  const counts = new Map<string, number>();
  let statements = 0;
  const { database } = deps;
  Object.assign(deps, {
    signIns: {
      limit: ({ key }: { key: string }) => {
        counts.set(key, (counts.get(key) ?? 0) + 1);
        return Promise.resolve({ success: (counts.get(key) ?? 0) <= 2 });
      },
    },
    database: { ...database, prepare: (sql: string) => ((statements += 1), database.prepare(sql)) },
  });
  assert.equal((await signIn('Mariner', PASSWORD, '2001:db8:4c:1::1')).status, 200);
  assert.equal((await signIn('Mariner', PASSWORD, '2001:db8:4c:1::2')).status, 200, 'the same /64');
  const before = statements;
  const slowed = await signIn('Mariner', PASSWORD, '2001:db8:4c:1::3');
  assert.deepEqual([slowed.status, slowed.body['error']], [429, 'Too many sign-ins from here: wait a minute.']);
  assert.equal(slowed.response.headers.get('Retry-After'), '60');
  assert.equal(statements, before, 'refused before the database is asked');
  assert.equal((await signIn('Mariner', PASSWORD, '2001:db8:4c:2::1')).status, 200, 'another network');
  assert.deepEqual([...counts.keys()], ['2001:db8:4c:1::/64', '2001:db8:4c:2::/64']);
});

test('a refused ask says how long to wait, in words and in seconds', async () => {
  const { clock, signIn } = accounts();
  clock.now = 10 * 60_000 * 1000;
  await Promise.all(Array.from({ length: 20 }, () => signIn('Mariner')));
  clock.now += 3 * 60_000 + 30_000;
  const slowed = await signIn('Mariner');
  assert.deepEqual([slowed.status, slowed.body['error']], [429, 'Too many tries: wait 7 minutes.']);
  assert.equal(slowed.response.headers.get('Retry-After'), String(6 * 60 + 30));
});

/** Accounts where guests, each made where new guests are not yet counted out, try a name that is refused. */
function namesTried() {
  const { ask } = accounts();
  let guests = 0;
  const guest = async () => (await ask('POST', '/v1/guest', { from: `192.0.2.${++guests}` })).body['token'] as string;
  const tryName = async (token: string, from: string) =>
    (await ask('POST', '/v1/register', { body: { username: 'x', password: PASSWORD }, token, from })).status;
  return { guest, tryName };
}

test('guests who share an address each have their own ten tries at a username an hour, sixty in all', async () => {
  const { guest, tryName } = namesTried();
  const home = '198.51.100.7';
  for (let each = 0; each < 6; each++) {
    const token = await guest();
    for (let tries = 0; tries < 10; tries++) assert.equal(await tryName(token, home), 400);
    // tried on past its own ten, one guest spends none of what the others there have left
    if (!each) for (let more = 0; more < 5; more++) assert.equal(await tryName(token, home), 429);
  }
  assert.equal(await tryName(await guest(), home), 429, 'the sixty-first from the address');
  assert.equal(await tryName(await guest(), '198.51.100.8'), 400, 'another address');
});

test('guests try usernames at most 120 times an hour from the /64s of one IPv6 /48', async () => {
  const { guest, tryName } = namesTried();
  for (let each = 0; each < 12; each++) {
    const token = await guest();
    for (let tries = 0; tries < 10; tries++)
      assert.equal(await tryName(token, `2001:db8:4c:${each.toString(16)}::1`), 400);
  }
  assert.equal(await tryName(await guest(), '2001:db8:4c:ff::1'), 429, 'another /64 of the same /48');
  assert.equal(await tryName(await guest(), '2001:db8:4d::1'), 400, 'another /48');
});

test('one guest tries usernames at most ten times an hour, however many networks it asks from', async () => {
  const { ask, guest } = accounts();
  const token = await guest();
  const tryName = async (from: string, guestToken = token) =>
    (await ask('POST', '/v1/register', { body: { username: 'x', password: PASSWORD }, token: guestToken, from }))
      .status;
  for (let each = 0; each < 10; each++) assert.equal(await tryName(`198.51.100.${each}`), 400);
  assert.equal(await tryName('192.0.2.1'), 429, 'a new network');
  assert.equal(await tryName('192.0.2.1', await guest()), 400, 'another guest');
});
