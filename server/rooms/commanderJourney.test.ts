import { companyOf } from '../accounts/companies.ts';
import { readChatFeed } from '../../shared/chat.ts';
// Exercise the real account API, launch adapter, WebAssembly mission and payment path together.
// The pad fixture controls the clock and the end of the encounter, never the roster or the reward.
import assert from 'node:assert/strict';
import { test } from 'node:test';
import type { Watch } from '../../shared/commanders.ts';
import { now } from '../../shared/crew/crewForTests.ts';
import { settled } from '../../shared/rooms/hostForTests.ts';
import { savedGame } from '../../shared/rooms/roomNames.ts';
import { accounts } from '../accounts/accountsForTests.ts';
import { muster, seated, standDown } from '../accounts/commandFlights.ts';
import { relief } from '../accounts/commandWatch.ts';
import { pay } from '../accounts/earnings.ts';
import { keepSave } from '../accounts/saves.ts';
import { FILES, HOLD, pads, WAR } from './missionForTests.ts';
import { MissionOrders } from './missionOrders.ts';

test('a pilot selected in Court stays the same through the room, mission, payment and next sign-in', async () => {
  const {
    ask,
    clock,
    named,
    signIn,
    rows,
    deps: { database },
  } = accounts();
  clock.now = now;
  const token = await named('Harrow');
  const { id } = (await ask('GET', '/v1/me', { token })).body['account'] as { id: string };
  const save = savedGame(0);
  assert.ok(await keepSave(database, id, save, JSON.stringify(FILES.ada), now, true));
  const read = async (token: string) => {
    const answer = await ask('POST', '/v1/social', { token, body: { watch: true } });
    assert.equal(answer.status, 200);
    return answer.body['watch'] as Watch;
  };
  const card = (await read(token)).court.find((person) => person.trait !== 'Quiet')!;
  const act = async (verb: string) => {
    const body = { ask: 'watch', name: verb + ':' + card.id };
    const result = await ask('POST', '/v1/social/ask', { token, body });
    assert.equal(result.status, 200, JSON.stringify(result.body['error']));
  };
  await act('invite');
  const crew = await relief(database, id, now);
  assert.equal(crew[0]?.id, card.id);
  const orders = new MissionOrders(() => Promise.resolve(WAR));
  await orders.refresh();
  const room = pads({}, {}, undefined, orders, crew, undefined, {
    reserve: (receipt, leader, ids) => muster(database, receipt, id, leader.slot, ids, now),
  });
  const lead = await room.arrives('ada', { flight: HOLD, ready: true });
  room.pass(3.3);
  await settled();
  room.pass(0.2);
  assert.equal(await rows('command_flights'), 1);
  const mission = lead.rally!.start!;
  assert.equal(mission.soldiers.length, 2);
  assert.equal(mission.soldiers[1]?.relief?.id, card.id);
  lead.lands();
  room.pass(2);
  assert.ok(lead.state().t > 0);
  room.over.how = room.over.done = true;
  room.pass(0.5);
  const receipt = room.paid[0]!;
  assert.deepEqual(receipt.relief, [card.id]);
  assert.equal(room.paid.length, 1);
  for (let retry = 0; retry < 2; retry++) assert.ok(await pay(database, id, save, JSON.stringify(receipt)));
  await standDown(database, receipt.sortie.id);
  assert.equal(await rows('command_flights'), 0);
  const login = await signIn('Harrow');
  assert.equal(login.status, 200);
  const fresh = login.body['token'];
  assert.ok(typeof fresh === 'string');
  const returned = await read(fresh);
  assert.deepEqual(returned.party, [], 'the visit ended, but the shared sortie can still lead to a request');
  const familiar = returned.contacts.find((row) => row.id === card.id)!;
  assert.equal(familiar.bond, 'request');
  assert.equal(familiar.shared, 1);
  await act('friend');
  await act('recall');
  assert.match((await read(token)).contacts.find((row) => row.id === card.id)!.line, /defense/i);
  assert.equal(await rows('accounts'), 1);
  assert.equal(await rows('command_actions'), 1);
  assert.equal(await rows('earnings'), 1);
  assert.equal(await rows('friends'), 0);
});

