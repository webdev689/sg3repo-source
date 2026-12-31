// Exercise the real account API, launch adapter, WebAssembly mission and payment path together.
// The pad fixture controls the clock and the end of the encounter, never the roster or the reward.
import assert from 'node:assert/strict';
import { test } from 'node:test';
import type { Watch } from '../../shared/commanders.ts';
import { now } from '../../shared/crew/crewForTests.ts';
import { settled } from '../../shared/rooms/hostForTests.ts';
import { savedGame } from '../../shared/rooms/roomNames.ts';
import { accounts } from '../accounts/accountsForTests.ts';
import { muster, standDown } from '../accounts/commandFlights.ts';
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
  const familiar = returned.contacts.find((row) => row.id === card.id)!;
  assert.equal(familiar.bond, 'request');
  assert.equal(familiar.shared, 1);
  assert.match(familiar.memory, /defense/i);
  await act('friend');
  await act('recall');
  assert.equal((await read(token)).contacts.find((row) => row.id === card.id)?.line, familiar.memory);
  assert.equal(await rows('accounts'), 1);
  assert.equal(await rows('command_actions'), 1);
  assert.equal(await rows('earnings'), 1);
  assert.equal(await rows('friends'), 0);
});
