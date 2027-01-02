import assert from 'node:assert/strict';
import { readFileSync, readdirSync } from 'node:fs';
import { DatabaseSync } from 'node:sqlite';
import { test } from 'node:test';
import { POPULATION } from '../../shared/commanders.ts';
import { now, sent, sortie } from '../../shared/crew/crewForTests.ts';
import type { Sent, Sortie } from '../../shared/crew/sortie.ts';
import { savedGame } from '../../shared/rooms/roomNames.ts';
import { accounts } from './accountsForTests.ts';
import { connection, impression, pilotResult } from './commandMemory.ts';
import { pay } from './earnings.ts';
import { population } from './commandPopulation.ts';
import { watch } from './commandWatch.ts';
import { sweep } from './housekeeping.ts';
import { HOUR } from './limits.ts';
import { keepSave } from './saves.ts';

const day = 24 * HOUR;
const game = savedGame(0);
const trooper = (id: string, details: Partial<Sent> = {}) =>
  sent({ id, call: 'Private', name: 'Private Name' }, details);
const ours = trooper('local');
const mate = trooper('other-1');
const third = trooper('other-2');
type Tie = NonNullable<Parameters<typeof connection>[0]>;

function fleet() {
  const {
    named,
    ask,
    rows,
    deps: { database },
  } = accounts();
  async function player(alias: string) {
    const token = await named(alias);
    const { id } = (await ask('GET', '/v1/me', { token })).body['account'] as { id: string };
    const save = { alias, pledge: 'Jovian', intro: { seed: 42 } };
    assert.ok(await keepSave(database, id, game, JSON.stringify(save), now, true));
    const settle = (idOfRun: string, team: Sent[], changes: Partial<Sortie> = {}, options: object = {}) =>
      pay(
        database,
        id,
        game,
        JSON.stringify({
          alias,
          seed: 42,
          credits: 100,
          alloy: 0,
          shards: 0,
          relief: ['p7'],
          reliefPads: [1],
          sortie: sortie(idOfRun, team, changes),
          ...options,
        }),
      );
    const read = (pilot = 'p7') =>
      database.prepare('SELECT * FROM command_contacts WHERE account_id=?1 AND pilot=?2').bind(id, pilot).first<Tie>();
    return { id, read, settle };
  }
  return { player, rows, database };
}

test('a payment records only the right crew, including two pilots with the same displayed name', async () => {
  const { player, rows, database } = fleet();
  const ada = await player('Ada');
  const ben = await player('Ben');
  const team = [trooper('local', { rescued: ['other-2'] }), mate, third];
  const manifest = { relief: ['p499', 'p0'], reliefPads: [2, 1] };
  assert.equal(await ada.settle('once', team, {}, { ...manifest, seed: 43 }), false);
  assert.equal(await rows('command_contacts'), 0);
  const writes = await Promise.all([1, 2].map(() => ada.settle('once', team, { level: 4 }, manifest)));
  assert.ok(writes.every(Boolean));
  assert.equal(await rows('command_actions'), 2);
  const direct = (await ada.read('p499'))!;
  const witness = (await ada.read('p0'))!;
  assert.equal(direct.history, 1);
  assert.match(direct.memory, /my soldier/);
  assert.match(witness.memory, /back on their feet/);
  assert.ok(connection(direct, now)!.trust > connection(witness, now)!.trust);
  assert.doesNotMatch(JSON.stringify(connection(direct, now)), /Private|p499|other-2|once|local/);
  assert.equal(await ben.read('p499'), null);
  const level = await database.prepare("SELECT json_extract(episode,'$.level') AS level FROM command_actions").first();
  assert.deepEqual(level, { level: 4 });
  const outcome = await database
    .prepare("SELECT result FROM command_sorties WHERE pilot='p499'")
    .first<{ result: string }>();
  const expected = { level: 4, status: 'standing', aid: false, rescued: true, lastStand: false };
  assert.deepEqual(JSON.parse(outcome!.result), expected);
  assert.deepEqual(pilotResult(outcome!.result), expected);
  await database.prepare('DELETE FROM accounts WHERE id=?1').bind(ada.id).run();
  assert.equal(await rows('command_contacts'), 0);
  assert.equal(await rows('command_actions'), 0);
});

