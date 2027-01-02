import assert from 'node:assert/strict';
import { test } from 'node:test';
import { readFileSync, readdirSync } from 'node:fs';
import { DatabaseSync } from 'node:sqlite';
import { crewOf } from '../../shared/crew/crewForTests.ts';
import { savedGame } from '../../shared/rooms/roomNames.ts';
import type { Board, PublicService } from '../../shared/rooms/departures.ts';
import { accounts } from './accountsForTests.ts';
import { stay } from './places.ts';
import { deleteSave } from './saves.ts';
import { act, register } from '../../shared/union/registry.ts';
import { pagesFor, snapshot } from './unionStore.ts';
import type { Db } from './database.ts';
import { service } from './departures.ts';

async function square() {
  const api = accounts();
  const database = api.deps.database;
  const visitor = async (name: string) => {
    const token = await api.named(name);
    const account = (await database
      .prepare('SELECT id FROM accounts WHERE username=?1')
      .bind(name)
      .first<{ id: string }>())!.id;
    const ask = (ask: string, name = '') => api.ask('POST', '/v1/social/ask', { token, body: { ask, name } });
    const look = async (name = '') => {
      const result = await api.ask('POST', '/v1/social', { token, body: { ask: 'court', name } });
      assert.equal(result.status, 200, JSON.stringify(result.body));
      return result.body as unknown as { board: Board | null; inspected: PublicService | null; invites: string[] };
    };
    return { token, account, ask, look, place: { account, network: name, slot: 1 } };
  };
  const ada = await visitor('Ada'),
    ben = await visitor('Ben'),
    cat = await visitor('Cat');
  const people = [ada.place, ben.place, cat.place];
  const arrive = (copy = 1, group = people) =>
    stay(
      database,
      copy,
      group,
      group.map((person) => person.account),
      api.clock.now,
    );
  return { ...api, database, ada, ben, cat, people, arrive };
}

test('Only leaders in this Court can recruit. Interest leaves membership unchanged until an actual invite is accepted.', async () => {
  const { database, ada, ben, cat, people, arrive } = await square();
  assert.equal((await ada.ask('post', '0/1')).status, 409);
  await arrive();
  for (const invalid of ['0/5', '4/1', 'private', '1/2/3']) assert.equal((await ada.ask('post', invalid)).status, 409);
  assert.equal((await ada.ask('post', '2/2')).status, 409);
  await database
    .prepare('INSERT INTO saves VALUES (?1,?2,?3,0)')
    .bind(ada.account, savedGame(1), JSON.stringify({ alias: 'Mercer', haul: { bank: { credits: 1400 } } }))
    .run();
  assert.equal((await ada.look()).board?.hardest, 2);
  assert.equal((await ada.ask('post', '2/2')).status, 200);
  assert.deepEqual((await ben.look()).board?.notices, [
    { name: 'Ada', mode: 2, difficulty: 2, seats: 3, interested: false },
  ]);
  assert.equal((await ben.ask('interest', 'Ada')).status, 200);
  assert.equal((await ben.look()).board?.notices[0]?.interested, true);
  assert.deepEqual((await ada.look()).board?.volunteers, ['Ben']);
  assert.deepEqual((await cat.look()).board?.volunteers, []);
  assert.deepEqual((await ben.look()).invites, []);
  assert.equal((await ben.ask('accept', 'Ada')).status, 409);
  await ben.ask('retract', 'Ada');
  assert.deepEqual((await ada.look()).board?.volunteers, []);
  await ben.ask('interest', 'Ada');
  await ada.ask('invite', 'Ben');
  assert.deepEqual((await ben.look()).invites, ['Ada']);
  assert.equal((await ben.ask('accept', 'Ada')).status, 200);
  assert.equal((await cat.look()).board?.notices[0]?.seats, 2);
  assert.equal((await ben.ask('post', '0/0')).status, 409);
  await ada.ask('lead', 'Ben');
  assert.deepEqual((await cat.look()).board?.notices, []);
  assert.equal((await ben.ask('post', '3/1')).status, 200);
  await arrive(2, [cat.place]);
  assert.equal((await cat.ask('interest', 'Ben')).status, 409);
  assert.deepEqual((await cat.look()).board?.notices, []);
  await arrive(1, people);
  await cat.ask('interest', 'Ben');
  await ben.ask('block', 'Cat');
  assert.deepEqual((await ben.look()).board?.volunteers, []);
  assert.deepEqual((await cat.look()).board?.notices, []);
  await ben.ask('post', 'close');
  assert.deepEqual((await ben.look()).board?.notices, []);
});

