import assert from 'node:assert/strict';
import { test } from 'node:test';
import { PASSWORD, accounts } from './accountsForTests.ts';
import { keepSave } from './saves.ts';
import { hashOf } from './secrets.ts';

const NEW = 'a new password';

test('a password changes only with the one before, and signs out every other browser', async () => {
  const { ask, named, signIn } = accounts();
  const token = await named('Mariner');
  const other = (await signIn('Mariner')).body['token'] as string;
  const change = (body: unknown) => ask('POST', '/v1/password', { token, body });
  assert.equal((await change({ password: NEW })).status, 403);
  assert.equal((await change({ password: NEW, current: 'not the one' })).status, 403);
  assert.equal((await change({ password: 'short', current: PASSWORD })).status, 400);
  assert.equal((await signIn('Mariner')).status, 200, 'a refused change changes nothing');
  assert.equal((await change({ password: NEW, current: PASSWORD })).status, 200);
  assert.equal((await signIn('Mariner')).status, 401);
  assert.equal((await signIn('Mariner', NEW)).status, 200);
  assert.equal((await ask('GET', '/v1/me', { token })).status, 200, 'the browser that changed it stays signed in');
  assert.equal((await ask('GET', '/v1/me', { token: other })).status, 401);
});

test('a browser signed in with Discord sets a new password without the forgotten one', async () => {
  const { ask, deps, named, signIn } = accounts();
  const token = await named('Mariner');
  const asks = async () => (await ask('GET', '/v1/me', { token })).body['asksPassword'];
  assert.equal(await asks(), true);
  await deps.database
    .prepare('UPDATE sessions SET by_discord = 1 WHERE token_hash = ?1')
    .bind(await hashOf(token))
    .run();
  assert.equal(await asks(), false);
  assert.equal((await ask('POST', '/v1/password', { token, body: { password: NEW } })).status, 200);
  assert.equal((await signIn('Mariner', NEW)).status, 200);
});

test('a guest has no password to change, and one with no way back cannot sign out everywhere', async () => {
  const { ask, guest } = accounts();
  const token = await guest();
  assert.equal((await ask('POST', '/v1/password', { token, body: { password: NEW } })).status, 409);
  assert.equal((await ask('POST', '/v1/logout/everywhere', { token })).status, 409);
  assert.equal((await ask('GET', '/v1/me', { token })).status, 200, 'its only way back is kept');
});

test('signing out everywhere ends every session of the account and no other', async () => {
  const { ask, named, signIn } = accounts();
  const [token, apart] = [await named('Mariner'), await named('Kestrel')];
  const other = (await signIn('Mariner')).body['token'] as string;
  assert.equal((await ask('POST', '/v1/logout/everywhere', { token })).status, 204);
  for (const ended of [token, other]) assert.equal((await ask('GET', '/v1/me', { token: ended })).status, 401);
  assert.equal((await ask('GET', '/v1/me', { token: apart })).status, 200);
});

test('an account is deleted with its password, its saves and sessions with it, and its name is free', async () => {
  const { ask, deps, named, rows, signIn } = accounts();
  const token = await named('Mariner');
  const { id } = (await ask('GET', '/v1/me', { token })).body['account'] as { id: string };
  assert.equal(await keepSave(deps.database, id, 'hollow-orbit.3', '{}', 1, true), true);
  const remove = (body: unknown) => ask('POST', '/v1/account/delete', { token, body });
  assert.equal((await remove({})).status, 403);
  assert.equal((await remove({ password: 'not the one' })).status, 403);
  assert.equal(await rows('accounts'), 1);
  assert.equal((await remove({ password: PASSWORD })).status, 200);
  for (const table of ['accounts', 'sessions', 'saves']) assert.equal(await rows(table), 0, table);
  assert.equal(
    await keepSave(deps.database, id, 'hollow-orbit.3', '{}', 2, true),
    false,
    'a room still up keeps nothing',
  );
  assert.equal((await signIn('Mariner')).status, 401);
  await named('Mariner');
});

test('a guest deletes its account with nothing to show, as its session is all it has', async () => {
  const { ask, guest, rows } = accounts();
  assert.equal((await ask('POST', '/v1/account/delete', { token: await guest(), body: {} })).status, 200);
  assert.equal(await rows('accounts'), 0);
});
