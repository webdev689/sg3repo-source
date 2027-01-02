import { sweep } from './housekeeping.ts';
import assert from 'node:assert/strict';
import { test } from 'node:test';
import { onCourt } from '../../shared/commanders.ts';
import { sent, sortie, now } from '../../shared/crew/crewForTests.ts';
import { savedGame } from '../../shared/rooms/roomNames.ts';
import { PLANETS } from '../../shared/war/galaxy.ts';
import { begin, step, type Result, type War } from '../../shared/war/war.ts';
import { muster, standDown } from './commandFlights.ts';
import { accounts } from './accountsForTests.ts';
import type { Db, Statement } from './database.ts';
import { POPULATION, advance, locations, pilot, population, startWatch } from './commandPopulation.ts';
import { HOUR } from './limits.ts';
import { keepSave } from './saves.ts';
import { pay } from './earnings.ts';
import { sqliteForTests } from './sqliteForTests.ts';
import { count, roomWar, theWar } from './war.ts';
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

// These opening watches have no settlements. Only the bar and independent
// support should change, including when there are real deliveries on a front.
function checkPressure(before: War, after: War) {
  assert.deepEqual(after.counted, before.counted);
  assert.deepEqual(after.recent, before.recent);
  assert.deepEqual(after.councils, before.councils);
  assert.equal(after.fronts.length, before.fronts.length);
  assert.ok(after.fronts.some((front, index) => front.support && front.bar !== before.fronts[index]!.bar));
  for (const [index, front] of after.fronts.entries()) {
    const prior = before.fronts[index]!;
    assert.deepEqual(front.pushed, prior.pushed);
    assert.deepEqual(front.freight, prior.freight);
    assert.equal(front.steady, prior.steady);
  }
}

test('competing hourly workers apply pressure once and leave faction tallies, ballots and player earnings alone', async () => {
  const {
    deps: { database },
    rows,
  } = accounts();
  const map = await roomWar(database, now);
  const [one, two] = await Promise.all([population(database, now), population(database, now)]);
  assert.deepEqual(one, two);
  const first = await roomWar(database, now);
  checkPressure(map, first);
  assert.equal(first.version, map.version + 1);
  const [later, same] = await Promise.all([population(database, now + HOUR), population(database, now + HOUR)]);
  assert.deepEqual(later, same);
  assert.notDeepEqual(one, later);
  const second = await roomWar(database, now + HOUR);
  checkPressure(step(first, first.hour + 1), second);
  assert.equal(second.version, first.version + 1);
  // Compare both complete maps with a single worker’s results.
  const sequential = sqliteForTests();
  await theWar(sequential, now);
  await population(sequential, now);
  assert.deepEqual(first, await roomWar(sequential, now));
  await population(sequential, now + HOUR);
  assert.deepEqual(second, await roomWar(sequential, now + HOUR));
  assert.equal(await rows('command_population'), 1);
  for (const table of ['earnings', 'accounts', 'war_receipts', 'council_ballots', 'command_sorties'])
    assert.equal(await rows(table), 0, table);
});

