import assert from 'node:assert/strict';
import { test } from 'node:test';
import { missionRoom, soloRoom, vesselRoom } from '../../shared/rooms/roomNames.ts';
import { accounts } from './accountsForTests.ts';
import { companyOf } from './companies.ts';
import { closeHost, hostRelief } from './hostRelief.ts';

async function lobby() {
  const api = accounts();
  const { database } = api.deps;
  const player = async (username: string) => {
    const token = await api.named(username);
    const { id } = (await api.ask('GET', '/v1/me', { token })).body['account'] as { id: string };
    const social = async (ask: string, name = '') => {
      const reply = await api.ask('POST', '/v1/social/ask', { token, body: { ask, name } });
      assert.equal(reply.status, 200, String(reply.body['error']));
    };
    const ticket = async (room = 'mission') => {
      const reply = await api.ask('POST', '/v1/ticket', { token, body: { room } });
      assert.equal(reply.status, 200, String(reply.body['error']));
      return reply.body['room'];
    };
    const host = () => hostRelief(database, id, api.clock.now);
    const close = () => closeHost(database, id, api.clock.now);
    return { id, social, ticket, host, close };
  };
  const ada = await player('Ada');
  const ben = await player('Ben');
  return { ...api, database, ada, ben };
}

test('a private squad opts in once and an invited player gets the same mission room after launch', async () => {
  const { ada, ben, database, rows } = await lobby();
  assert.ok(await ada.host(), 'requires an actual AI assignment');
  await ada.social('watch', 'fill:');
  assert.equal(await ada.ticket(), soloRoom(ada.id));
  const results = await Promise.all([ada.host(), ada.host()]);
  assert.equal(results.filter((reason) => !reason).length, 1);
  assert.equal(await rows('companies'), 1);
  assert.equal(await rows('command_hosts'), 1);
  assert.equal(await rows('company_members'), 1);
  const team = await companyOf(database, ada.id);
  assert.ok(team);
  const room = missionRoom(team.id);
  assert.equal(await ada.ticket(), room);
  assert.equal(await ada.ticket('vessel'), vesselRoom(team.id));
  assert.equal(await ben.ticket(), soloRoom(ben.id));
  await ada.social('invite', 'Ben');
  await ben.social('accept', 'Ada');
  assert.equal(await ben.ticket(), room);
  assert.ok(await ben.close());
  assert.ok(await ada.close());
  await ben.social('leave');
  assert.equal(await ada.ticket(), room);
  await ada.social('invite', 'Ben');
  assert.equal(await ada.close(), null);
  assert.equal(await rows('company_invites'), 0);
  assert.equal(await rows('command_hosts'), 0);
  assert.equal(await rows('companies'), 0);
  assert.equal(await ada.ticket(), soloRoom(ada.id));
});

test('leadership transfer ends special hosting and never changes ordinary two-player disbanding', async () => {
  const { ada, ben, rows } = await lobby();
  await ada.social('watch', 'fill:');
  assert.equal(await ada.host(), null);
  await ada.social('invite', 'Ben');
  await ben.social('accept', 'Ada');
  await ada.social('lead', 'Ben');
  assert.equal(await rows('command_hosts'), 0);
  assert.ok(await ben.close());
  await ada.social('leave');
  assert.equal(await rows('companies'), 0);
  assert.equal(await ben.ticket(), soloRoom(ben.id));
});

test('a live flight prevents switching mission rooms in either direction', async () => {
  const { ada, database, clock } = await lobby();
  await ada.social('watch', 'fill:');
  const flight = () =>
    database
      .prepare(
        `INSERT INTO command_flights (receipt, owner, pilots, until) VALUES ('run', ?1, '["p2"]', ?2)
         ON CONFLICT(receipt) DO UPDATE SET until = ?2`,
      )
      .bind(ada.id, clock.now + 100)
      .run();
  await flight();
  assert.ok(await ada.host());
  clock.now += 101;
  assert.equal(await ada.host(), null);
  await flight();
  assert.ok(await ada.close());
  clock.now += 101;
  assert.equal(await ada.close(), null);
});
