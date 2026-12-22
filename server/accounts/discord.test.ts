import assert from 'node:assert/strict';
import { test } from 'node:test';
import { API, PASSWORD, accounts } from './accountsForTests.ts';
import { DISCORD_MS } from './discord.ts';

const PAGE = 'http://localhost:5173';
const BACK = `${PAGE}/?rooms=ws://127.0.0.1:8787`;
const TOKEN = /^[0-9a-f]{64}$/;

/** Accounts with a Discord app that answers for whichever Discord user the test sets, and the steps of a sign-in. */
function world() {
  const user = { id: '80351110224678912' };
  const app = (input: string | URL | Request): Promise<Response> => {
    const url = String(input instanceof Request ? input.url : input);
    if (url.endsWith('/oauth2/token')) return Promise.resolve(Response.json({ access_token: 'granted' }));
    if (url.endsWith('/users/@me')) return Promise.resolve(Response.json(user));
    return Promise.resolve(new Response(null, { status: 404 }));
  };
  const made = accounts({ id: 'app-id', secret: 'app-secret', fetch: app });
  const { ask } = made;
  const start = (token: string, body: Record<string, unknown> = {}) =>
    ask('POST', '/v1/discord/start', { token, body: { back: BACK, ...body }, headers: { Origin: PAGE } });
  /** To Discord and back: the state that went out, the page's nonce, and what the page finds in its address. */
  const through = async (token: string, body: Record<string, unknown> = {}, code = 'code=a-code') => {
    const started = await start(token, body);
    assert.equal(started.status, 200, JSON.stringify(started.body));
    const to = new URL(started.body['to'] as string);
    assert.equal(to.origin + to.pathname, 'https://discord.com/oauth2/authorize');
    assert.equal(to.searchParams.get('redirect_uri'), `${API}/v1/discord/callback`);
    assert.equal(to.searchParams.get('scope'), 'identify');
    const state = to.searchParams.get('state') ?? '';
    const came = await comeBack(state, code);
    assert.equal(came.status, 302);
    const back = new URL(came.headers.get('Location') ?? '');
    const said = new URLSearchParams(back.hash.slice(1));
    back.hash = '';
    assert.equal(back.href, BACK, 'back to the very page that asked');
    return { state, said, nonce: started.body['nonce'] as string, code: said.get('code') ?? '' };
  };
  const comeBack = async (state: string, code = 'code=a-code') => {
    const { handle } = await import('./api.ts');
    return handle(new Request(`${API}/v1/discord/callback?${code}&state=${state}`), made.deps);
  };
  const finish = (token: string, given: { code: string; nonce: string }) =>
    ask('POST', '/v1/discord/finish', { token, body: { code: given.code, nonce: given.nonce } });
  const signInWith = async (token: string) => finish(token, await through(token));
  const whose = async (token: string) => (await ask('GET', '/v1/me', { token })).body;
  return { ...made, user, start, through, comeBack, finish, signInWith, whose };
}

test('Discord links to the guest that asks, and signs in to that account from any browser after', async () => {
  const { guest, signInWith, whose, user } = world();
  const first = await guest();
  const linked = await signInWith(first);
  assert.equal(linked.status, 200);
  assert.equal(linked.body['token'], undefined, 'the guest keeps its own session, and what it has played');
  const account = (await whose(first))['account'] as { id: string };
  assert.deepEqual(account, { id: account.id, username: null, discord: true });

  const elsewhere = await signInWith(await guest());
  assert.match(elsewhere.body['token'] as string, TOKEN);
  assert.deepEqual(elsewhere.body['account'], account);
  assert.deepEqual((await whose(elsewhere.body['token'] as string))['account'], account);

  user.id = '41771983423143937';
  const other = await guest();
  assert.equal((await signInWith(other)).body['token'], undefined, "another Discord links that browser's own guest");
  assert.notEqual(((await whose(other))['account'] as { id: string }).id, account.id);
});

test('linking from Settings never leaves the account that asks for another', async () => {
  const { guest, named, start, through, finish, signInWith, whose } = world();
  await signInWith(await guest());
  const mariner = await named('Mariner');
  assert.equal((await start(mariner, { link: true })).status, 403, 'a named account shows its password first');
  assert.equal((await start(mariner, { link: true, password: 'not the one' })).status, 403);
  const link = { link: true, password: PASSWORD };
  const refused = await finish(mariner, await through(mariner, link));
  assert.equal(refused.status, 409);
  assert.match(refused.body['error'] as string, /linked to another Stargrim account/);
  assert.equal(((await whose(mariner))['account'] as { discord: boolean }).discord, false);
});