test('an intervening room result rejects the entire stale watch and the retry pays each flight once', async () => {
  const database = sqliteForTests();
  const sequential = sqliteForTests();
  const next = now + HOUR;
  const prepare = async (store: Db) => {
    const before = await population(store, now);
    await store
      .prepare(`INSERT INTO command_flights(receipt,owner,pilots,until) VALUES('attached','guest','["p0"]',?1)`)
      .bind(next + HOUR)
      .run();
    await store
      .prepare("INSERT INTO command_sorties(receipt,pilot,at,won) VALUES('attached','p0',?1,1)")
      .bind(now)
      .run();
    return before[0]!;
  };
  const prior = await prepare(database);
  await prepare(sequential);
  const { region, opened } = (await theWar(database, now)).fronts.find((front) => front.attacker === 'Lattice')!;
  const live: Result = { id: 'live-mission', region, opened, level: 2, out: true, pledges: ['Dorset'] };
  const debrief = await count(sequential, live, next);
  assert.ok(debrief.moved < 0 && debrief.delivery);
  const settled = await roomWar(sequential, next);
  const expected = await population(sequential, next);
  const expectedMap = await roomWar(sequential, next);
  checkPressure(settled, expectedMap);
  let attempts = 0;
  const worker: Db = {
    prepare: (sql) => database.prepare(sql),
    async batch<Row>(statements: Statement[]) {
      const writing = statements.some(
        (item) => 'sql' in item && String(item.sql).includes('INSERT INTO command_population'),
      );
      if (!writing) return database.batch<Row>(statements);
      // The simulation already read its front snapshot. A real mission lands
      // before that worker can publish its checkpoint and private vessels.
      if (++attempts === 1) assert.deepEqual(await count(database, live, next), debrief);
      const saved = await database.batch<Row>(statements);
      if (attempts === 1) {
        assert.ok(saved.every((write) => write.meta.changes === 0));
        assert.deepEqual(await roomWar(database, next), settled);
      }
      return saved;
    },
  };
  const actual = await population(worker, next);
  assert.equal(attempts, 2);
  assert.equal(actual[0]!.sorties, prior.sorties + 1);
  assert.equal(actual[0]!.xp, prior.xp + 207);
  assert.deepEqual(actual, expected);
  assert.deepEqual(await roomWar(database, next), expectedMap);
  assert.deepEqual(await count(database, live, next), debrief);
  assert.deepEqual(await roomWar(database, next), expectedMap);
  assert.deepEqual(await database.prepare('SELECT id FROM war_receipts').all(), { results: [{ id: live.id }] });
});

test('missions that keep coming home cannot stop the hour for the commanders', async () => {
  const database = sqliteForTests();
  const next = now + HOUR;
  const before = await population(database, now);
  const { region, opened } = (await theWar(database, now)).fronts.find((front) => front.attacker === 'Lattice')!;
  let landed = 0;
  const busy: Db = {
    prepare: (sql) => database.prepare(sql),
    async batch<Row>(statements: Statement[]) {
      if (statements.some((item) => 'sql' in item && String(item.sql).includes('INSERT INTO command_population')))
        await count(database, { id: 'home-' + landed++, region, opened, level: 0, out: true, pledges: [] }, next);
      return database.batch<Row>(statements);
    },
  };
  const after = await population(busy, next);
  assert.notDeepEqual(after, before);
  const saved = await database.prepare('SELECT hour FROM command_population').first<{ hour: number }>();
  assert.equal(saved?.hour, next / HOUR);
  // What the players did stands, and the hour's own flights are left out of a map they never saw.
  const war = await theWar(database, next);
  assert.equal(war.counted.length, landed);
});

test('a war result and a Union order each refuse a stale hour alone, and only the war gives way in the end', async () => {
  const database = sqliteForTests();
  await population(database, now);
  const race = async (change: string, next: number, every = false) => {
    const saved: number[] = [];
    const raced: Db = {
      prepare: (sql) => database.prepare(sql),
      async batch<Row>(statements: Statement[]) {
        const saving = statements.some(
          (one) => 'sql' in one && String(one.sql).includes('INSERT INTO command_population'),
        );
        if (saving && (every || !saved.length)) await database.prepare(change).run();
        const done = await database.batch<Row>(statements);
        if (saving) saved.push(done[0]!.meta.changes);
        return done;
      },
    };
    await population(raced, next).catch((error: Error) => assert.match(error.message, /Population changed/));
    return saved;
  };
  const war = 'UPDATE war SET version=version+1';
  const register = 'UPDATE union_clock SET revision=revision+1';
  const mission = `INSERT INTO union_events(body) VALUES('{"retired":"nobody"}')`;
  for (const [index, change] of [war, register, mission].entries())
    assert.deepEqual(await race(change, now + (index + 1) * HOUR), [0, 1], change);
  assert.deepEqual(await race(war, now + 4 * HOUR, true), [0, 0, 0, 1]);
  assert.deepEqual(await race(register, now + 5 * HOUR, true), [0, 0, 0, 0]);
  const last = await database.prepare('SELECT hour FROM command_population').first<{ hour: number }>();
  assert.equal(last?.hour, now / HOUR + 4);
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
  assert.equal(await rows('war'), 1);
  const map = await roomWar(database, now);
  assert.equal(map.version, 1);
  checkPressure(begin(map.hour), map);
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
