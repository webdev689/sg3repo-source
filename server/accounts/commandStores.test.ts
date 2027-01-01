import assert from 'node:assert/strict';
import { test } from 'node:test';
import { now } from '../../shared/crew/crewForTests.ts';
import { LEVEL_ALLOY } from '../../shared/modulePrices.ts';
import { identity, startWatch } from './commandPopulation.ts';
import { pilotSpoils } from './commandSpoils.ts';
import { embark, unload } from './commandStores.ts';
import { enlist, prepare, reconnect, settle } from './commandVessel.ts';
import { HOUR } from './limits.ts';
import { sqliteForTests } from './sqliteForTests.ts';

test('a reconnect across midnight inspects existing kit without rotating, spending or filling empty berths', () => {
  const row = startWatch()[0]!;
  const pilot = identity(0);
  const tomorrow = now + 24 * HOUR;
  assert.equal(prepare(row, pilot, now, undefined, true), undefined);
  assert.equal(row.hold, undefined);
  row.crew = row.crew.slice(0, 1);
  const vessel = enlist(row, pilot, now);
  vessel.crew.credits = 5000;
  const before = structuredClone(row);
  const issued = prepare(row, pilot, tomorrow, undefined, true);
  assert.equal(issued?.issued.held, vessel.crew.soldiers[0]!.weapon);
  assert.deepEqual(row, before);
  vessel.crew.soldiers[0]!.recoveryUntil = tomorrow + HOUR;
  const recovering = structuredClone(row);
  assert.equal(prepare(row, pilot, tomorrow, undefined, true), undefined);
  assert.deepEqual(row, recovering);
  assert.ok(prepare(row, pilot, tomorrow));
  assert.equal(vessel.crew.soldiers.length, 4);
  assert.ok(vessel.crew.credits < 5000);
});

test('vessel refits pay the player Alloy price once per threshold and stop at the level cap', () => {
  for (const modules of [0, 3, 6, 9]) {
    const row = startWatch()[0]!;
    row.modules = modules;
    const fit = prepare(row, identity(0), now, 1)!;
    const [payment] = pilotSpoils([fit.issued], {
      hour: now / HOUR,
      region: 'tern/cold-harbor',
      order: 'Defense',
      level: 1,
      won: true,
    });
    const vessel = row.hold!;
    const price = LEVEL_ALLOY[Math.floor(modules / 3)];
    vessel.alloy = (price ?? 200) - payment!.alloy;
    assert.ok(settle(row, payment!));
    assert.equal(vessel.alloy, price === undefined ? 200 : 0);
    assert.equal(row.modules, Math.min(9, modules + 1));
    const saved = structuredClone(vessel);
    assert.equal(settle(row, payment!), undefined);
    assert.deepEqual(vessel, saved);
  }
});

test('invalid ship saves sit out a deployment without replacing inventories or blocking other pilots', async () => {
  const database = sqliteForTests();
  const records = startWatch();
  const originals = new Map<number, string>();
  for (let index = 0; index < 7; index++) {
    const hold = enlist(records[index]!, identity(index), now);
    hold.through = 17;
    if (index === 1) hold.crew.soldiers[1]!.weapon = hold.crew.soldiers[0]!.weapon;
    if (index === 2) hold.modules = 10;
    if (index === 3) hold.through = -1;
    if (index === 4) hold.intake![0]![1] = -1;
    const body = index === 5 ? originals.get(0)! : index === 6 ? '{' : JSON.stringify(hold);
    originals.set(index, body);
    await database
      .prepare('INSERT INTO command_vessels(pilot,body) VALUES(?1,?2)')
      .bind('p' + index, body)
      .run();
  }
  const fleet = startWatch();
  const invalid = await embark(database, fleet, [0, 1, 2, 3, 4, 5, 6, 7]);
  assert.deepEqual(invalid, new Set([1, 2, 3, 4, 5, 6]));
  assert.equal(fleet[0]!.hold!.through, 17);
  assert.equal(fleet[7]!.hold, undefined);
  for (const id of invalid) assert.equal(fleet[id]!.hold, undefined);
  const stamp = 'verified';
  fleet[0]!.hold!.through++;
  await database.batch([
    database.prepare("INSERT INTO command_population(id,hour,body,stamp) VALUES(1,1,'[]',?1)").bind(stamp),
    ...unload(database, fleet, stamp, true),
  ]);
  const { results } = await database
    .prepare('SELECT pilot,body FROM command_vessels')
    .all<{ pilot: string; body: string }>();
  assert.equal(results.length, originals.size);
  for (const { pilot, body } of results) {
    const index = Number(pilot.slice(1));
    if (index === 0) assert.equal((JSON.parse(body) as { through: number }).through, 18);
    else assert.equal(body, originals.get(index));
  }
});

test('a title or a region that is gone costs a pilot their title progress, and never their ship', async () => {
  const database = sqliteForTests();
  const hold = enlist(startWatch()[0]!, identity(0), now);
  for (const titles of [
    { earned: [999], tasks: {} },
    { earned: [], tasks: { gone: 3 } },
    { earned: [], tasks: { 'operation-regions': ['gone/place'] } },
  ]) {
    await database
      .prepare("INSERT OR REPLACE INTO command_vessels(pilot,body) VALUES('p0',?1)")
      .bind(JSON.stringify({ ...hold, titles }))
      .run();
    const fleet = startWatch();
    assert.equal((await embark(database, fleet, [0])).size, 0);
    assert.equal(fleet[0]!.hold!.titles, undefined);
    assert.equal(fleet[0]!.hold!.crew.credits, hold.crew.credits);
  }
});

test('the first berth and legacy room recruit carry one bond through repeated intake loads', () => {
  const record = startWatch()[0]!;
  record.temper!.field = {
    fear: 0,
    care: 0,
    confidence: 50,
    practice: 0,
    hour: 1,
    bonds: [
      [-1, 40],
      [0, 65],
      [1, 55],
    ],
    past: [
      [1, 'tern/cold-harbor', 'Defense', 0, 1, 18],
      [1, 'tern/cold-harbor', 'Defense', 1, 1, 18],
    ],
  };
  const { crew } = enlist(record, identity(0), now);
  const leader = crew.soldiers[0]!;
  const mate = crew.soldiers[1]!;
  const field = record.temper!.field;
  assert.deepEqual(field.bonds, [
    [leader.serial, 65],
    [mate.serial, 55],
  ]);
  assert.deepEqual(field.calls, [
    [leader.serial, leader.call],
    [mate.serial, mate.call],
  ]);
  const saved = structuredClone(field);
  reconnect(record);
  assert.deepEqual(field, saved);
});
