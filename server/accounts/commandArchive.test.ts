import assert from 'node:assert/strict';
import { test } from 'node:test';
import { PILOT_LIMIT } from '../../shared/commanders.ts';
import { packArchive, readArchive } from './commandArchive.ts';
import { introduce, startWatch, population, type RecordOfService } from './commandPopulation.ts';
import { HOUR } from './limits.ts';
import { archive } from './commandRehearsal.ts';
import { sqliteForTests } from './sqliteForTests.ts';
import type { Db } from './database.ts';

const founded = 510000;
const mature = founded + 24 * 50;

function save(database: Db, fleet: RecordOfService[], generation: string, hour: number, previous: string | null) {
  const packed = packArchive(database, fleet, generation, founded);
  const update = database
    .prepare(
      `INSERT INTO command_population(id,hour,body,stamp) VALUES(1,?1,?2,?3)
     ON CONFLICT(id) DO UPDATE SET hour=?1,body=?2,stamp=?3 WHERE stamp=?4`,
    )
    .bind(hour, packed.body, generation, previous);
  return [update, ...packed.writes];
}

async function header(database: Db) {
  const row = await database
    .prepare('SELECT hour,body FROM command_population WHERE id=1')
    .first<{ hour: number; body: string }>();
  assert.ok(row);
  return row;
}

function grown() {
  const initial = startWatch();
  introduce(initial, founded, mature);
  assert.equal(initial.length, PILOT_LIMIT);
  return initial.map((person, index) => ({
    ...person,
    bank: index,
    // An encoded character can occupy more than one byte. Every page, including
    // the last, contains enough multibyte text to catch a UTF-16 length estimate.
    front: '界'.repeat(600) + index,
  }));
}

test('a full watch restores every career across UTF-8 pages, a private stamp advance and a shorter revision', async () => {
  const database = sqliteForTests();
  const records = grown();
  const expected = archive(records);
  await database.batch(save(database, records, 'first', mature, null));
  const original = await header(database);
  assert.ok(original.body.length < 200);
  const sizes = await database
    .prepare('SELECT length(CAST(body AS BLOB)) AS bytes FROM command_pages')
    .all<{ bytes: number }>();
  assert.ok(sizes.results.length > 3 && sizes.results.every(({ bytes }) => bytes <= 720000));
  await database.prepare("UPDATE command_population SET stamp='issue' WHERE id=1").run();
  const stored = await readArchive(database, original);
  assert.equal(stored?.founded, founded);
  assert.ok(stored && archive(stored.records) === expected);
  const fresh = await population(database, mature * HOUR);
  assert.ok(archive(fresh) === expected);
  assert.equal(fresh.at(-1)?.joined, mature);

  // A loser must neither remove nor replace the winner's pages or payment cursor.
  const stale = save(database, startWatch(), 'stale', mature + 1, 'first');
  const [miss] = await database.batch(stale);
  assert.equal(miss?.meta.changes, 0);
  assert.ok(archive((await readArchive(database, original))!.records) === expected);
  for (const record of records) record.front = '';
  // The first query starts on the old generation. The second can only see the new one.
  const inFlight = readArchive(database, original);
  await database.batch(save(database, records, 'second', mature + 1, 'issue'));
  assert.equal(await inFlight, undefined);
  assert.equal(await readArchive(database, original), undefined);
  const active = await header(database);
  assert.deepEqual((await readArchive(database, active))?.records, records);
  const old = await database.prepare("SELECT page FROM command_pages WHERE generation!='second'").first();
  assert.equal(old, null);
  await database.prepare('DELETE FROM command_population').run();
  assert.equal(await database.prepare('SELECT page FROM command_pages').first(), null);
});

test('a failed page rolls back its header, pages and the rest of a watch together', async () => {
  const database = sqliteForTests();
  const fleet = startWatch();
  await database.batch(save(database, fleet, 'first', founded, null));
  const before = await header(database);
  const next = save(database, fleet, 'bad', founded + 1, 'first');
  next.push(database.prepare('UPDATE command_population SET last_seq=70'));
  next.push(database.prepare("INSERT INTO command_pages(page,generation,first_pilot,body) VALUES(-1,'bad',1,'[]')"));
  await assert.rejects(database.batch(next));
  assert.deepEqual(await header(database), before);
  assert.deepEqual(await database.prepare('SELECT last_seq FROM command_population').first(), { last_seq: 0 });
  assert.deepEqual((await readArchive(database, before))?.records, fleet);
});

test('a corrupt watch fails closed and an old array remains an unmodified same-hour read', async () => {
  const database = sqliteForTests();
  const fleet = startWatch();
  const legacy = { hour: founded, body: archive(fleet) };
  assert.deepEqual(await readArchive(database, legacy), { records: fleet, founded: undefined });
  const invalid = [fleet.slice(1), [...fleet, fleet[0]!]];
  for (const rows of invalid) {
    assert.throws(() => packArchive(database, rows, 'short', founded));
    await assert.rejects(readArchive(database, { ...legacy, body: archive(rows) }));
  }
  await database.batch(save(database, fleet, 'first', founded, null));
  const row = await header(database);
  await database.prepare('UPDATE command_pages SET first_pilot=1 WHERE page=0').run();
  await assert.rejects(readArchive(database, row), /out of sequence/);
  await database.prepare('DELETE FROM command_pages WHERE page=0').run();
  await assert.rejects(readArchive(database, row), /Missing/);
  await assert.rejects(readArchive(database, { ...row, hour: founded - 1 }), /header/);
  fleet[0]!.front = '界'.repeat(240000);
  assert.throws(() => packArchive(database, fleet, 'oversized', founded), /budget/);
});