test('Changing commander, boarding, expiry and a stale seat cannot revive a notice or transfer volunteers', async () => {
  const { ada, ben, people, arrive, clock } = await square();
  await arrive();
  await ada.ask('post', '1/1');
  await ben.ask('interest', 'Ada');
  ada.place.slot = 2;
  await arrive();
  assert.deepEqual((await ben.look()).board?.notices, []);
  await ada.ask('post', '1/1');
  await arrive(1, people.slice(1));
  await arrive();
  assert.deepEqual((await ben.look()).board?.notices, []);
  await ada.ask('post', '1/1');
  clock.now += 151_000;
  await arrive();
  assert.deepEqual((await ben.look()).board?.notices, []);
  await ada.ask('post', '1/1');
  for (let minute = 0; minute < 10; minute++) {
    clock.now += 60_000;
    await arrive();
  }
  assert.deepEqual((await ben.look()).board?.notices, []);
  clock.now += 601_000;
  assert.equal((await ben.look()).board, null);
  await arrive();
  assert.deepEqual((await ben.look()).board?.notices, []);
});

test('Inspection exposes settled command totals and the current lead kit in the exact visiting slot only', async () => {
  const { database, ada, ben, arrive, clock } = await square();
  const { crew } = crewOf(1, 'Mercer');
  const save = async (slot: number) => {
    const game = savedGame(slot);
    await database
      .prepare('INSERT INTO saves VALUES (?1,?2,?3,?4)')
      .bind(ada.account, game, JSON.stringify({ alias: 'Mercer' }), clock.now)
      .run();
    await database
      .prepare('INSERT INTO crews VALUES (?1,?2,?3)')
      .bind(ada.account, game, JSON.stringify({ ...crew(), tally: { missions: 4, wins: 3, kills: 20, rescues: 1 } }))
      .run();
  };
  await arrive();
  await save(0);
  assert.equal((await ben.look('Ada')).inspected, null);
  await save(1);
  const card = (await ben.look('Ada')).inspected!;
  assert.deepEqual(Object.keys(card).sort(), ['faction', 'kills', 'kit', 'missions', 'name', 'rescues', 'wins']);
  assert.deepEqual(
    [card.faction, card.missions, card.wins, card.kills, card.rescues],
    ['Jovian Syndicate', 4, 3, 20, 1],
  );
  assert.equal(card.kit?.weapon, 'Horizon');
  assert.deepEqual(Object.keys(card.kit).sort(), ['rarity', 'throwable', 'utility', 'weapon']);
  await database
    .prepare('UPDATE crews SET body=?1 WHERE account_id=?2')
    .bind(JSON.stringify({ ...crew(), squad: [] }), ada.account)
    .run();
  assert.equal((await ben.look('Ada')).inspected?.kit, undefined);
  await ada.ask('block', 'Ben');
  assert.equal((await ben.look('Ada')).inspected, null);
});

test('A stale roster cannot authorize a replacement commander after deletion and lease expiry', async () => {
  const { ada, database, people, arrive, clock } = await square();
  await arrive();
  await ada.ask('post', '1/1');
  await deleteSave(database, ada.account, savedGame(ada.place.slot));
  clock.now += 151_000;
  await stay(database, 1, people, [], clock.now);
  assert.equal((await ada.look()).board, null);
  assert.equal((await ada.ask('post', '1/1')).status, 409);
  await arrive();
  assert.deepEqual((await ada.look()).board?.notices, []);
});

test('Leaving as leader retires invitations and the notice even when the Company dissolves', async () => {
  const { ada, ben, cat, arrive } = await square();
  await arrive();
  await ada.ask('post', '0/0');
  await ada.ask('invite', 'Ben');
  await ben.ask('accept', 'Ada');
  await ada.ask('invite', 'Cat');
  assert.equal((await cat.ask('interest', 'Ada')).status, 409);
  await ada.ask('leave');
  const state = await cat.look();
  assert.deepEqual(state.board?.notices, []);
  assert.deepEqual(state.invites, []);
  assert.equal((await cat.ask('accept', 'Ada')).status, 409);
});

