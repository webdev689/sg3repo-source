import assert from 'node:assert/strict';
import { test } from 'node:test';
import type { Tactics } from '../../shared/commanders.ts';
import { now } from '../../shared/crew/crewForTests.ts';
import { SILENT } from '../../shared/rooms/rally.ts';
import { begin } from '../../shared/war/war.ts';
import { orders } from '../accounts/commandOrders.ts';
import { relief, watch } from '../accounts/commandWatch.ts';
import { HOUR } from '../accounts/limits.ts';
import { sqliteForTests } from '../accounts/sqliteForTests.ts';
import { equipmentOf, pilotsOf, rollOf, rosterOf } from './missionSeats.ts';
import { arrivedOf, goersOf, goneOf } from './missionWords.ts';

async function company() {
  const database = sqliteForTests();
  await database.prepare("INSERT INTO accounts(id,created_at) VALUES('Ada',0),('Ben',0)").run();
  await database.prepare("INSERT INTO companies(id,leader_id,created_at) VALUES('squad','Ada',0)").run();
  await database.prepare("INSERT INTO company_members VALUES('Ada','squad',0),('Ben','squad',1)").run();
  for (const id of ['p7', 'p8']) {
    await database
      .prepare(
        "INSERT INTO command_contacts(account_id,pilot,history,trust,seen,agreement,agreed_at) VALUES('Ada',?1,2,78,?2,?3,?2)",
      )
      .bind(id, now - 1, JSON.stringify({ condition: 'medic', state: 'agreed', difficulty: 'Hard' }))
      .run();
    await database
      .prepare("INSERT INTO command_duty (pilot, owner, automatic, since, until) VALUES(?1,'Ada',0,?2,?3)")
      .bind(id, now - 1, now + HOUR)
      .run();
  }
  const load = async ({ account }: { account: string }) => {
    const file = JSON.stringify({ alias: account, pledge: 'Jovian', intro: { seed: 42 } });
    return JSON.stringify({ slot: 0, file, crew: null, relief: await relief(database, account, now) });
  };
  const arrive = async (account: string, player: number) => {
    const fresh = arrivedOf(await load({ account }), now);
    return { ...fresh, account, player, username: account, options: 0, say: SILENT, goers: goersOf(fresh, []) };
  };
  const leader = await arrive('Ada', 1);
  const member = await arrive('Ben', 2);
  return { database, load, leader, member };
}

test('the same agreement applies to a pilot on either human’s spare pad and survives a loan channel', async () => {
  const { database, load, leader, member } = await company();
  const all = [leader, member];
  const view = await watch(database, 'Ada', now, false);
  const medic = view.contacts.find((pilot) => pilot.id === 'p8')!;
  const expected = orders(medic, medic.connection);
  assert.equal(expected?.style, 'Support');
  const before = structuredClone(member.relief);
  const briefing = rollOf(all, all, leader.account, member.player);
  assert.deepEqual(briefing[1]!.relief![1]!.relief!.tactics, expected);
  const war = begin(now / HOUR);
  for (const reinforce of [false, true]) {
    const { manifest, team } = rosterOf(all, war, 22, 2, undefined, reinforce);
    const { soldiers } = JSON.parse(manifest) as { soldiers: { tactics?: Tactics }[] };
    assert.equal(team[3]!.id, 'p8');
    const guest = goneOf(all, team)[3]!;
    assert.ok(guest.held && guest.cargoKeys, 'leader orders preserve the private issue on the other human’s pad');
    assert.deepEqual(soldiers[3]!.tactics, expected);
    assert.deepEqual(soldiers[3]!.tactics, team[3]!.soldier.relief!.tactics);
    assert.doesNotMatch(
      manifest + JSON.stringify(briefing),
      /"(agreement|promise|trust|veterans|episodes|resentment)"/,
    );
  }
  assert.deepEqual(member.relief, before);
  const review = async () => (await equipmentOf(all, load, () => now))();
  assert.equal(await review(), false);
  await database.prepare("UPDATE command_contacts SET agreement=NULL WHERE account_id='Ada' AND pilot='p8'").run();
  assert.equal(await review(), true, 'a withdrawn agreement on the second spare pad needs a fresh countdown');
});

test('orders never grant a withdrawn reservation or invent tactics for a legacy roster', async () => {
  const { leader, member } = await company();
  const all = [leader, member];
  member.relief = [];
  assert.deepEqual(pilotsOf(all), ['p7']);
  const legacy = leader.relief.map((soldier) => {
    const { id, name, role, trait, level } = soldier.relief!;
    return { ...soldier, relief: { id, name, role, trait, level } };
  });
  member.relief = legacy;
  leader.relief = legacy;
  const { manifest, team } = rosterOf(all, begin(now / HOUR), 22, 2);
  assert.deepEqual(
    team.map((one) => one.soldier.relief?.id),
    [undefined, undefined, 'p7', 'p8'],
  );
  assert.doesNotMatch(manifest, /"tactics"/);
});
