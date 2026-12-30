import assert from 'node:assert/strict';
import { test } from 'node:test';
import { now, sent, sortie } from '../../shared/crew/crewForTests.ts';
import { isDeliveries, type Parcel } from '../../shared/crew/deliveries.ts';
import type { Roster } from '../../shared/crew/recruitRoster.ts';
import { savedGame } from '../../shared/rooms/roomNames.ts';
import { accounts } from './accountsForTests.ts';
import { crewOf } from './crews.ts';
import { pay } from './earnings.ts';
import { deliver } from './deliveries.ts';
import { deleteSave, keepSave, loadSave } from './saves.ts';

const game = savedGame(1);
const alias = 'Mariner';
const save = JSON.stringify({
  alias,
  pledge: 'Dorset',
  intro: { seed: 17 },
  haul: { bank: { credits: 85, alloy: 3 } },
});
const parcel: Parcel = {
  id: 'winter19',
  subject: 'Winter supplies',
  body: 'Thank you for holding the line.',
  credits: 23,
  shards: 7,
  alloy: 4,
};
async function pilot() {
  const made = accounts();
  made.clock.now = now;
  const token = await made.guest();
  const { id: account } = (await made.ask('GET', '/v1/me', { token })).body['account'] as { id: string };
  const database = made.deps.database;
  const recipient = { account, slot: 1, alias, seed: 17 };
  await keepSave(database, account, game, save, now, true);
  const crew = async () => JSON.parse((await crewOf(database, account, 1, now)).crew!) as Roster;
  const bank = async () =>
    (JSON.parse((await loadSave(database, account, game, now))!) as { haul: { bank: object } }).haul.bank;
  return { ...made, database, token, recipient, account, crew, bank };
}

test('a delivery is credited once, survives a mission, and travels only to its owner', async () => {
  const { database, token, recipient, account, crew, bank, ask, guest } = await pilot();
  const before = await crew();
  const [one, two] = await Promise.all([
    deliver(database, recipient, parcel, now),
    deliver(database, recipient, parcel, now + 1),
  ]);
  assert.deepEqual(one, two);
  assert.deepEqual(await bank(), { credits: 85, alloy: 7 }, 'the level comes from what missions paid');
  const after = await crew();
  assert.equal(after.shards, (before.shards ?? 0) + 7);
  assert.deepEqual([after.credits, after.banked], [before.credits + 23, 85]);
  assert.equal(after.reports.length, before.reports.length);
  assert.deepEqual([after.guns, after.mastery], [before.guns, before.mastery], 'a gift trains no gun');
  const paid = JSON.stringify({
    alias,
    seed: 17,
    credits: 50,
    alloy: 2,
    shards: 1,
    sortie: sortie('flight', [sent(before.soldiers[0]!)]),
  });
  assert.equal(await pay(database, account, game, paid), true);
  await keepSave(database, account, game, save, now, true);
  assert.deepEqual(await deliver(database, recipient, parcel, now + 10), one);
  const receipt = async (slot: number, session = token) =>
    (await ask('POST', '/v1/crew', { token: session, body: { slot } })).body['deliveries'];
  const got = await receipt(1);
  assert.ok(isDeliveries(got));
  assert.deepEqual(got, { alias, receipts: [one] });
  assert.equal(isDeliveries({ alias, receipts: [one, two] }), false);
  assert.equal(await receipt(0), undefined);
  assert.equal(await receipt(1, await guest()), undefined);
  assert.deepEqual(await bank(), { credits: 135, alloy: 9 });
  const flown = await crew();
  assert.deepEqual([flown.credits, flown.shards], [before.credits + 73, (before.shards ?? 0) + 8]);
  await deliver(database, recipient, { ...parcel, id: 'spring20' }, now + 20);
  assert.equal((await crew()).credits, before.credits + 96);
  assert.equal((await crew()).credits, before.credits + 96, 'once');
  await deleteSave(database, account, game);
  await keepSave(database, account, game, save.replace('17', '18'), now, true);
  await assert.rejects(deliver(database, recipient, parcel, now));
  assert.equal(await receipt(1), undefined);
});

test('an invalid grant, a rewritten receipt and a client order cannot change the wallet', async () => {
  const { database, token, recipient, bank, ask, crew } = await pilot();
  const note = { ...parcel, credits: 0, shards: 0, alloy: 0 };
  await deliver(database, recipient, note, now);
  const before = await bank();
  await assert.rejects(deliver(database, recipient, { ...parcel, id: 'bad-clock' }, 0), /Invalid/);
  await assert.rejects(deliver(database, recipient, parcel, now), /already used/);
  await assert.rejects(deliver(database, { ...recipient, alias: 'Other' }, parcel, now));
  for (const field of [
    { shards: -1 },
    { credits: 0.5 },
    { alloy: Number.MAX_SAFE_INTEGER },
    { body: '' },
    { id: 'a'.repeat(80) },
  ])
    await assert.rejects(deliver(database, recipient, { ...parcel, ...field }, now), /Invalid/);
  const forged = await ask('POST', '/v1/crew', { token, body: { slot: 1, order: { desk: 'mail', ...parcel } } });
  assert.equal(forged.status, 400);
  assert.deepEqual(await bank(), before);
  const { credits, shards = 0 } = await crew();
  assert.deepEqual([credits, shards], [85, 0]);
});