test('Renewing an expired invitation consumes interest and declining does not revive it', async () => {
  const { ada, ben, arrive, clock } = await square();
  await arrive();
  await ada.ask('invite', 'Ben');
  clock.now += 601_000;
  await arrive();
  await ada.ask('post', '0/0');
  await ben.ask('interest', 'Ada');
  assert.deepEqual((await ada.look()).board?.volunteers, ['Ben']);
  await ada.ask('invite', 'Ben');
  await ben.ask('decline', 'Ada');
  assert.deepEqual((await ada.look()).board?.volunteers, []);
  assert.equal((await ben.look()).board?.notices[0]?.interested, false);
});

test('the Group Finder uses the current orbit, respects blocks and retires a notice on changing planets', async () => {
  const { ada, ben, cat, database, clock, arrive } = await square();
  const board = async (account: string, planet: string, copy = 0) => {
    await database
      .prepare(
        `INSERT INTO orbits (account_id,ship,planet,copy,place,callsign,vessel,livery,slot,until)
    VALUES (?1,?1,?2,?3,0,'pilot','ship',0,1,?4)
    ON CONFLICT(account_id) DO UPDATE SET planet=excluded.planet,copy=excluded.copy,until=excluded.until`,
      )
      .bind(account, planet, copy, clock.now + 100000)
      .run();
  };
  await board(ada.account, 'Raum');
  await board(ben.account, 'Raum');
  await board(cat.account, 'Raum', 1);
  assert.equal((await ada.ask('post', '1/1')).status, 200);
  assert.equal((await ben.look()).board?.notices[0]?.name, 'Ada');
  assert.deepEqual((await cat.look()).board?.notices, []);
  assert.equal((await cat.ask('interest', 'Ada')).status, 409);
  assert.equal((await ben.ask('interest', 'Ada')).status, 200);
  assert.deepEqual((await ada.look()).board?.volunteers, ['Ben']);
  await board(ada.account, 'Elsewhere');
  await board(ada.account, 'Raum');
  assert.deepEqual((await ben.look()).board?.notices, []);
  await ada.ask('post', '0/1');
  await arrive(0, [ben.place]);
  assert.deepEqual((await ben.look()).board?.notices, []);
  await arrive(0, []);
  await ben.ask('block', 'Ada');
  assert.deepEqual((await ben.look()).board?.notices, []);
  clock.now += 110000;
  await board(ada.account, 'Raum');
  assert.deepEqual((await ada.look()).board?.notices, []);
});

test('a missed Court departure cannot export a post to orbit or erase a later orbit group', async () => {
  const { ada, ben, cat, database, clock, arrive, people } = await square();
  await arrive();
  assert.equal((await ada.ask('post', '1/1')).status, 200);
  assert.equal((await ben.ask('interest', 'Ada')).status, 200);
  clock.now += 151_000;
  for (const { account } of people) {
    await database
      .prepare(
        `INSERT INTO orbits (account_id,ship,planet,copy,place,callsign,vessel,livery,slot,until)
         VALUES (?1,?1,'Raum',1,0,'pilot','ship',0,1,?2)`,
      )
      .bind(account, clock.now + 100_000)
      .run();
  }
  assert.deepEqual((await cat.look()).board?.notices, []);
  assert.deepEqual((await ada.look()).board?.volunteers, []);
  assert.equal((await cat.ask('interest', 'Ada')).status, 409);
  assert.equal((await ben.ask('post', '0/1')).status, 200);
  assert.equal((await ada.ask('interest', 'Ben')).status, 200);
  await arrive(1, []);
  assert.deepEqual((await ben.look()).board?.volunteers, ['Ada']);
  assert.equal((await cat.look()).board?.notices[0]?.name, 'Ben');
  // A new landing supersedes the orbit. A stale vessel disconnect cannot remove a fresh Court post.
  await arrive();
  assert.deepEqual((await cat.look()).board?.notices, []);
  assert.equal((await ada.ask('post', '1/1')).status, 200);
  assert.equal((await ben.ask('interest', 'Ada')).status, 200);
  await database.prepare('DELETE FROM orbits').run();
  assert.deepEqual((await ada.look()).board?.volunteers, ['Ben']);
  assert.equal((await cat.look()).board?.notices[0]?.name, 'Ada');
});

