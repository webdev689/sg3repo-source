import assert from 'node:assert/strict';
import { test } from 'node:test';
import { COURT, RUN, savedGame } from '../../shared/rooms/roomNames.ts';
import { muster, standDown } from './commandFlights.ts';
import { reserve } from './commandDuty.ts';
import { companyOf } from './companies.ts';
import { HOUR } from './limits.ts';
import { stay } from './places.ts';
import { keepSave } from './saves.ts';
import { accepted, contact, ids, snapshot, world } from './watchForTests.ts';

async function aboard() {
  const game = world();
  const { ask, clock, database, player } = game;
  const ada = await player('Ada');
  const file = JSON.stringify({
    alias: 'Ada',
    cleared: true,
    pledge: 'Jovian',
    intro: { seed: 91 },
    haul: { bank: { credits: 7000 } },
  });
  assert.ok(await keepSave(database, ada.account, savedGame(0), file, clock.now, true));
  const first = await ada.read();
  const post = first.contacts.find((row) => row.available && row.listing)!;
  const guest = first.contacts.find((row) => row.available && !row.listing)!;
  const start = (body: object) => ask('POST', '/v1/ticket', { token: ada.token, body });
  const watch = async (token: string) => snapshot(await ask('POST', '/v1/social', { token, body: { watch: true } }));
  return { ...game, ada, file, post, guest, start, watch };
}

test('a successful login releases invited and leading visitors, never the saved commander or their friends', async () => {
  const { ada, player, ask, rows, guest, post, file, signIn, watch } = await aboard();
  await ada.order('friend', guest.id);
  await ada.order('invite', guest.id);
  assert.equal((await ada.order('answer', post.id)).lead?.by, post.id);
  await ada.order('host');
  const ben = await player('Ben');
  accepted(await ada.social('invite', 'Ben'));
  assert.equal((await signIn('Ada', 'invalid password')).status, 401);
  assert.equal((await ada.read()).lead?.by, post.id);
  const token = accepted(await signIn('Ada'))['token'] as string;
  const back = await watch(token);
  assert.equal(back.lead, undefined);
  assert.deepEqual(back.party, []);
  assert.equal(contact(back, guest.id).bond, 'friend');
  assert.equal(contact(back, guest.id).line, '');
  for (const table of ['command_duty', 'command_hosts', 'companies', 'company_invites'])
    assert.equal(await rows(table), 0, table);
  const saved = accepted(await ask('GET', '/v1/commanders', { token }))['files'] as string[];
  assert.equal(saved[0], file);
  assert.deepEqual(ids((await ben.order('invite', guest.id)).party), [guest.id]);
});

test('signing in after the watch changes releases an attached pilot without calling them back on duty', async () => {
  const { player, clock, signIn, rows, ask } = world();
  clock.now = HOUR - 10_000;
  const ada = await player('Ada');
  const guest = (await ada.read()).contacts.find((row) => row.available && !row.listing)!;
  await ada.order('friend', guest.id);
  await ada.order('invite', guest.id);
  clock.now += 20_000;
  assert.deepEqual(ids((await ada.read()).party), [guest.id]);
  const token = accepted(await signIn('Ada'))['token'] as string;
  const after = snapshot(await ask('POST', '/v1/social', { token, body: { watch: true } }));
  assert.deepEqual(after.party, []);
  assert.equal(await rows('command_duty'), 0);
  const pilot = contact(after, guest.id);
  assert.equal(pilot.bond, 'friend');
  assert.equal(pilot.task, 'Off duty');
  assert.equal(pilot.available, false);
  const body = { ask: 'watch', name: 'invite:' + guest.id, watch: true };
  assert.equal((await ask('POST', '/v1/social/ask', { token, body })).status, 409);
  assert.equal(await rows('command_duty'), 0);
});

test('the first run with a saved token clears the old visit while reconnects and transfers keep it', async () => {
  const { ada, post, start, tripsOf } = await aboard();
  await ada.order('answer', post.id);
  accepted(await start({ room: RUN }));
  accepted(await start({ room: COURT, fresh: true }));
  assert.equal((await start({ room: RUN, slot: 99, fresh: true })).status, 400);
  assert.equal((await ada.read()).lead?.by, post.id);
  const trips = await tripsOf(async () => accepted(await start({ room: RUN, fresh: true })));
  const ticket = trips.find((batch) => batch.some((sql) => sql.includes('INSERT INTO tickets')));
  assert.ok(ticket?.some((sql) => sql.includes('DELETE FROM command_duty')));
  assert.deepEqual((await ada.read()).party, []);
  assert.equal((await ada.order('answer', post.id)).lead?.by, post.id);
  accepted(await start({ room: RUN }));
  assert.equal((await ada.read()).lead?.by, post.id);
});