test('a missing, duplicate or local pad never attributes a specific rescue to an AI', async () => {
  const { player, database } = fleet();
  const { read, settle } = await player('Ada');
  const cases = [undefined, [1, 1], [0, 1], ['1', 2], [1], [1, 99]];
  for (const [index, pads] of cases.entries()) {
    assert.ok(
      await settle(
        'case' + index,
        [trooper('local', { rescued: ['other-1'] }), mate, third],
        { at: now + index },
        { relief: ['p7', 'p21'], reliefPads: pads },
      ),
    );
    for (const pilot of ['p7', 'p21']) {
      const row = (await read(pilot))!;
      assert.match(row.memory, /back on their feet/);
      assert.equal(row.history, index + 1);
      assert.equal(connection(row, now)!.episodes.length, 1);
    }
  }
  assert.equal(await database.prepare('SELECT 1 FROM command_sorties WHERE result IS NOT NULL').first(), null);
  for (const result of [null, 'plain text', 'null', '{}', '{"status":"left","aid":true}'])
    assert.equal(pilotResult(result), undefined);
});

test('the same mission can leave two commanders with different trust, and a rescue repairs a strained tie', async () => {
  const { player } = fleet();
  const { read, settle } = await player('Ada');
  const team = [ours, trooper('other-1', { status: 'left' }), third];
  for (let count = 0; count < 2; count++)
    assert.ok(await settle('costly' + count, team, { at: now + count }, { relief: ['p7', 'p8'], reliefPads: [1, 2] }));
  const failed = connection((await read())!, now + 1)!;
  const returned = connection((await read('p8'))!, now + 1)!;
  assert.ok(failed.trust < 40 && failed.resentment >= 30);
  assert.ok(returned.trust > failed.trust && returned.resentment === 0);
  assert.match(failed.episodes[0]!, /missed extraction/);
  assert.doesNotMatch(failed.episodes[0]!, /you|abandon|died/i);
  assert.ok(await settle('rescue', [trooper('local', { rescued: ['other-1'] }), mate], { at: now + day }));
  const healed = connection((await read())!, now + day)!;
  assert.ok(healed.trust > failed.trust && healed.resentment < failed.resentment);
  assert.ok(healed.respect > failed.respect);
  assert.match(healed.episodes[0]!, /helped my soldier/);
});

test('a late exceptional memory outranks repeat clean flights, outlives receipts, then fades', async () => {
  const { player, database, rows } = fleet();
  const { read, settle } = await player('Ada');
  for (let count = 1; count <= 18; count++)
    assert.ok(
      await settle('clean' + count, [ours, mate], {
        at: now + count * day,
        place: 'Site ' + count,
        objective: 'Operation',
      }),
    );
  const rescue = [trooper('local', { rescued: ['other-1'] }), trooper('other-1', { rescued: ['local'] })];
  assert.ok(await settle('earlier', rescue, { place: 'Raum' }));
  const latest = (await read())!;
  assert.equal(latest.history, 19);
  assert.equal(latest.seen, now + 18 * day);
  assert.match(latest.memory, /Site 18/);
  assert.equal((JSON.parse(latest.episodes!) as unknown[]).length, 8);
  const close = connection(latest, now + 18 * day)!;
  assert.equal(close.episodes.length, 8);
  assert.match(close.episodes[0]!, /saved each other at Raum/);
  assert.ok(close.episodes.some((line) => line.includes('Site 18')));
  assert.equal(close.trust, 100);
  assert.equal(close.respect, 100);
  await sweep(database, now + 190 * day);
  assert.equal(await rows('command_actions'), 0);
  assert.ok(await settle('earlier', rescue, { place: 'Raum' }));
  assert.deepEqual(await read(), latest);
  const distant = connection((await read())!, now + 190 * day)!;
  assert.ok(distant.trust > 50 && distant.trust < close.trust);
  assert.ok(distant.respect > distant.trust);
  assert.match(distant.episodes[0]!, /Raum/);
  assert.ok(distant.episodes.length < close.episodes.length);
  assert.equal(connection(latest, now + 760 * day)!.trust, 50);
  assert.equal(connection(latest, now + 760 * day)!.respect, 50);
});