test('upgrading a populated Court retains eligible posts, applicants and deletion cascades', () => {
  const sqlite = new DatabaseSync(':memory:', { enableForeignKeyConstraints: true });
  try {
    const files = new URL('migrations/', import.meta.url);
    for (const name of readdirSync(files)
      .filter((name) => name.endsWith('.sql'))
      .sort()) {
      if (name === '0022_relay.sql') break;
      sqlite.exec(readFileSync(new URL(name, files), 'utf8'));
    }
    sqlite.exec(`
      INSERT INTO accounts (id, created_at) VALUES ('host', 0), ('guest', 0);
      INSERT INTO places (account_id, copy, network, until, slot)
        VALUES ('host', 0, 'home', 150000, 1), ('guest', 0, 'away', 150000, 0);
      INSERT INTO departures VALUES ('host', 2, 1, 600000);
      INSERT INTO volunteers VALUES ('guest', 'host');
      BEGIN;
    `);
    sqlite.exec(readFileSync(new URL('0022_relay.sql', files), 'utf8'));
    sqlite.exec('COMMIT');
    assert.deepEqual(sqlite.prepare('PRAGMA foreign_key_check').all(), []);
    const group = sqlite.prepare('SELECT * FROM departures JOIN volunteers USING (host)').get();
    assert.deepEqual(
      { ...group },
      {
        host: 'host',
        mode: 2,
        difficulty: 1,
        until: 600000,
        planet: null,
        visitor: 'guest',
      },
    );
    sqlite.exec("DELETE FROM accounts WHERE id='host'");
    assert.deepEqual(sqlite.prepare('SELECT * FROM departures').all(), []);
    assert.deepEqual(sqlite.prepare('SELECT * FROM volunteers').all(), []);
  } finally {
    sqlite.close();
  }
});

