import assert from 'node:assert/strict';
import { test } from 'node:test';
import { now } from '../../shared/crew/crewForTests.ts';
import { DAY, pagesFor, snapshot, type Snapshot } from './unionStore.ts';
import { act, register, report } from '../../shared/union/registry.ts';
import { identity, startWatch } from './commandPopulation.ts';
import { embark, unload } from './commandStores.ts';
import { enlist, project, type Vessel } from './commandVessel.ts';
import { sqliteForTests } from './sqliteForTests.ts';
import { saveRegister, watchDawn, watchRegister, dawn } from './unionWatch.ts';

test('a dawn pledge survives a late private load, catch-up and the next committed watch', async () => {
  const database = sqliteForTests();
  const records = startWatch().slice(0, 5);
  const originals: string[] = [];
  for (const [index, record] of records.entries()) {
    const vessel = enlist(record, identity(index), now);
    vessel.crew.credits = 2000;
    if (index === 3) vessel.modules = 10;
    const body = index === 2 ? '{' : JSON.stringify(vessel);
    originals[index] = body;
    await database
      .prepare('INSERT INTO command_vessels(pilot,body) VALUES(?1,?2)')
      .bind('p' + index, body)
      .run();
    delete record.hold;
    record.bank = 1200;
  }
  const world = await watchRegister(database, records, 0, now);
  const captain = register(world.state, {
    id: 'Captain',
    name: 'Captain',
    foundry: 'Crimson',
    ai: false,
    credits: 500,
  });
  act(world.state, captain.id, { type: 'apply' });
  act(world.state, captain.id, {
    type: 'found',
    name: 'Cold Watch',
    tag: 'COLD',
    sigil: { mark: 1, tint: 1, base: 1 },
  });
  for (const index of records.keys()) {
    const id = 'p' + index;
    act(world.state, captain.id, { type: 'invite', id });
    act(world.state, id, { type: 'accept', tag: 'COLD' });
  }
  world.state.members['p3']!.writs = 80;
  const pilot = world.state.members['p0']!;
  pilot.owned.insignia = 1;
  act(world.state, pilot.id, { type: 'equip', item: 'insignia' });
  await embark(database, records, [4]);
  await watchDawn(database, world, records, 24);
  assert.deepEqual(world.damaged, new Set(['p2', 'p3']));
  assert.equal(world.state.members['p2']!.donated, 0);
  assert.equal(world.state.members['p3']!.donated, 0);
  assert.equal(world.state.members['p3']!.writs, 80);
  const expected = [0, 1, 4].map((index) => {
    const gift = world.state.members['p' + index]!.donated;
    assert.ok(gift > 0);
    return 2000 - gift;
  });
  const total = world.state.unions['COLD']!.fund;
  assert.equal(total, 6000 - expected.reduce((sum, row) => sum + row, 0));
  assert.equal(records[4]!.hold!.crew.credits, expected[2]);
  assert.equal(records[0]!.hold, undefined);
  await watchDawn(database, world, records, 25);
  assert.equal(world.state.unions['COLD']!.fund, total);
  await embark(database, records, [0]);
  const active = records[0]!;
  assert.equal(active.bank, expected[0]);
  assert.equal(active.hold!.crew.credits, expected[0]);
  assert.deepEqual(active.hold!.crew.unionKit?.equipped, ['insignia']);
  // A real later mission payment is projected once and is not overwritten by
  // a second look at the same private vessel within this transaction.
  active.hold!.crew.credits += 80;
  project(active);
  await embark(database, records, [0]);
  assert.equal(active.bank, expected[0]! + 80);
  const stamp = 'watch-commit';
  await database.batch([
    database.prepare("INSERT INTO command_population(id,hour,body,stamp) VALUES(1,25,'[]',?1)").bind(stamp),
    ...unload(database, records, stamp, true),
    ...saveRegister(database, world, records, stamp, now),
  ]);
  for (const index of records.keys()) {
    const saved = await database
      .prepare('SELECT body FROM command_vessels WHERE pilot=?1')
      .bind('p' + index)
      .first<{ body: string }>();
    if (index === 2 || index === 3) assert.equal(saved!.body, originals[index]);
    else {
      const { crew } = JSON.parse(saved!.body) as Vessel;
      assert.equal(crew.credits, records[index]!.bank);
      if (index === 0) assert.deepEqual(crew.unionKit?.equipped, ['insignia']);
      else assert.equal(Object.hasOwn(crew, 'unionKit'), false);
    }
  }
  const next = await watchRegister(database, records, 26, now);
  assert.equal(next.state.unions['COLD']!.fund, total);
  await watchDawn(database, next, records, 26);
  assert.equal(records[0]!.bank, expected[0]! + 80);
});