test('resentment cannot revive after a long absence or a delayed receipt, and blocks stop recording', async () => {
  const { player, database } = fleet();
  const { id, read, settle } = await player('Ada');
  const split = [ours, trooper('other-1', { status: 'left' })];
  assert.ok(await settle('lost', split));
  const loss = (await read())!;
  assert.ok(connection(loss, now)!.resentment > 0);
  assert.equal(connection(loss, now + 45 * day)!.resentment, 0);
  assert.ok(await settle('later', [ours, mate], { at: now + 60 * day }));
  assert.ok(await settle('late', split, { at: now + day }));
  assert.equal(connection((await read())!, now + 60 * day)!.resentment, 0);
  await database.prepare("UPDATE command_contacts SET bond='blocked' WHERE account_id=?1").bind(id).run();
  const before = (await read())!;
  assert.equal(connection(before, now + 60 * day), undefined);
  assert.ok(await settle('blocked', split, { at: now + 61 * day }));
  assert.deepEqual(await read(), before);
});

test('every mission type distinguishes survival, injury, aid and Last Stand without replaying player text', () => {
  for (const objective of ['Operation', 'Defense', 'Expedition', 'Conquest']) {
    const first = (one: Sent, other: Sent, primary = true) =>
      impression(sortie('run', [one, other], { objective, primary }), other);
    const success = first(ours, mate);
    assert.match(success.text, new RegExp(objective, 'i'));
    assert.match(first(ours, mate, false).text, /unfinished/);
    assert.match(first(ours, trooper('other-1', { status: 'carried' })).text, /carried/);
    const stand = first(trooper('local', { lastStand: true }), mate);
    assert.match(stand.text, /Last Stand/);
    assert.ok(stand.respect > success.respect);
    const aid = first(ours, trooper('other-1', { rescued: ['local'] }));
    assert.match(aid.text, /helped yours/);
    const wipe = first(trooper('local', { status: 'left' }), trooper('other-1', { status: 'left' }));
    assert.match(wipe.text, /Nobody made it out/);
    assert.equal(wipe.resentment, 0);
    assert.match(first(trooper('local', { downs: 2 }), mate).text, /went down/);
  }
});

test('the R2 upgrade keeps prior memories and still accepts an old worker with a plain receipt', () => {
  const database = new DatabaseSync(':memory:');
  try {
    const folder = new URL('migrations/', import.meta.url);
    const apply = (name: string) => database.exec(readFileSync(new URL(name, folder), 'utf8'));
    for (const name of readdirSync(folder).sort())
      if (name.endsWith('.sql') && name <= '0023_commanders.sql') apply(name);
    database.exec(
      "INSERT INTO accounts(id,created_at) VALUES ('Ada',0); INSERT INTO command_contacts(account_id,pilot,history,memory,seen) VALUES('Ada','p7',1,'Relay.',2)",
    );
    apply('0024_command_memory.sql');
    database.exec(
      "INSERT INTO command_actions(account_id,game,receipt,pilot,at,won,memory) VALUES ('Ada','game','old','p7',3,1,'Home.')",
    );
    const row = database.prepare('SELECT * FROM command_contacts').get() as unknown as Tie;
    assert.equal(row.history, 2);
    assert.equal(row.memory, 'Home.');
    assert.deepEqual(connection(row, 3), { trust: 50, respect: 50, resentment: 0, episodes: ['Home.', 'Relay.'] });
    assert.deepEqual(connection({ history: 1, memory: 'Away.', seen: 1 }, 1)?.episodes, ['Away.']);
    assert.equal(connection(undefined, 3), undefined);
  } finally {
    database.close();
  }
});

