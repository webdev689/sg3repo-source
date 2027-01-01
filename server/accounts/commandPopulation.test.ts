import { sweep } from './housekeeping.ts';
import assert from 'node:assert/strict';
import { test } from 'node:test';
import { onCourt } from '../../shared/commanders.ts';
import { sent, sortie, now } from '../../shared/crew/crewForTests.ts';
import { savedGame } from '../../shared/rooms/roomNames.ts';
import { PLANETS } from '../../shared/war/galaxy.ts';
import { begin } from '../../shared/war/war.ts';
import { muster, standDown } from './commandFlights.ts';
import { accounts } from './accountsForTests.ts';
import type { Db, Statement } from './database.ts';
import { POPULATION, advance, locations, pilot, population, startWatch } from './commandPopulation.ts';
import { HOUR } from './limits.ts';
import { keepSave } from './saves.ts';
import { pay } from './earnings.ts';
import { theWar } from './war.ts';
import { watch, watchAction } from './commandWatch.ts';

test('500 unique pilots rotate through a week of fronts and patrols without occupying two locations', () => {
  const first = startWatch();
  const other = startWatch();
  const { fronts } = begin(1);
  const leave = new Set(['p15']);
  const before = first[15]!.sorties;
  const totals = first.map((record) => record.sorties);
  for (let hour = 1; hour <= 168; hour++) {
    advance(first, hour, fronts, leave);
    advance(other, hour, fronts, leave);
    const time = hour * HOUR;
    const fleet = first.map((record, index) => pilot(index, record, time));
    assert.equal(new Set(fleet.map((row) => row.name)).size, POPULATION);
    assert.ok(fleet.every((row) => row.wins <= row.sorties && row.modules <= 63 && row.kit <= 4));
    assert.equal(first[15]!.sorties, before);
    const { court } = locations(fleet, 'Raum', time, 1, 0);
    assert.ok(court.length > 0 && court.length <= 14);
    const used = new Set(court.map((row) => row.id));
    for (const name of ['Raum', ...PLANETS.keys()]) {
      const { orbit } = locations(fleet, name, time, 1, 0);
      assert.ok(orbit.length >= 2 && orbit.length <= 36, name);
      for (const person of orbit) {
        assert.ok(!used.has(person.id));
        used.add(person.id);
      }
    }
  }
  assert.deepEqual(first, other);
  assert.ok(first.filter((row, index) => row.sorties > totals[index]!).length > 450);
  assert.ok(first.some((row) => row.crew.some(([due]) => due > 0)));
  assert.ok(first.some((row) => row.trust > 0));
});

test('a visitor to Sol Court goes back to their ship once, as the last thing they do there', () => {
  const fleet = startWatch().map((record, index) => pilot(index, record, now));
  const homeward = onCourt.at(-1);
  let before = new Map<string, string>();
  let went = 0;
  let stayed = 0;
  for (let time = now; time < now + 2 * HOUR; time += 117_000) {
    const { court } = locations(fleet, 'Raum', time, 1, 0);
    for (const { id, task } of court) {
      went += Number(task === homeward);
      stayed += Number(before.has(id) && before.get(id) !== homeward);
      if (before.get(id) === homeward) assert.notEqual(task, homeward);
    }
    before = new Map(court.map((each) => [each.id, each.task]));
  }
  assert.ok(went > 20 && stayed > went * 3);
});

test('competing hourly workers advance once and leave faction tallies, ballots and player earnings alone', async () => {
  const {
    deps: { database },
    rows,
  } = accounts();
  const map = await theWar(database, now);
  const [one, two] = await Promise.all([population(database, now), population(database, now)]);
  assert.deepEqual(one, two);
  const [later, same] = await Promise.all([population(database, now + HOUR), population(database, now + HOUR)]);
  assert.deepEqual(later, same);
  assert.notDeepEqual(one, later);
  assert.equal(await rows('command_population'), 1);
  assert.equal(await rows('earnings'), 0);
  assert.equal(await rows('accounts'), 0);
  assert.deepEqual(await theWar(database, now), map);
});

test('adjacent cold watches cannot overwrite the first archive with a fresh population', async () => {
  const sequential = accounts().deps.database;
  await population(sequential, now);
  const expected = await population(sequential, now + HOUR);
  const concurrent = accounts().deps.database;
  const [, latest] = await Promise.all([population(concurrent, now), population(concurrent, now + HOUR)]);
  assert.ok(JSON.stringify(latest) === JSON.stringify(expected));
  assert.equal(await population(concurrent, now), latest);
});