test('a late Company member silences the actual deployed speaker until the AI retakes control', async () => {
  const {
    ask,
    named,
    clock,
    rows,
    deps: { database },
  } = accounts();
  clock.now = now;
  const player = async (name: string) => {
    const token = await named(name);
    const { id } = (await ask('GET', '/v1/me', { token })).body['account'] as { id: string };
    const post = async (path: string, body: object) => {
      const answer = await ask('POST', '/v1/' + path, { token, body });
      assert.equal(answer.status, 200, JSON.stringify(answer.body));
      return answer.body;
    };
    const social = async (ask?: string, name = '') =>
      (await post(ask ? 'social/ask' : 'social', { ask, name, watch: true }))['watch'] as Watch;
    const listen = async (extra: object = {}) => {
      const feed = readChatFeed(await post('chat', { channel: 'company', radio: true, ...extra }));
      assert.ok(feed);
      return feed;
    };
    const call = async (text: string) => listen({ scope: (await listen()).scope, text });
    return { id, social, listen, call };
  };
  const ada = await player('Ada');
  const ben = await player('Ben');
  assert.ok(await keepSave(database, ada.id, savedGame(0), JSON.stringify(FILES.ada), now, true));
  const contact = (await ada.social()).court[0]!;
  await ada.social('watch', 'invite:' + contact.id);
  await ada.social('watch', 'host:');
  await ada.social('invite', 'Ben');
  const team = await companyOf(database, ada.id);
  assert.ok(team);
  const roster = await relief(database, ada.id, now);
  const orders = new MissionOrders(() => Promise.resolve(WAR));
  await orders.refresh();
  let revision = 0;
  const room = pads(
    {},
    {},
    undefined,
    orders,
    roster,
    async ({ account, slot }) => account === 'ben' && slot === 0 && (await companyOf(database, ben.id))?.id === team.id,
    {
      reserve: (receipt, leader, ids) => muster(database, receipt, ada.id, leader.slot, ids, clock.now, team.id),
      seated: (receipt, inactive) => seated(database, receipt, inactive, ++revision),
      release: (receipt) => standDown(database, receipt),
    },
  );
  const lead = await room.arrives('ada', { flight: HOLD, ready: true });
  room.pass(3.3);
  await settled();
  room.pass(0.2);
  lead.lands();
  const receipt = lead.rally!.start!.receipt!;
  await ben.social('accept', 'Ada');
  const guest = await room.arrives('ben');
  room.pass(1.2);
  const before = await ada.call(contact.name + ' are you real?');
  guest.reinforce(receipt);
  await settled();
  room.pass(0.2);
  guest.lands();
  room.pass(1);
  await settled();
  assert.equal(guest.state().squad.me, 1);
  assert.deepEqual((await ada.social()).deployed, []);
  clock.now += 9000;
  const quiet = await ben.listen();
  assert.deepEqual(quiet.lines, before.lines);
  guest.says({ at: 'vessel', down: null });
  room.pass(1.2);
  await settled();
  assert.equal(lead.rally!.start!.names[1], contact.name);
  assert.equal((await ben.social()).deployed?.[0]?.id, contact.id);
  assert.deepEqual((await ada.listen()).lines, before.lines, 'the old question does not wake a returning pilot');
  clock.now += 30000;
  await ben.call(contact.name + ' ready to drop?');
  clock.now += 9000;
  const answer = await ada.listen();
  assert.equal(answer.lines.at(-1)?.pilot, contact.id);
  assert.deepEqual((await ben.listen()).lines, answer.lines);
  room.over.how = room.over.done = true;
  room.pass(0.5);
  await settled();
  assert.deepEqual(
    room.paid.map((row) => row.account),
    ['ada'],
  );
  assert.equal(await rows('command_flights'), 0);
});