test('all 500 commanders remember their own deployments across the account, without sharing them with another account', async () => {
  const {
    deps: { database },
    named,
    ask,
    rows,
    clock,
  } = accounts();
  clock.now = now;
  const token = await named('Ada');
  const visitor = await named('Ben');
  const { id } = (await ask('GET', '/v1/me', { token })).body['account'] as { id: string };
  // A saved crew can have 64 open debriefs. Keep each file under the limit without discarding any receipts.
  for (let first = 0; first < POPULATION; first += 3) {
    const file = savedGame(Math.floor(first / 180));
    if (first % 180 === 0)
      assert.ok(
        await keepSave(
          database,
          id,
          file,
          JSON.stringify({ alias: 'Ada', pledge: 'Jovian', intro: { seed: 42 } }),
          now,
          true,
        ),
      );
    const relief = Array.from({ length: Math.min(3, POPULATION - first) }, (_unused, index) => 'p' + (first + index));
    const reliefPads = relief.map((_unused, index) => index + 1);
    const team = [trooper('local', { rescued: ['other-1'] }), ...reliefPads.map((pad) => trooper('other-' + pad))];
    const paid = {
      alias: 'Ada',
      seed: 42,
      credits: 100,
      alloy: 0,
      shards: 0,
      relief,
      reliefPads,
      sortie: sortie('trip' + first, team, { place: 'Site ' + first, objective: 'Defense' }),
    };
    assert.ok(await pay(database, id, file, JSON.stringify(paid)));
  }
  for (const table of ['command_actions', 'command_sorties', 'command_contacts'])
    assert.equal(await rows(table), POPULATION);
  const mine = await watch(database, id, clock.now);
  const contacts = new Map(mine.contacts.map((pilot) => [pilot.id, pilot]));
  assert.equal(contacts.size, POPULATION);
  for (let index = 0; index < POPULATION; index++) {
    const card = contacts.get('p' + index)!;
    const first = index - (index % 3);
    assert.equal(card.shared, 1);
    assert.equal(card.connection?.trust, index === first ? 66 : 59);
    assert.equal(card.connection?.episodes.length, 1);
    assert.ok(card.connection.episodes[0]!.endsWith('Site ' + first + '.'));
  }
  const them = (await ask('GET', '/v1/me', { token: visitor })).body['account'] as { id: string };
  const other = await watch(database, them.id, clock.now);
  assert.ok(other.contacts.length > 0);
  assert.ok(other.contacts.every((pilot) => !pilot.connection && !pilot.shared));
});

test('only the winning settlement can append its roster even when concurrent debriefs have identical bodies', async () => {
  const { player, rows } = fleet();
  const ada = await player('Ada');
  const settled = await Promise.all(
    ['p7', 'p8'].map((pilot) => ada.settle('same', [ours, mate], {}, { relief: [pilot] })),
  );
  assert.deepEqual(settled, [true, true]);
  assert.equal(await rows('command_actions'), 1);
  assert.equal(await rows('command_contacts'), 1);
  assert.equal(await rows('command_sorties'), 1);
});

test('a guest with no local soldier or more pilots than foreign soldiers cannot earn private history', async () => {
  const { player, rows } = fleet();
  const ada = await player('Ada');
  assert.equal(await ada.settle('borrowed', [trooper('other-0'), mate]), false);
  assert.equal(await rows('earnings'), 0);
  await ada.settle('invented', [ours, mate], {}, { relief: ['p7', 'p8'], reliefPads: [1, 2] });
  await ada.settle('alone', [ours]);
  for (const table of ['command_actions', 'command_contacts', 'command_sorties']) assert.equal(await rows(table), 0);
});

test('a primary followed by a wipe pays the objective but is no victory in the pilot’s career', async () => {
  const { player, database } = fleet();
  const ada = await player('Ada');
  const lost = [trooper('local', { status: 'left' }), trooper('other-1', { status: 'left' })];
  assert.ok(await ada.settle('wipe', lost));
  assert.ok(await ada.settle('rescue', [ours, trooper('other-1', { status: 'carried' })]));
  assert.ok(await ada.settle('unfinished', [ours, mate], { primary: false }));
  for (const table of ['command_actions', 'command_sorties']) {
    const { results } = await database.prepare('SELECT receipt, won FROM ' + table + ' ORDER BY receipt').all();
    assert.deepEqual(results, [
      { receipt: 'rescue', won: 1 },
      { receipt: 'unfinished', won: 0 },
      { receipt: 'wipe', won: 0 },
    ]);
  }
});