test('new sign-in respects auto-fill without turning the last invited pilot into a new reservation', async () => {
  const { ada, database, clock, start } = await aboard();
  const pilot = (await ada.fill(true)).party[0]!.id;
  await ada.fill(false);
  await ada.order('invite', pilot);
  await ada.fill(true);
  accepted(await start({ room: RUN, fresh: true }));
  // A delayed write from the previous Social poll also has to recheck that pilot.
  assert.equal((await reserve(database, ada.account, pilot, clock.now, true, 3).run()).meta.changes, 0);
  const back = await ada.read();
  assert.equal(back.fill, true);
  assert.equal(back.party.length, 3);
  assert.ok(!ids(back.party).includes(pilot));
  assert.ok(ids((await ada.order('invite', pilot)).party).includes(pilot));
});

test('leaving a private or solo hosted Company releases its whole roster without leaving a Union', async () => {
  const { ada, guest, post, database, rows, ask, clock } = await aboard();
  const { account, token } = ada;
  await stay(database, 0, [{ account, network: 'home', slot: 0 }], [account], clock.now);
  const hall = async (body: object = {}) =>
    accepted(await ask('POST', '/v1/union', { token, body: { slot: 0, ...body } }));
  const actions = [
    { type: 'apply' },
    { type: 'found', name: 'Glass Harbor', tag: 'GLAS', sigil: { base: 0, mark: 2, tint: 3 } },
  ];
  let { revision } = await hall();
  for (const action of actions) {
    const saved = await hall({ action, revision, nonce: crypto.randomUUID() });
    assert.equal(saved['refused'], null);
    revision = saved['revision'];
  }
  const union = (await ada.read()).union;
  assert.ok(union);
  for (const host of [false, true]) {
    await ada.order('invite', guest.id);
    await ada.order('answer', post.id);
    await ada.fill(true);
    if (host) await ada.order('host');
    const left = snapshot(await ada.social('leave', ''));
    assert.deepEqual(left.party, []);
    assert.equal(left.lead, undefined);
    assert.equal(left.fill, false);
    assert.equal(left.union, union);
    assert.deepEqual(await ada.seats(), []);
    assert.equal(await rows('companies'), 0);
    assert.equal(await rows('command_hosts'), 0);
  }
});

test('a guest logging in or leaving cannot evict the host’s visitors, and a departing leader leaves no visitors behind', async () => {
  const { ada, guest, player, signIn, database, rows, watch } = await aboard();
  const ben = await player('Ben');
  await ada.order('invite', guest.id);
  accepted(await ada.social('invite', 'Ben'));
  accepted(await ben.social('accept', 'Ada'));
  const token = accepted(await signIn('Ben'))['token'] as string;
  assert.deepEqual(ids((await watch(token)).party), [guest.id]);
  assert.equal(await rows('company_members'), 2);
  assert.deepEqual(snapshot(await ben.social('leave', '')).party, []);
  assert.deepEqual(ids((await ada.read()).party), [guest.id]);
  accepted(await ada.social('invite', 'Ben'));
  accepted(await ben.social('accept', 'Ada'));
  assert.deepEqual(snapshot(await ada.social('leave', '')).party, []);
  assert.equal(await companyOf(database, ben.account), null);
  assert.equal(await rows('command_duty'), 0);
});

test('a live deployment keeps its room, pilots and receipt through a fresh login or an attempted solo departure', async () => {
  const { ada, guest, signIn, start, watch, database, clock, rows } = await aboard();
  await ada.order('invite', guest.id);
  await ada.order('host');
  const team = await companyOf(database, ada.account);
  assert.ok(team);
  assert.ok(await muster(database, 'launch', ada.account, 0, [guest.id], clock.now, team.id));
  const token = accepted(await signIn('Ada'))['token'] as string;
  accepted(await start({ room: RUN, fresh: true }));
  assert.equal((await ada.social('leave', '')).status, 409);
  assert.deepEqual(ids((await watch(token)).deployed!), [guest.id]);
  assert.deepEqual(await companyOf(database, ada.account), team);
  for (const table of ['command_flights', 'command_hosts', 'command_duty']) assert.equal(await rows(table), 1, table);
  await standDown(database, 'launch');
  accepted(await ada.social('leave', ''));
  assert.equal(await rows('command_duty'), 0);
});
