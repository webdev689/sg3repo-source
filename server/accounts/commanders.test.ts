import assert from 'node:assert/strict';
import { test } from 'node:test';
import { savedGame } from '../../shared/rooms/roomNames.ts';
import { accounts } from './accountsForTests.ts';
import { keepSave, loadSave } from './saves.ts';

/** A world, and a commander kept in a slot of the account `token` is a session of. */
function world() {
  const made = accounts();
  const { database } = made.deps;
  const idOf = async (token: string) =>
    ((await made.ask('GET', '/v1/me', { token })).body['account'] as { id: string }).id;
  const keep = async (token: string, slot: number, alias: string) =>
    assert.ok(
      await keepSave(database, await idOf(token), savedGame(slot), JSON.stringify({ alias }), made.clock.now, true),
    );
  const listed = async (token: string) => (await made.ask('GET', '/v1/commanders', { token })).body;
  const dropped = (token: string, slot: unknown) =>
    made.ask('POST', '/v1/commanders/delete', { token, body: { slot } });
  return { ...made, database, idOf, keep, listed, dropped };
}

test('a new player has four empty slots, and a commander from before the slots stands in the first', async () => {
  const { database, clock, guest, idOf, listed } = world();
  const token = await guest();
  assert.deepEqual(await listed(token), {
    account: { id: await idOf(token), username: null, discord: false },
    files: [null, null, null, null],
    founder: true,
  });
  await keepSave(database, await idOf(token), 'hollow-orbit.3', '{"alias":"Kestrel"}', clock.now, true);
  assert.deepEqual((await listed(token))['files'], ['{"alias":"Kestrel"}', null, null, null]);
});

test("each account's four are its own: none of one account's shows in another's", async () => {
  const { named, keep, listed } = world();
  const [mariner, warden] = [await named('Mariner'), await named('Warden')];
  await keep(mariner, 1, 'Mariner');
  assert.deepEqual((await listed(mariner))['files'], [null, '{"alias":"Mariner"}', null, null]);
  assert.deepEqual((await listed(warden))['files'], [null, null, null, null]);
});

test('a deleted commander is gone, with the other slots and the other accounts as they were', async () => {
  const { database, guest, idOf, keep, listed, dropped } = world();
  const [mine, theirs] = [await guest(), await guest()];
  for (const slot of [0, 1]) await keep(mine, slot, `Mine${slot}`);
  await keep(theirs, 1, 'Theirs');
  const left = ['{"alias":"Mine0"}', null, null, null];
  assert.deepEqual((await dropped(mine, 1)).body['files'], left, 'answered as the slots stand now');
  assert.deepEqual((await listed(mine))['files'], left);
  assert.equal(await loadSave(database, await idOf(theirs), savedGame(1), 0), '{"alias":"Theirs"}');
  assert.equal((await dropped(mine, 1)).status, 200, 'an empty slot deleted stays empty');
});

test('a delete names one of the four slots, and changes nothing where it does not', async () => {
  const { guest, keep, listed, dropped } = world();
  const token = await guest();
  await keep(token, 0, 'Kestrel');
  for (const slot of [undefined, null, 4, -1, 0.5, '0'])
    assert.equal((await dropped(token, slot)).status, 400, String(slot));
  assert.deepEqual((await listed(token))['files'], ['{"alias":"Kestrel"}', null, null, null]);
});
