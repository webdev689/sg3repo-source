import assert from 'node:assert/strict';
import { test } from 'node:test';
import { savedGame } from '../../shared/rooms/roomNames.ts';
import { PLEDGES_MOST, linkedCommander, linkedPledges } from './linked.ts';
import { keepSave } from './saves.ts';
import { sqliteForTests } from './sqliteForTests.ts';

/** Accounts linked to Discord, each with its username and its slots' files, saved in the order they are given. */
async function linked(accounts: Record<string, { username?: string; saves?: [slot: number, file: object][] }>) {
  const database = sqliteForTests();
  let savedAt = 0;
  for (const [discord, { username = null, saves = [] }] of Object.entries(accounts)) {
    await database
      .prepare('INSERT INTO accounts (id, username, username_key, discord_id, created_at) VALUES (?1, ?2, ?2, ?3, 1)')
      .bind(`account-${discord}`, username, discord)
      .run();
    for (const [slot, file] of saves)
      assert.ok(await keepSave(database, `account-${discord}`, savedGame(slot), JSON.stringify(file), ++savedAt, true));
  }
  return database;
}

test('pledges: each linked member answers the faction of the pledged commander last played, or null', async () => {
  const database = await linked({
    '801': {
      saves: [
        [0, { pledge: 'Crimson' }],
        [2, { pledge: 'Jovian' }],
      ],
    },
    '802': {
      saves: [
        [1, { pledge: 'Dorset' }],
        [0, { pledge: null }],
      ],
    },
    '803': { saves: [[0, { pledge: null }]] },
    '804': {},
  });
  assert.deepEqual(await linkedPledges(database, ['801', '802', '803', '804', '805']), {
    '801': 'Jovian',
    '802': 'Dorset',
    '803': null,
    '804': null,
  });
  assert.deepEqual(await linkedPledges(database, []), {});
  await keepSave(database, 'account-801', savedGame(0), '{"pledge":"Crimson"}', 99, true);
  assert.deepEqual(await linkedPledges(database, ['801']), { '801': 'Crimson' }, 'the one played since');
});

test('pledges: a file of a game no slot keeps is not read, and too many ids answer nothing', async () => {
  const database = await linked({ '801': { saves: [[0, { pledge: 'Crimson' }]] } });
  await keepSave(database, 'account-801', 'hollow-orbit.2', '{"pledge":"Dorset"}', 99, true);
  assert.deepEqual(await linkedPledges(database, ['801']), { '801': 'Crimson' });
  const many = Array.from({ length: PLEDGES_MOST + 1 }, (_none, index) => String(index));
  assert.deepEqual(await linkedPledges(database, ['801', ...many]), {});
});

test("commander: a member's commander last played and their faction, and nothing else of theirs", async () => {
  const database = await linked({
    '801': { username: 'Mariner', saves: [[0, { alias: 'Vesper', pledge: 'Saturnian' }]] },
    '802': { username: 'Kestrel' },
  });
  assert.deepEqual(await linkedCommander(database, '801'), { name: 'Vesper', faction: 'Saturnian' });
  assert.deepEqual(await linkedCommander(database, '802'), { name: 'Kestrel', faction: null });
  assert.equal(await linkedCommander(database, '803'), null);
});