test('a second human paid after public history was swept gets a memory without advancing the same pilot twice', async () => {
  const { player, database, rows } = fleet();
  const ada = await player('Ada');
  const ben = await player('Ben');
  const late = now + 10 * day;
  await database
    .prepare("INSERT INTO command_duty (pilot, owner, automatic, since, until) VALUES('p7', ?1, 0, ?2, ?3)")
    .bind(ada.id, now, late + day)
    .run();
  const before = (await population(database, now))[7]!.sorties;
  assert.ok(await ada.settle('shared', [ours, mate]));
  assert.equal((await population(database, late))[7]!.sorties, before + 1);
  await sweep(database, late);
  assert.equal(await rows('command_actions'), 0);
  assert.equal(await rows('command_sorties'), 0);
  assert.ok(await ben.settle('shared', [ours, mate]));
  assert.equal((await ben.read())?.history, 1);
  assert.equal(await rows('command_sorties'), 0);
  assert.equal((await population(database, late + HOUR))[7]!.sorties, before + 1);
});

test('an agreement during a mission applies to the next launch, even if that trip lands just after the deadline', async () => {
  const { player, database } = fleet();
  const ada = await player('Ada');
  const agreed = now + HOUR;
  const promise = JSON.stringify({ state: 'agreed', difficulty: 'Grim', condition: 'cover' });
  await database
    .prepare("INSERT INTO command_contacts(account_id,pilot,agreement,agreed_at) VALUES (?1,'p7',?2,?3)")
    .bind(ada.id, promise, agreed)
    .run();
  const outcome = () =>
    database
      .prepare("SELECT flown_at,flown_level FROM command_contacts WHERE account_id = ?1 AND pilot='p7'")
      .bind(ada.id)
      .first();
  assert.ok(
    await ada.settle('in-progress', [ours, mate], { at: agreed + 1, level: 2 }, { began: now, until: agreed + 1 }),
  );
  assert.deepEqual(await outcome(), { flown_at: null, flown_level: null });
  const deadline = agreed + 7 * day;
  assert.ok(
    await ada.settle(
      'next',
      [ours, mate],
      { at: deadline + 1, level: 4 },
      { began: deadline - 1, until: deadline + 1 },
    ),
  );
  assert.deepEqual(await outcome(), { flown_at: deadline + 1, flown_level: 4 });
  const row = await database
    .prepare("SELECT result FROM command_sorties WHERE receipt='next'")
    .first<{ result: string }>();
  assert.ok(!row!.result.includes('began'), 'a private agreement time never enters a public career');
});

test('a flight moves trust a quarter of the way to what the commander now expects of this player, and no further than eight', async () => {
  const { player, database } = fleet();
  const { id, read } = await player('Ada');
  const flown = (receipt: string, when: number, note: object) =>
    database
      .prepare(
        `INSERT INTO command_actions(account_id,game,receipt,pilot,at,won,memory,episode) VALUES (?1,?2,?3,'p7',?4,1,'Home.',?5)`,
      )
      .bind(id, game, receipt, when, JSON.stringify(note))
      .run();
  const trust = async () => Math.round((await read())!.trust! * 1000) / 1000;
  await flown('plain', now, { trust: 5 });
  assert.equal(await trust(), 55, 'an older report says nothing of it');
  await flown('more', now, { trust: 5, expects: 75 });
  assert.equal(await trust(), 65);
  await flown('most', now, { trust: 0, expects: 100 });
  assert.equal(await trust(), 73, 'by eight');
  await flown('least', now, { trust: 0, expects: 0 });
  assert.equal(await trust(), 65);
  await flown('late', now - day, { trust: 0, expects: 0 });
  assert.equal(await trust(), 65, 'an earlier flight knows less than they know by now');
  await flown('later', now + (365 / 5) * day, { trust: 0, expects: 50 });
  assert.equal(await trust(), 59, 'it goes by the trust that time has left: 62');
  assert.equal((await read())!.history, 6);
});
