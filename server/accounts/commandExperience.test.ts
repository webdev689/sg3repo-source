import assert from 'node:assert/strict';
import { test } from 'node:test';
import { type FieldDoctrine, POPULATION, fieldStyles } from '../../shared/commanders.ts';
import { openingRecruit } from '../../shared/crew/recruitRoster.ts';
import { REGIONS } from '../../shared/war/galaxy.ts';
import { doctrine, fieldReport, fieldRun, familiarity, attachment } from './commandExperience.ts';
import { nameOf, pilot, population, startWatch } from './commandPopulation.ts';
import { sqliteForTests } from './sqliteForTests.ts';
import { nextWatch, risk, seedOf } from './commandTemper.ts';
import { HOUR } from './limits.ts';
import type { PilotResult } from './commandMemory.ts';

const outcome: PilotResult = {
  region: 'tern/cold-harbor',
  order: 'Defense',
  level: 4,
  primary: true,
  status: 'standing',
  lastStand: false,
  aid: false,
  rescued: false,
};

function valid(field: FieldDoctrine) {
  for (const score of [field.resolve, field.caution, field.focus, field.rescue]) {
    assert.ok(Number.isInteger(score) && score >= 0 && score <= 100);
  }
  assert.ok(fieldStyles.includes(field.style));
  assert.ok((field.history?.length ?? 0) <= 4);
  for (const text of [field.reason, ...(field.history ?? [])]) assert.ok(text.split(/\s+/).length <= 14, text);
}

test('identical pilots diverge after a missed extraction, a clean win and a rescue even with the same team result', () => {
  const row = startWatch()[0]!;
  const returned = structuredClone(row);
  const missed = structuredClone(row);
  const helped = structuredClone(row);
  for (let turn = 1; turn <= 3; turn++) {
    fieldReport(0, returned, turn, true, outcome);
    fieldReport(0, missed, turn, true, { ...outcome, status: 'left' });
    fieldReport(0, helped, turn, true, { ...outcome, aid: true });
  }
  const brave = doctrine(0, returned, 3);
  const defensive = doctrine(0, missed, 3);
  const supportive = doctrine(0, helped, 3);
  for (const field of [brave, defensive, supportive]) valid(field);
  assert.ok(defensive.caution > brave.caution);
  assert.ok(brave.resolve > defensive.resolve);
  assert.ok(supportive.rescue > brave.rescue);
  assert.equal(supportive.style, 'Support');
  assert.equal(defensive.style, 'Guard');
  assert.match(defensive.landmark!, /missed extraction after the defense at Cold Harbor, Tern/);
  assert.equal(supportive.veteran, openingRecruit(nameOf(0), { seed: seedOf(0), points: 0 }).call);
  assert.equal(familiarity(missed.temper!, outcome.region!), -23);
  assert.ok(familiarity(returned.temper!, outcome.region!) > 0);
  assert.equal(familiarity(missed.temper!, 'tern/chain-ridge'), 0);
  assert.ok(risk(missed.temper!) < risk(returned.temper!));
  missed.order = 'Off duty';
  for (let tick = 4; tick <= 48; tick++) nextWatch(0, missed, tick);
  const recovered = doctrine(0, missed, 48);
  assert.ok(recovered.caution < defensive.caution);
  assert.equal(missed.temper!.field!.fear, 0);
  assert.equal(recovered.landmark, defensive.landmark);
  assert.equal(familiarity(missed.temper!, outcome.region!) < 0, true);
  nextWatch(0, missed, 5000);
  assert.equal(doctrine(0, missed, 5000).landmark, undefined);
  assert.equal(familiarity(missed.temper!, outcome.region!), 0);
  fieldReport(0, missed, 3, false, { ...outcome, status: 'left' });
  assert.equal(missed.temper!.field!.fear, 0);
  assert.equal(doctrine(0, missed, 5000).landmark, undefined);
});