test('another worker completes an interrupted first watch before serving the next hour', async () => {
  const reference = accounts().deps.database;
  await population(reference, now);
  const expected = await population(reference, now + HOUR);
  const { database } = accounts().deps;
  const interrupted: Db = {
    prepare: (sql) => database.prepare(sql),
    batch: () => Promise.reject(Error('worker stopped')),
  };
  await assert.rejects(population(interrupted, now), /worker stopped/);
  const clock = () => database.prepare('SELECT first_watch,revision FROM union_clock').first();
  assert.deepEqual(await clock(), { first_watch: now, revision: 0 });
  const recovered = await population(database, now + HOUR);
  assert.ok(JSON.stringify(recovered) === JSON.stringify(expected));
  assert.deepEqual(await clock(), { first_watch: null, revision: 2 });
});

test('verified challenges grant the same progression as autonomous flights, including Easy and legacy reports', async () => {
  const { database } = accounts().deps;
  await database
    .prepare(`INSERT INTO command_flights(receipt,owner,pilots,until) VALUES('private','guest','["p0","p1","p2"]',?1)`)
    .bind(now + 4 * HOUR)
    .run();
  const before = await population(database, now);
  for (const [index, level] of [0, 4, null].entries()) {
    const result =
      level === null
        ? null
        : JSON.stringify({ status: 'standing', aid: false, rescued: false, lastStand: false, level });
    await database
      .prepare("INSERT INTO command_sorties(receipt,pilot,at,won,result) VALUES('real',?1,?2,1,?3)")
      .bind('p' + index, now, result)
      .run();
  }
  const after = await population(database, now + HOUR);
  assert.deepEqual(
    after.slice(0, 3).map((record, index) => record.xp - before[index]!.xp),
    [145, 393, 207],
  );
});

test('long queues are processed through a fixed cut and mid-watch arrivals wait for the next checkpoint', async () => {
  const { database } = accounts().deps;
  await database
    .prepare(`INSERT INTO command_flights(receipt,owner,pilots,until) VALUES('private','guest','["p0","p1"]',?1)`)
    .bind(now + 4 * HOUR)
    .run();
  const before = await population(database, now);
  const steps = 'WITH RECURSIVE steps(n) AS (SELECT 1 UNION ALL SELECT n+1 FROM steps WHERE n < 520)';
  await database
    .prepare(steps + " INSERT INTO command_sorties(receipt,pilot,at,won) SELECT 'run-' || n,'p0',?1,1 FROM steps")
    .bind(now)
    .run();
  await database
    .prepare(steps + " INSERT INTO command_conversations(pilot,peer,topic,at) SELECT 'p0','p1','trust',?1 FROM steps")
    .bind(now)
    .run();
  let injected = false;
  const worker: Db = {
    prepare: (sql) => database.prepare(sql),
    async batch<Row>(statements: Statement[]) {
      const batch = await database.batch<Row>(statements);
      if (injected) return batch;
      injected = true;
      await database
        .prepare("INSERT INTO command_sorties(receipt,pilot,at,won) VALUES('late','p0',?1,1)")
        .bind(now)
        .run();
      await database
        .prepare("INSERT INTO command_conversations(pilot,peer,topic,at) VALUES('p0','p1','truce',?1)")
        .bind(now)
        .run();
      return batch;
    },
  };
  const cursor = () =>
    database
      .prepare('SELECT last_seq,last_talk FROM command_population')
      .first<{ last_seq: number; last_talk: number }>();
  const first = await population(worker, now + HOUR);
  assert.equal(first[0]!.sorties, before[0]!.sorties + 520);
  assert.equal((await cursor())!.last_talk, 520);
  const next = await population(database, now + 2 * HOUR);
  assert.equal(next[0]!.sorties, before[0]!.sorties + 521);
  assert.equal((await cursor())!.last_talk, 521);
  assert.match(pilot(0, next[0]!, now + 2 * HOUR).mind!.memory!, /differences/);
});