test('charter and pledge charge an existing cold ship and a retained ship identically', async () => {
  const database = sqliteForTests();
  const cold = startWatch().slice(0, 1);
  const fresh = cold[0]!;
  fresh.bank = 2200;
  const vessel = enlist(fresh, identity(0), now);
  await database.prepare("INSERT INTO command_vessels(pilot,body) VALUES('p0',?1)").bind(JSON.stringify(vessel)).run();
  const retained = structuredClone(cold);
  delete fresh.hold;
  const world = await watchRegister(database, cold, 0, now);
  const memory = structuredClone(world);
  await watchDawn(database, world, cold, 24);
  dawn(memory, retained, 24);
  assert.equal(world.state.count['charter'], 500);
  assert.ok(world.state.count['pledged']! > 0);
  assert.deepEqual(world.state, memory.state);
  await embark(database, cold, [0]);
  assert.equal(fresh.bank, 2200 - 500 - world.state.count['pledged']!);
  assert.equal(cold[0]!.hold!.crew.credits, retained[0]!.hold!.crew.credits);
  for (const fleet of [cold, retained]) assert.equal(Object.hasOwn(fleet[0]!.hold!.crew, 'unionKit'), false);
});

test('receipts straddling UTC midnight wait for dawn, preserve retirements and close yesterday exactly once', async () => {
  const database = sqliteForTests();
  async function save(world: Snapshot, stamp: string) {
    await database.batch([
      database
        .prepare('UPDATE union_clock SET stamp=?1,revision=revision+1 WHERE revision=?2')
        .bind(stamp, world.revision),
      ...pagesFor(database, world, stamp),
    ]);
  }
  const mission = { members: ['Ada', 'Beck'], won: true, hard: true, planet: 'raum' };
  async function queue(key: string, day: number) {
    await database
      .prepare(
        `INSERT INTO union_events(receipt,body) SELECT ?1,?2
   WHERE NOT EXISTS(SELECT 1 FROM union_receipts WHERE receipt=?1)`,
      )
      .bind(key, JSON.stringify({ ...mission, key, day }))
      .run();
  }
  const yesterday = await snapshot(database, 10 * DAY);
  for (const id of ['Ada', 'Beck', 'Retiring'])
    register(yesterday.state, { id, name: id, ai: false, credits: 900, foundry: 'Jovian' });
  act(yesterday.state, 'Ada', { type: 'apply' });
  act(yesterday.state, 'Ada', {
    type: 'found',
    name: 'Shared Watch',
    tag: 'CREW',
    sigil: { base: 1, tint: 1, mark: 1 },
  });
  act(yesterday.state, 'Ada', { type: 'invite', id: 'Beck' });
  act(yesterday.state, 'Beck', { type: 'accept', tag: 'CREW' });
  report(yesterday.state, { ...mission, key: 'day10-first' });
  await save(yesterday, 'yesterday');
  await queue('day11-first', 11);
  await database
    .prepare('INSERT INTO union_events(body) VALUES(?1)')
    .bind(JSON.stringify({ retired: 'Retiring' }))
    .run();
  const watch = await watchRegister(database, [], 264, 11 * DAY + 5000);
  assert.equal(watch.pending, 0);
  assert.equal(watch.state.members['Ada']!.writs, 17);
  assert.ok(watch.state.members['Retiring']);
  await watchDawn(database, watch, [], 264);
  assert.equal(watch.pending, 2);
  assert.equal(watch.state.members['Retiring'], undefined);
  assert.equal(watch.state.members['Ada']!.writs, 34);
  assert.deepEqual(watch.state.members['Ada']!.tasks, [1, 1, 1, 1]);
  await save(watch, 'today');
  await queue('day10-second', 10);
  const late = await snapshot(database, 11 * DAY + 6000);
  assert.equal(late.state.members['Ada']!.writs, 34);
  await save(late, 'late');
  await queue('day10-third', 10);
  await queue('day10-fourth', 10);
  await queue('day11-first', 11);
  const delayed = await snapshot(database, 11 * DAY + 7000);
  assert.equal(delayed.state.members['Ada']!.writs, 41);
  assert.equal(delayed.state.members['Beck']!.writs, 41);
  assert.deepEqual(delayed.state.members['Ada']!.tasks, [1, 1, 1, 1]);
  assert.equal(delayed.state.unions['CREW']!.missions, 5);
  await save(delayed, 'done');
  const final = await snapshot(database, 11 * DAY + 8000);
  assert.equal(final.pending, 0);
  assert.equal(final.state.members['Ada']!.writs, 41);
});