test('a delayed first report earns career credit without granting a fresh rescue bond', async () => {
  const database = sqliteForTests();
  const now = 5000 * HOUR;
  await database
    .prepare(`INSERT INTO command_flights(receipt,owner,pilots,until) VALUES('seat','owner','["p0","p1","p2"]',?1)`)
    .bind(now + 4 * HOUR)
    .run();
  const before = await population(database, now);
  for (const [id, when] of [HOUR, now - 8 * 24 * HOUR, now].entries()) {
    assert.equal(before[id]!.temper!.field, undefined);
    await database
      .prepare("INSERT INTO command_sorties(receipt,pilot,at,won,result) VALUES('drop',?1,?2,1,?3)")
      .bind('p' + id, when, JSON.stringify({ ...outcome, aid: true }))
      .run();
  }
  const after = await population(database, now + HOUR);
  const fields = after.slice(0, 3).map((row, id) => {
    assert.equal(row.xp, before[id]!.xp + 393);
    return doctrine(id, row, 5001);
  });
  assert.equal(fields[0]!.history, undefined);
  assert.equal(fields[0]!.veteran, undefined);
  assert.equal(fields[1]!.veteran, undefined);
  assert.match(fields[1]!.landmark!, /helped a squadmate/);
  assert.ok(fields[2]!.veteran);
});

test('a lost veteran is remembered by enlistment number, the replacement starts fresh, and the other berths stay intact', () => {
  const row = startWatch()[3]!;
  row.front = 'tern/cold-harbor';
  row.order = 'Expedition';
  for (let tick = 1; tick <= 5; tick++) fieldRun(3, row, tick, 2, true, 0, false, false);
  fieldRun(3, row, 6, 2, true, 1, false, false);
  const veteran = doctrine(3, row, 6).veteran;
  assert.ok(veteran);
  const person = row.temper!;
  assert.ok(attachment(person, 0) > attachment(person, 1));
  const less = structuredClone(row);
  fieldRun(3, less, 7, 2, false, 1, true, true);
  fieldRun(3, row, 7, 2, false, 0, true, true);
  row.crew[0]![2] = 4;
  assert.equal(attachment(person, 0), 0);
  assert.equal(attachment(person, 4), 0);
  assert.ok(attachment(person, 1) > 0);
  assert.ok(person.spirit < less.temper!.spirit);
  for (let tick = 8; tick < 14; tick++) fieldRun(3, row, tick, 1, true, 4, false, false);
  const after = doctrine(3, row, 14);
  assert.ok(after.veteran && after.veteran !== veteran);
  assert.equal(after.landmark, veteran + ' was replaced after the expedition at Cold Harbor, Tern.');
  assert.ok(after.history!.some((entry) => entry.startsWith(after.veteran!)));
});

test('every pilot learns from real and simulated records with a bounded archive that survives serializing', () => {
  const records = startWatch();
  const initial = JSON.stringify(records).length;
  const jobs = ['Defense', 'Expedition', 'Operation', 'Conquest'];
  for (const [index, record] of records.entries()) {
    assert.equal(doctrine(index, record, 0).history, undefined);
    fieldReport(index, record, 1, false, undefined);
    assert.equal(record.temper!.field, undefined);
    fieldReport(index, record, 1, true, { ...outcome, aid: true, lastStand: true });
    for (let tick = 2; tick <= 22; tick++) {
      record.front = REGIONS[(tick + index) % REGIONS.length]!;
      record.order = jobs[tick % jobs.length]!;
      fieldRun(index, record, tick, tick % 5, tick % 4 !== 0, tick % 4, tick % 5 === 0, false);
    }
    const mind = record.temper!.field!;
    assert.equal(mind.bonds.length, 5);
    assert.equal(mind.past.length, 4);
    const field = pilot(index, record, 22 * HOUR).mind!.field!;
    valid(field);
    assert.equal(field.history!.length, 4);
    assert.deepEqual(field, doctrine(index, structuredClone(record), 22));
  }
  assert.equal(records.length, POPULATION);
  const packed = JSON.stringify(records);
  assert.ok(packed.length - initial < POPULATION * 440);
  assert.ok(Buffer.byteLength(packed) < 1850000);
});
