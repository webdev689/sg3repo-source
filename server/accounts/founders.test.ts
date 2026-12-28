import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { DatabaseSync } from 'node:sqlite';
import { test } from 'node:test';
import { founderGlyph, presetId } from '../../shared/crew/marketBanners.ts';
import { COURT, savedGame, vesselRoom } from '../../shared/rooms/roomNames.ts';
import { accounts } from './accountsForTests.ts';
import { keepSave, deleteSave } from './saves.ts';
import { newTicket, redeem } from './tickets.ts';
import { hashOf } from './secrets.ts';

test('the migration includes dormant accounts. Closing the window leaves their grants and later sign-ins intact', () => {
  const database = new DatabaseSync(':memory:');
  database.exec('CREATE TABLE accounts (id TEXT PRIMARY KEY); INSERT INTO accounts VALUES (1);');
  database.exec(readFileSync(new URL('migrations/0018_founders.sql', import.meta.url), 'utf8'));
  database.exec('INSERT INTO accounts VALUES (2); DROP TRIGGER grant_founder; INSERT INTO accounts VALUES (3);');
  const recipients = () =>
    database
      .prepare('SELECT account_id FROM founders ORDER BY account_id')
      .all()
      .map((row) => row['account_id']);
  assert.deepEqual(recipients(), ['1', '2']);
  database.exec('DELETE FROM accounts WHERE id = 1');
  assert.deepEqual(recipients(), ['2']);
  database.close();
});

test('Founders keep the exclusive glyph across slots and commander deletion. Market grants stay with their slot', async () => {
  const {
    deps: { database },
    guest,
    ask,
    clock,
  } = accounts();
  const read = async (token: string) => (await ask('GET', '/v1/commanders', { token })).body;
  const grants = async (token: string, room: string, slot: number) => {
    const ticket = await newTicket(database, await hashOf(token), room, slot, clock.now);
    return (await redeem(database, ticket, room, clock.now))?.glyphs;
  };
  const first = await guest();
  await database.prepare('DROP TRIGGER grant_founder').run();
  const later = await guest();
  const who = await read(first);
  assert.equal(who['founder'], true);
  assert.equal((await read(later))['founder'], false);
  for (const room of [COURT, vesselRoom('crew')])
    for (const slot of [0, 1, 2, 3]) {
      assert.deepEqual(await grants(first, room, slot), [founderGlyph]);
      assert.deepEqual(await grants(later, room, slot), []);
    }
  const account = (who['account'] as { id: string }).id;
  await keepSave(database, account, savedGame(2), '{"alias":"Mercer"}', clock.now, true);
  await database
    .prepare('INSERT INTO crews (account_id,game,body) VALUES (?1,?2,?3)')
    .bind(account, savedGame(2), '{"market":{"glyphs":[3,16]}}')
    .run();
  assert.deepEqual((await read(first))['purchases'], [[], [], [3], []]);
  assert.equal((await read(later))['purchases'], undefined);
  assert.deepEqual(await grants(first, COURT, 2), [3, founderGlyph]);
  assert.deepEqual(await grants(first, COURT, 0), [founderGlyph]);
  await deleteSave(database, account, savedGame(2));
  assert.equal((await read(first))['purchases'], undefined);
  assert.deepEqual(await grants(first, COURT, 2), [founderGlyph]);
  assert.equal(presetId(founderGlyph), 0);
});