test('receipt replay and a rejected pay cannot mint memories, a real rescue survives a new watch', async () => {
  const {
    named,
    ask,
    rows,
    deps: { database },
  } = accounts();
  const token = await named('Ada');
  const { id } = (await ask('GET', '/v1/me', { token })).body['account'] as { id: string };
  const game = savedGame(0);
  const file = { alias: 'Ada', pledge: 'Jovian', intro: { seed: 91 } };
  assert.ok(await keepSave(database, id, game, JSON.stringify(file), now, true));
  const crew = [
    sent({ id: 'ada', name: 'Ada North', call: 'Ada' }, { rescued: ['other-1'] }),
    sent({ id: 'other-1', name: 'Bale', call: 'Bale' }),
  ];
  const record = {
    alias: 'Ada',
    credits: 100,
    alloy: 0,
    shards: 0,
    sortie: sortie('duty1', crew),
    relief: ['p7', 'p7'],
  };
  const settle = (seed: number) => pay(database, id, game, JSON.stringify({ ...record, seed }));
  assert.equal(await settle(3), false);
  assert.equal(await rows('command_actions'), 0);
  assert.ok(await settle(91));
  assert.ok(await settle(91));
  assert.equal(await rows('command_actions'), 1);
  const roster = await watch(database, id, now + HOUR);
  const pilot = roster.contacts.find((person) => person.id === 'p7')!;
  assert.equal(pilot.shared, 1);
  assert.match(pilot.connection!.episodes[0]!, /back on their feet/);
});

test('flight ownership survives a change of duty and locks the complete set of pilots or none', async () => {
  const {
    named,
    ask,
    rows,
    deps: { database },
  } = accounts();
  const token = await named('Ace');
  const { id } = (await ask('GET', '/v1/me', { token })).body['account'] as { id: string };
  const file = { alias: 'Ace', pledge: 'Jovian', intro: { seed: 72 } };
  assert.ok(await keepSave(database, id, savedGame(0), JSON.stringify(file), now, true));
  await watchAction(database, id, 'fill:', now);
  const group = (await watch(database, id, now)).party.map((row) => row.id);
  assert.equal(group.length, 3);
  const reserve = (flight: string, pilots = group) => muster(database, flight, id, 0, pilots, now);
  assert.equal(await reserve('invalid', ['p700']), false);
  assert.equal(await reserve('duplicate', [group[0]!, group[0]!]), false);
  assert.equal(await reserve('first'), true);
  assert.equal(await reserve('first', group.slice().reverse()), true);
  assert.equal(await reserve('second', [group[0]!]), false);
  assert.equal(await rows('command_flights'), 1);
  await watchAction(database, id, 'fill:', now);
  assert.equal(await rows('command_duty'), 0);
  assert.ok(await watchAction(database, id, 'invite:' + group[0]!, now));
  await standDown(database, 'first');
  assert.equal(await rows('command_flights'), 0);
  assert.equal(await watchAction(database, id, 'invite:' + group[0]!, now), null);
});

test('the first watch has departures before anyone requests the campaign map', async () => {
  const {
    deps: { database },
    rows,
  } = accounts();
  const records = await population(database, now);
  assert.ok(records.some((record, index) => pilot(index, record, now).listing));
  assert.equal(await rows('war'), 0);
});

test('a late payment and two human witnesses advance one pilot once, including across a sweep', async () => {
  const {
    named,
    ask,
    rows,
    deps: { database },
  } = accounts();
  const account = async (name: string) =>
    ((await ask('GET', '/v1/me', { token: await named(name) })).body['account'] as { id: string }).id;
  const ada = await account('Ada');
  const ben = await account('Ben');
  const age = now + 10 * 24 * HOUR;
  await database
    .prepare("INSERT INTO command_duty (pilot, owner, automatic, since, until) VALUES('p7', ?1, 0, ?2, ?3)")
    .bind(ada, now, age + 4 * HOUR)
    .run();
  const before = (await population(database, age))[7]!;
  const record = (user: string) =>
    database
      .prepare(
        "INSERT INTO command_actions (account_id, game, receipt, pilot, at, won, memory) VALUES (?1, 'game', 'rescue', 'p7', ?2, 1, 'Home.')",
      )
      .bind(user, now)
      .run();
  await Promise.all([record(ada), record(ben)]);
  assert.equal(await rows('command_contacts'), 2);
  assert.equal(await rows('command_sorties'), 1);
  await sweep(database, age);
  assert.equal(await rows('command_sorties'), 1);
  const [first, second] = await Promise.all([population(database, age + HOUR), population(database, age + HOUR)]);
  assert.equal(first[7]!.sorties, before.sorties + 1);
  assert.equal(second[7]!.wins, before.wins + 1);
  await sweep(database, age + HOUR);
  assert.equal(await rows('command_sorties'), 0);
  assert.equal((await population(database, age + 2 * HOUR))[7]!.sorties, before.sorties + 1);
});