test('Inspect reads the selected slot’s outfit and insignia from its own Union handle, even for identical callsigns', async () => {
  const { database, ada, ben, arrive, clock } = await square();
  const world = await snapshot(database, clock.now);
  const { state } = world;
  const look = { face: 3, skin: 2, hair: 4, color: 1, beard: 3, headset: 1, outfit: 6 };
  const sigil = { base: 2, mark: 1, tint: 3, accent: 1, frame: 2, metal: 0, pattern: 1 };
  const alias = 'Mercer';
  const { crew } = crewOf(1, alias);
  const hull = { vessel: 'Bright Star', modules: 53, livery: 47 };
  for (const slot of [1, 0]) {
    const id = 'private-handle-' + slot;
    const game = savedGame(slot);
    const save = {
      alias,
      pledge: 'Jovian',
      look: { ...look, face: slot ? 3 : 0, private: 'secret' },
      intro: { ...hull, vessel: slot ? hull.vessel : 'Other Ship', seed: 9000 + slot },
      haul: { bank: { credits: 500 } },
    };
    await database.batch([
      database
        .prepare('INSERT INTO saves VALUES (?1,?2,?3,?4)')
        .bind(ada.account, game, JSON.stringify(save), clock.now + (slot ? 0 : 1000)),
      database.prepare('INSERT INTO crews VALUES (?1,?2,?3)').bind(ada.account, game, JSON.stringify(crew())),
      database
        .prepare('INSERT INTO union_handles(account_id,game,actor) VALUES (?1,?2,?3)')
        .bind(ada.account, game, id),
    ]);
    const member = register(state, { id, name: alias, foundry: 'Jovian', ai: false, credits: 500 });
    act(state, id, { type: 'apply' });
    act(state, id, { type: 'found', name: slot ? 'Blue Haven' : 'Rogue Band', tag: slot ? 'BLUE' : 'BAND', sigil });
    member.owned = { outfit: 1, insignia: 1 };
    act(state, id, { type: 'equip', item: slot ? 'outfit' : 'insignia' });
  }
  const publish = (stamp: string) =>
    database.batch([
      database.prepare('UPDATE union_clock SET stamp=?1,revision=revision+1').bind(stamp),
      ...pagesFor(database, world, stamp),
    ]);
  await publish('first');
  await arrive();
  const card = (await ben.look('Ada')).inspected!;
  const expected = {
    alias,
    foundry: 'Jovian',
    ...hull,
    look: { ...look, officer: false },
    union: { name: 'Blue Haven', tag: 'BLUE', sigil, rank: 'Leader', outfit: true, insignia: false },
  };
  assert.deepEqual(card.commander, expected);
  assert.equal(card.kit?.weapon, 'Horizon');
  assert.doesNotMatch(
    JSON.stringify(card),
    /secret|private-handle|credits|seed|serial|owner|account|roster|owned|BAND|Other Ship/,
  );
  assert.equal(JSON.stringify(card).includes(ada.account), false);
  assert.equal((await ada.look('Ada')).inspected, null);
  const pages: number[] = [];
  const binding: Db = {
    prepare: (sql) => database.prepare(sql),
    async batch<Row>(statements: Parameters<Db['batch']>[0]) {
      const answer = await database.batch<Row>(statements);
      pages.push(answer[1]!.results.length);
      return answer;
    },
  };
  const inspect = () => service(binding, ben.account, 'Ada', clock.now);
  assert.deepEqual((await inspect())?.commander, expected);
  assert.deepEqual((await inspect())?.commander, expected);
  assert.deepEqual(pages, [1, 0], 'a different binding reads its own register only once per stamp');
  const newSigil = { ...sigil, mark: 3 };
  act(state, 'private-handle-1', { type: 'sigil', sigil: newSigil });
  act(state, 'private-handle-1', { type: 'equip', item: 'insignia' });
  act(state, 'private-handle-1', { type: 'equip', item: 'outfit' });
  register(state, { id: 'peer', name: alias, foundry: 'Jovian', ai: false, credits: 0 });
  act(state, 'private-handle-1', { type: 'invite', id: 'peer' });
  act(state, 'peer', { type: 'accept', tag: 'BLUE' });
  act(state, 'private-handle-1', { type: 'transfer', id: 'peer' });
  await publish('changed');
  const changed = { ...expected.union, rank: 'Officer', outfit: false, insignia: true, sigil: newSigil };
  assert.deepEqual((await ben.look('Ada')).inspected?.commander?.union, changed);
  assert.deepEqual((await inspect())?.commander?.union, changed);
  assert.equal(pages.at(-1), 1, 'the new revision invalidates the projection');
  ada.place.slot = 0;
  await arrive();
  assert.equal((await ben.look('Ada')).inspected?.commander?.union?.tag, 'BAND');
  assert.equal((await ben.look('Ada')).inspected?.commander?.vessel, 'Other Ship');
  assert.equal((await inspect())?.commander?.union?.tag, 'BAND');
  assert.equal(pages.at(-1), 0, 'a second handle in the same revision uses its own entry');
  await ben.ask('block', 'Ada');
  assert.equal(await inspect(), null, 'a warm roll never authorizes a blocked player');
  await ben.ask('unblock', 'Ada');
  await database.batch([
    database.prepare("UPDATE union_clock SET stamp='damaged',revision=revision+1"),
    database.prepare("UPDATE union_pages SET body='broken'"),
  ]);
  const damaged = (await ben.look('Ada')).inspected!;
  assert.equal(damaged.commander?.union, undefined);
  assert.equal(damaged.commander?.look?.face, 0);
  assert.equal(damaged.kit?.weapon, 'Horizon');
  await ben.ask('block', 'Ada');
  assert.equal((await ben.look('Ada')).inspected, null);
});

test('a public look survives a missing crew, filtered hull or damaged roster without inventing service totals', async () => {
  const { database, ada, ben, arrive, clock } = await square();
  const game = savedGame(1);
  const look = { face: 0, skin: 1, hair: 5, color: 2, beard: 2, headset: 0, outfit: 3 };
  const save = { alias: 'Admin', pledge: 'Crimson', look, intro: { vessel: 'Moderator', seed: 5 } };
  await database
    .prepare('INSERT INTO saves VALUES (?1,?2,?3,?4)')
    .bind(ada.account, game, JSON.stringify(save), clock.now)
    .run();
  await arrive();
  const expected = {
    name: 'Ada',
    faction: 'Crimson Foundry',
    recordUnavailable: true,
    commander: {
      alias: 'Commander',
      foundry: 'Crimson',
      vessel: '',
      livery: -1,
      modules: 0,
      union: null,
      look: { ...look, officer: false, outfit: 2 },
    },
  };
  assert.deepEqual((await ben.look('Ada')).inspected, expected);
  await database.prepare("INSERT INTO crews VALUES (?1,?2,'broken')").bind(ada.account, game).run();
  assert.deepEqual((await ben.look('Ada')).inspected, expected);
  await database
    .prepare('UPDATE crews SET body=?1')
    .bind(JSON.stringify(crewOf(1, 'Admin').crew()))
    .run();
  assert.deepEqual(
    (await ben.look('Ada')).inspected,
    expected,
    'a conflicting crew faction cannot supply totals or gear',
  );
  await database
    .prepare('UPDATE saves SET body=?1')
    .bind(JSON.stringify({ ...save, cleared: true, intro: undefined }))
    .run();
  assert.equal((await ben.look('Ada')).inspected?.commander?.vessel, 'Iron Vow');
  await database
    .prepare('UPDATE saves SET body=?1')
    .bind(JSON.stringify({ ...save, look: { face: 42 } }))
    .run();
  assert.equal((await ben.look('Ada')).inspected?.commander?.look, undefined);
  await database
    .prepare('UPDATE saves SET body=?1')
    .bind(JSON.stringify({ ...save, pledge: 'constructor' }))
    .run();
  assert.equal((await ben.look('Ada')).inspected, null);
});