test('an account keeps the one Discord it linked', async () => {
  const { named, through, finish, user } = world();
  const token = await named('Mariner');
  const link = { link: true, password: PASSWORD };
  assert.equal((await finish(token, await through(token, link))).status, 200);
  user.id = '41771983423143937';
  const second = await finish(token, await through(token, link));
  assert.equal(second.status, 409);
  assert.match(second.body['error'] as string, /already linked/);
});

test('a state and a code are each used once, by the browser that began, and lapse', async () => {
  const { guest, through, comeBack, finish, clock } = world();
  const token = await guest();
  const used = await through(token);
  assert.equal((await comeBack(used.state)).status, 400, 'a state used');
  assert.equal((await finish(token, { code: used.state, nonce: used.nonce })).status, 400, 'a state is no code');
  assert.equal((await finish(token, { code: used.code, nonce: 'f'.repeat(64) })).status, 400, "another's nonce");
  assert.equal((await finish(token, used)).status, 400, 'a code tried with the wrong nonce is spent');
  const late = await through(token);
  clock.now += DISCORD_MS;
  assert.equal((await finish(token, late)).status, 400, 'a code lapses');
});

test("no one can link another player's Discord to their own account, nor take their sign-in", async () => {
  const { guest, through, finish, whose } = world();
  const [attacker, victim] = [await guest(), await guest()];
  // The victim opens the address the attacker's page was given, and approves: their browser comes back with the code.
  const came = await through(attacker);
  assert.equal((await finish(victim, { code: came.code, nonce: '' })).status, 400);
  assert.equal(((await whose(attacker))['account'] as { discord: boolean }).discord, false);
  const again = await through(attacker);
  assert.equal((await finish(victim, again)).status, 400, 'nor with the nonce, from another account');
});

test('a refusal on the way says so on the page, and a sign-in is asked only from a page of the game', async () => {
  const { ask, guest, start, through } = world();
  const token = await guest();
  assert.equal((await through(token, {}, 'error=access_denied')).said.get('discord'), 'cancelled');
  assert.equal((await start(token, { back: 'https://elsewhere.test/' })).status, 400);
  assert.equal((await start(token, { back: 'no address' })).status, 400);
  assert.equal((await ask('POST', '/v1/discord/start', { token, body: { back: BACK } })).status, 400, 'no page asks');
  const without = accounts();
  const unset = await without.ask('POST', '/v1/discord/start', {
    token: await without.guest(),
    body: { back: BACK },
    headers: { Origin: PAGE },
  });
  assert.equal(unset.status, 503);
});

test('Discord failing to answer links nothing', async () => {
  const made = accounts({
    id: 'app-id',
    secret: 'app-secret',
    fetch: () => Promise.reject(new Error('Discord is down')),
  });
  const token = await made.guest();
  const headers = { Origin: PAGE };
  const started = await made.ask('POST', '/v1/discord/start', { token, body: { back: BACK }, headers });
  const state = new URL(started.body['to'] as string).searchParams.get('state') ?? '';
  const came = await made.ask('GET', `/v1/discord/callback?code=c&state=${state}`);
  assert.match(came.response.headers.get('Location') ?? '', /#discord=failed$/);
});

test('an account Discord keeps takes a username with no password, and may set one later; a plain guest may not', async () => {
  const { ask, guest, signIn, signInWith, whose } = world();
  const token = await guest();
  const register = (session: string) => ask('POST', '/v1/register', { token: session, body: { username: 'Mariner' } });
  assert.equal((await register(token)).status, 400, 'its session is not yet all there is');
  await signInWith(token);
  assert.equal((await register(token)).status, 200);
  const { hasPassword, asksPassword } = await whose(token);
  assert.deepEqual([hasPassword, asksPassword], [false, false]);
  assert.equal((await signIn('Mariner')).status, 401, 'no password signs in to it');
  assert.equal((await ask('POST', '/v1/password', { token, body: { password: PASSWORD } })).status, 200);
  assert.equal((await signIn('Mariner')).status, 200);
  assert.deepEqual([(await whose(token))['hasPassword'], (await whose(token))['asksPassword']], [true, true]);
});

test("a browser found signed in links no one's Discord to the account without its password, however it asks", async () => {
  const { ask, guest, start, whose } = world();
  const token = await guest();
  await ask('POST', '/v1/register', { token, body: { username: 'Mariner', password: PASSWORD } });
  for (const link of [true, false]) {
    assert.equal((await start(token, { link })).status, 403, `link ${link}`);
    assert.equal((await start(token, { link, password: PASSWORD })).status, 200, `link ${link}, shown`);
  }
  assert.equal(((await whose(token))['account'] as { discord: boolean }).discord, false);
});
