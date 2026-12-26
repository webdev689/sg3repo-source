import assert from 'node:assert/strict';
import { test } from 'node:test';
import { savedGame } from '../../shared/rooms/roomNames.ts';
import { accounts } from './accountsForTests.ts';
import { SAVE_MOST, deleteSave, keepSave, loadSave } from './saves.ts';
import { commanderOf } from './vessels.ts';

/** A world with one guest's account id. */
async function world() {
  const made = accounts();
  const token = await made.guest();
  const account = ((await made.ask('GET', '/v1/me', { token })).body['account'] as { id: string }).id;
  return { ...made, account };
}

test('a save kept is the one loaded, and the next replaces it', async () => {
  const { deps, account, clock } = await world();
  assert.equal(await loadSave(deps.database, account, 'hollow-orbit.3', clock.now), null, 'none yet');
  assert.equal(await keepSave(deps.database, account, 'hollow-orbit.3', '{"save":"search"}', clock.now), true);
  assert.equal(await keepSave(deps.database, account, 'hollow-orbit.3', '{"save":"vault"}', clock.now), true);
  assert.equal(await loadSave(deps.database, account, 'hollow-orbit.3', clock.now), '{"save":"vault"}');
});

test('each game keeps its own save', async () => {
  const { deps, account, clock } = await world();
  await keepSave(deps.database, account, 'one', '1', clock.now);
  await keepSave(deps.database, account, 'two', '2', clock.now);
  assert.equal(await loadSave(deps.database, account, 'one', clock.now), '1');
  assert.equal(await loadSave(deps.database, account, 'two', clock.now), '2');
});

test('a commander loaded to be played is the one last played, and one only looked at is not', async () => {
  const { deps, account, clock } = await world();
  const last = async () => (await commanderOf(deps.database, account))?.vessel.name;
  for (const [slot, vessel] of ['Night Heron', 'Rook'].entries()) {
    const file = JSON.stringify({ cleared: true, intro: { vessel } });
    await keepSave(deps.database, account, savedGame(slot), file, ++clock.now);
  }
  const load = (played?: boolean) => loadSave(deps.database, account, savedGame(0), ++clock.now, played);
  assert.match((await load(false)) ?? '', /Night Heron/);
  assert.equal(await last(), 'Rook');
  assert.match((await load()) ?? '', /Night Heron/);
  assert.equal(await last(), 'Night Heron');
});

test('a save past its bound, not JSON, under a bad name or for no account is refused', async () => {
  const { deps, account, clock } = await world();
  const big = JSON.stringify('x'.repeat(SAVE_MOST));
  assert.equal(await keepSave(deps.database, account, 'game', big, clock.now), false);
  assert.equal(await keepSave(deps.database, account, 'game', '{not json', clock.now), false);
  assert.equal(await keepSave(deps.database, account, 'Bad Name', '{}', clock.now), false);
  assert.equal(await keepSave(deps.database, 'no-such-account', 'game', '{}', clock.now), false);
  assert.equal(await loadSave(deps.database, account, 'game', clock.now), null);
});

test('a room still playing a commander the player deleted cannot bring the save back, and only a first save makes one', async () => {
  const { deps, account, clock } = await world();
  const keep = (body: string, first: boolean) => keepSave(deps.database, account, 'game', body, clock.now, first);
  assert.equal(await keep('"new"', true), true);
  assert.equal(await keep('"played on"', false), true);
  assert.equal(await loadSave(deps.database, account, 'game', clock.now), '"played on"');
  await deleteSave(deps.database, account, 'game');
  assert.equal(await keep('"back again"', false), false);
  assert.equal(await loadSave(deps.database, account, 'game', clock.now), null);
});