test('a Court seat overrides an older orbit slot and a departed peer cannot still be inspected', async () => {
  const { database, ada, ben, cat, arrive, clock } = await square();
  for (const slot of [0, 1]) {
    const save = { alias: slot ? 'Court' : 'Orbit', pledge: 'Saturnian', intro: { vessel: 'Light Star' } };
    await database
      .prepare('INSERT INTO saves VALUES (?1,?2,?3,?4)')
      .bind(ada.account, savedGame(slot), JSON.stringify(save), clock.now)
      .run();
  }
  for (const { account } of [ada, ben, cat])
    await database
      .prepare(
        `INSERT INTO orbits(account_id,ship,planet,copy,place,callsign,vessel,livery,slot,until)
    VALUES (?1,?1,'Raum',?2,0,'Orbit','Other Ship',0,0,?3)`,
      )
      .bind(account, Number(account === cat.account), clock.now + 100000)
      .run();
  assert.equal((await ben.look('Ada')).inspected?.commander?.alias, 'Orbit');
  assert.equal((await cat.look('Ada')).inspected, null);
  await arrive(1, [ada.place]);
  assert.equal((await ben.look('Ada')).inspected, null);
  await arrive();
  assert.equal((await ben.look('Ada')).inspected?.commander?.alias, 'Court');
  await deleteSave(database, ada.account, savedGame(1));
  assert.equal((await ben.look('Ada')).inspected, null);
});

test('only cleared returning commanders can show their appearance before pledging to a foundry', async () => {
  const { database, ada, ben, arrive, clock } = await square();
  const game = savedGame(1);
  const alias = 'Vale';
  const look = { face: 1, skin: 2, hair: 3, color: 4, beard: 1, headset: 0, outfit: 4 };
  const base = { version: 3, save: 'orbit', cleared: true, alias, look };
  const write = (extra: object) =>
    database
      .prepare('INSERT INTO saves VALUES (?1,?2,?3,?4) ON CONFLICT(account_id,game) DO UPDATE SET body=excluded.body')
      .bind(ada.account, game, JSON.stringify({ ...base, ...extra }), clock.now)
      .run();
  const expected = {
    name: 'Ada',
    faction: 'Unpledged',
    recordUnavailable: true,
    commander: {
      alias,
      look: { ...look, officer: false },
      foundry: null,
      union: null,
      vessel: 'Iron Vow',
      livery: -1,
      modules: 0,
    },
  };
  await arrive();
  for (const extra of [
    { cleared: false },
    { cleared: 1 },
    { cleared: false, pledge: null },
    { pledge: 'Unknown' },
    { pledge: '' },
  ]) {
    await write(extra);
    assert.equal((await ben.look('Ada')).inspected, null);
  }
  await write({});
  assert.deepEqual((await ben.look('Ada')).inspected, expected);
  await write({ pledge: null });
  await database
    .prepare('INSERT INTO crews VALUES (?1,?2,?3)')
    .bind(ada.account, game, JSON.stringify(crewOf(1, alias).crew()))
    .run();
  assert.deepEqual((await ben.look('Ada')).inspected, expected, 'a stale crew cannot pledge for a returning commander');
  await write({ pledge: 'Jovian' });
  const card = (await ben.look('Ada')).inspected;
  assert.equal(card?.commander?.foundry, 'Jovian');
  assert.equal(card?.kit?.weapon, 'Horizon');
});
