import assert from 'node:assert/strict';
import { test } from 'node:test';
import { POPULATION } from '../../shared/commanders.ts';
import type { UnionView } from '../../shared/union/types.ts';
import { commanderLook } from '../../shared/crew/portrait.ts';
import { readArchive } from './commandArchive.ts';
import { identity } from './commandNames.ts';
import { population, startWatch } from './commandPopulation.ts';
import { HOUR } from './limits.ts';
import { sqliteForTests } from './sqliteForTests.ts';
import { manifest } from './unionManifest.ts';
import { snapshot } from './unionStore.ts';
import { currentWatch } from './unionWatch.ts';

const start = Date.UTC(2027, 0, 4, 15);

test('a pilot who arrives in the afternoon is in the register that hour, before any day turns', async () => {
  const database = sqliteForTests();
  await population(database, start, true);
  for (let hour = 1; hour <= 24; hour++) await population(database, start + hour * HOUR);
  const records = await population(database, start + 24 * HOUR);
  assert.equal(records.length, 520);
  const { state } = await snapshot(database, start + 24 * HOUR);
  for (const [id, record] of records.entries()) {
    const member = state.members['p' + id]!;
    assert.equal(member.ai, true);
    assert.equal(member.credits, record.bank);
    assert.equal(record.union, member.tag);
  }
  const row = (await currentWatch(database))!;
  const saved = await readArchive(database, row);
  assert.deepEqual(JSON.parse(JSON.stringify(saved!.records)), JSON.parse(JSON.stringify(records)));
});

test('a leader who retires leaves their Union to another, and the register without them still saves', async () => {
  const database = sqliteForTests();
  await population(database, start, true);
  const before = (await snapshot(database, start)).state;
  const house = Object.values(before.unions).find((one) => one.size > 1)!;
  const leader = Number(house.leader.slice(1));
  await database
    .prepare(
      `UPDATE command_pages SET body=json_set(body,'$[' || CAST(?1-first_pilot AS INTEGER) || '].retired',?2)
       WHERE page=(SELECT max(page) FROM command_pages WHERE first_pilot<=?1)`,
    )
    .bind(leader, Math.floor(start / HOUR))
    .run();
  let records = await population(database, start + HOUR);
  for (let hour = 2; hour <= 10; hour++) records = await population(database, start + hour * HOUR);
  const { state } = await snapshot(database, start + 10 * HOUR);
  assert.equal(records[leader]!.order, 'Retired');
  assert.equal(state.members[house.leader], undefined);
  assert.equal(records[leader]!.union, '');
  const left = state.unions[house.tag]!;
  assert.ok(left.leader !== house.leader && state.members[left.leader]);
  assert.ok(!left.ids.includes(house.leader));
});

test('opening the register on a campaign under way keeps the station its pilots still have to reclaim', async () => {
  const database = sqliteForTests();
  await database.prepare('UPDATE union_clock SET enabled=0').run();
  await population(database, start);
  const hour = Math.floor(start / HOUR);
  const lost = { serial: 1, sites: { 'cairn/stone-choir': { infested: hour + 24, outbreak: 1 } } };
  await database
    .prepare(`UPDATE command_population SET body=json_set(body,'$.incidents',json(?1))`)
    .bind(JSON.stringify(lost))
    .run();
  await database.prepare('UPDATE union_clock SET enabled=1').run();
  await population(database, start, true);
  const row = (await currentWatch(database))!;
  assert.equal(row.opening, 0);
  assert.deepEqual((await readArchive(database, row))!.incidents, lost);
});

test('a pilot who joined the register after the page read the watch is left as the register has them', async () => {
  const late = { id: 'p' + POPULATION, name: 'Late', ai: true };
  const view = { formations: [], union: { roster: [{ id: 'p0', ai: true }, late] } } as unknown as UnionView;
  await manifest(sqliteForTests(), view, startWatch());
  assert.ok(view.union!.roster[0]!.vessel);
  assert.deepEqual(view.union!.roster[1], { id: 'p' + POPULATION, name: 'Late', ai: true });
});

test('the register shows a commander in the coat they put on, as the Court does', async () => {
  const records = startWatch();
  const view = {
    formations: [],
    union: {
      roster: [
        { id: 'p0', ai: true },
        { id: 'p1', ai: true },
      ],
    },
  };
  records[0]!.wishes = ['', 0, 8, 0];
  await manifest(sqliteForTests(), view as unknown as UnionView, records);
  const [worn, issued] = (view as unknown as UnionView).union!.roster;
  assert.equal(worn!.look!.outfit, 8);
  assert.deepEqual(issued!.look, commanderLook(identity(1).seed));
});
