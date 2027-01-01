import assert from 'node:assert/strict';
import { test } from 'node:test';
import { now } from '../../shared/crew/crewForTests.ts';
import { REPORTS_MOST } from '../../shared/crew/debrief.ts';
import { pilotPayment, type PilotPad } from '../../shared/crew/commandPayment.ts';
import { savedGame } from '../../shared/rooms/roomNames.ts';
import { accounts } from './accountsForTests.ts';
import { keepSave } from './saves.ts';
import { sweep } from './housekeeping.ts';
import { HOUR } from './limits.ts';
import { pay } from './earnings.ts';
import { identity, population, startWatch, nameOf } from './commandPopulation.ts';
import { decide, teach } from './commandLearning.ts';
import { issue } from './commandLaunch.ts';
import { returnedPay } from './commandReturns.ts';
import { comradeReport } from './commandRecords.ts';
import type { Db } from './database.ts';
import { relief } from './commandWatch.ts';
import { reportedRoster } from '../../shared/crew/recruitSave.ts';
import { embark, unload } from './commandStores.ts';
import { pilotSpoils } from './commandSpoils.ts';
import { prepare, settle, type Vessel } from './commandVessel.ts';

test('Voss brings the same soldier and kit through a contested issue, room pay, relaunch and worker restart', async () => {
  const {
    named,
    ask,
    rows,
    clock,
    deps: { database },
  } = accounts();
  clock.now = now;
  const token = await named('Ada');
  const { id } = (await ask('GET', '/v1/me', { token })).body['account'] as { id: string };
  const game = savedGame(0);
  assert.ok(
    await keepSave(
      database,
      id,
      game,
      JSON.stringify({ alias: 'Ada', pledge: 'Jovian', intro: { seed: 91 } }),
      now,
      true,
    ),
  );
  const fleet = startWatch();
  const index = fleet.findIndex((_unused, id) => nameOf(id) === 'Voss');
  const pilot = 'p' + index;
  const hour = Math.floor(now / HOUR);
  const drill = { when: 'pinned', act: 'flank', by: 'any', then: 'none' } as const;
  teach(index, fleet[index]!, drill, hour);
  await database
    .prepare('INSERT INTO command_population(id,hour,body) VALUES (1,?1,?2)')
    .bind(hour, JSON.stringify(fleet))
    .run();
  await database
    .prepare('INSERT INTO command_duty (pilot, owner, automatic, since, until) VALUES(?1,?2,0,?3,?4)')
    .bind(pilot, id, now, now + 2 * HOUR)
    .run();
  const read = async () => {
    const raw = await database
      .prepare('SELECT body FROM command_vessels WHERE pilot=?1')
      .bind(pilot)
      .first<{ body: string }>();
    return JSON.parse(raw!.body) as Vessel;
  };
  const [first, second] = await Promise.all([relief(database, id, now), relief(database, id, now)]);
  assert.equal(first.length, 1);
  assert.deepEqual(first[0]!.tactics?.drill, drill);
  assert.deepEqual(first[0]!.issued, second[0]!.issued);
  assert.equal(await rows('command_vessels'), 1);
  const before = await read();
  const { person, held, secondaryHeld, down, pack } = first[0]!.issued;
  const team: PilotPad[] = [
    { seat: 0, id: 'ada', held: null, name: 'Private Citizen', call: 'Shale' },
    {
      seat: 1,
      id: person.id,
      name: person.name,
      call: person.call,
      held,
      ...(secondaryHeld && { secondaryHeld }),
      ...(down && { down }),
    },
  ];
  const fate = {
    status: 'standing',
    maxHp: 100,
    damage: 0,
    downs: 0,
    kills: 1,
    lastStand: false,
    cause: '',
    rescued: [],
    shots: 23,
  } as const;
  const flight = {
    planned: { at: 'tern/cold-harbor', kind: 'hold', level: 1 } as const,
    team,
    ended: true,
    result: {
      primary: true,
      won: true,
      alloy: 2,
      shards: 1,
      team: [fate, fate],
      cargo: [
        { items: [], deployed: [] },
        { items: pack!.items, deployed: pack!.items.map((item) => item.id) },
      ],
    },
  };
  const receipt = { id: 'shared-mission', at: now + 5000 };
  const human = pilotPayment(flight, { seat: 0, there: true }, receipt);
  const own = pilotPayment(flight, { seat: 1, there: true }, receipt);
  const visitor = {
    ...own,
    pilot,
    drill,
    pad: 1,
    sortie: {
      ...own.sortie,
      team: own.sortie.team.map((one, pad) => (pad ? one : { ...one, name: 'Squadmate 1', call: 'Squadmate 1' })),
    },
  };
  assert.equal(returnedPay(pilot, 1, human.sortie, [{ ...visitor, pad: 0 }]), null);
  assert.equal(returnedPay(pilot, 1, human.sortie, [{ ...visitor, sortie: own.sortie }]), null);
  assert.equal(returnedPay(pilot, 1, human.sortie, [visitor, visitor]), null);
  assert.equal(returnedPay(pilot, 1, human.sortie, [visitor, { ...visitor, pad: 0 }]), null);
  assert.equal(returnedPay(pilot, 1, human.sortie, [visitor, { ...visitor, pilot: 'p7' }]), null);
  for (const change of [{ name: 'Impostor' }, { call: 'Wrong' }, { downs: 2 }, { rescued: ['other-0'] }]) {
    const team = visitor.sortie.team.map((member, pad) => (pad ? { ...member, ...change } : member));
    assert.equal(returnedPay(pilot, 1, human.sortie, [{ ...visitor, sortie: { ...visitor.sortie, team } }]), null);
  }
  assert.ok(returnedPay(pilot, 1, human.sortie, [visitor]));
  for (const pads of [undefined, [0], [1, 1]])
    assert.equal(comradeReport(database, id, game, human.sortie, [pilot], '', pads, now, [visitor], human), undefined);
  assert.equal(
    comradeReport(
      database,
      id,
      game,
      human.sortie,
      [pilot],
      '',
      [1],
      now,
      [{ ...visitor, shards: visitor.shards + 1 }],
      human,
    ),
    undefined,
  );
  const paid = JSON.stringify({
    ...human,
    alias: 'Ada',
    seed: 91,
    credits: human.sortie.credits,
    began: now,
    until: receipt.at,
    relief: [pilot],
    reliefPads: [1],
    reliefPay: [visitor],
  });
  // This launch has no pending receipts and needs no refit. The room pays
  // between the load and the final read, so the old kit must be discarded.
  let injected = false;
  const worker: Db = {
    batch: database.batch.bind(database),
    prepare(sql) {
      const query = database.prepare(sql);
      if (injected || !sql.startsWith('SELECT 1 FROM command_population')) return query;
      injected = true;
      return {
        ...query,
        bind(...args) {
          const bound = query.bind(...args);
          return {
            ...bound,
            async first<Row>() {
              assert.ok(await pay(database, id, game, paid));
              return bound.first<Row>();
            },
          };
        },
      };
    },
  };
  const [ready] = await issue(worker, [pilot], now + 6000);
  assert.ok(injected);
  assert.ok(await pay(database, id, game, paid));
  assert.equal(await rows('command_sorties'), 1);
  const stored = await database.prepare('SELECT result FROM command_sorties').first<{ result: string }>();
  assert.doesNotMatch(stored!.result, /Private Citizen|Shale/);
  const landed = await read();
  assert.equal(ready!.record.bank, landed.crew.credits);
  assert.equal(landed.crew.credits, before.crew.credits + own.sortie.credits);
  assert.equal(landed.crew.shards, (before.crew.shards ?? 0) + 1);
  assert.equal(landed.alloy, 2);
  assert.equal(landed.crew.reports[0]!.results[0]!.id, person.id);
  assert.equal(landed.crew.reports.length, 1);
  await issue(database, [pilot], now + 7000);
  assert.deepEqual(await read(), landed);
  const restart = { prepare: database.prepare.bind(database), batch: database.batch.bind(database) };
  const next = await population(restart, now + HOUR);
  delete landed.intake;
  assert.deepEqual(await read(), landed);
  assert.equal(next[index]!.bank, landed.crew.credits);
  assert.equal(decide(index, next[index]!, hour + 1)?.wins, 1);
  assert.equal(next[index]!.xp, fleet[index]!.xp + own.sortie.credits);
  assert.equal(next[index]!.sorties, fleet[index]!.sorties + 1);
  assert.equal(next[index]!.hold, undefined);
  assert.equal(next[index]!.temper!.field!.past[0]![6], person.call);
  assert.doesNotMatch(JSON.stringify(next), /Private Citizen|itemSerial|gunSerial|settledFlight/);
});

test('all 500 ships can buy, launch, recover and load through the player roster reader after a database restart', async () => {
  const {
    deps: { database },
  } = accounts();
  const fleet = startWatch();
  const stamp = 'convoy';
  const manifest: string[] = [];
  const owners = new Set<string>();
  const stock = new Set<string>();
  let recovered = 0;
  for (const [id, row] of fleet.entries()) {
    const person = identity(id);
    const hour = Math.floor(now / HOUR);
    const fit = prepare(row, person, now, 1);
    assert.ok(fit, person.name);
    const { crew } = row.hold!;
    const wallet = crew.credits;
    assert.equal(crew.soldiers.length, 4);
    assert.equal(fit.issued.person.id, fit.member.id);
    assert.equal(fit.issued.held, fit.member.weapon);
    assert.equal(crew.commander, person.name);
    assert.equal(crew.faction, person.pledge);
    owners.add(crew.commander);
    if (crew.market) stock.add(person.pledge);
    const [receipt] = pilotSpoils([fit.issued], {
      hour,
      region: 'tern/cold-harbor',
      order: 'Defense',
      level: 1,
      won: true,
    });
    const result = settle(row, receipt!);
    assert.ok(result, person.name);
    assert.equal(crew.credits, wallet + receipt!.sortie.credits);
    assert.equal(row.bank, crew.credits);
    if (crew.reports[0]?.recovered?.length) recovered++;
    manifest.push(JSON.stringify(row.hold));
  }
  assert.equal(owners.size, 500);
  assert.equal(stock.size, 4);
  assert.ok(recovered > 0);
  const saves = unload(database, fleet, stamp);
  await database.batch([
    database
      .prepare('INSERT INTO command_population(id,hour,body,stamp) VALUES (1,0,?1,?2)')
      .bind(JSON.stringify(fleet), stamp),
    ...saves,
  ]);
  assert.ok(fleet.every((row) => !row.hold));
  // Replaying the same writes under a losing checkpoint cannot replace a single ship.
  const intruder = startWatch();
  prepare(intruder[0]!, identity(0), now, 1);
  intruder[0]!.hold!.crew.credits = 0;
  await database.batch(unload(database, intruder, 'not-the-winning-checkpoint'));
  await embark(database, fleet, [...fleet.keys()]);
  for (const [id, row] of fleet.entries()) {
    assert.ok(row.hold);
    assert.ok(JSON.stringify(row.hold) === manifest[id], nameOf(id));
    assert.ok(reportedRoster(JSON.stringify(row.hold.crew)), nameOf(id));
  }
});

test('a corrupt hold or report cannot mint a new loadout, pay legacy credit or stop a healthy pilot', async () => {
  const {
    deps: { database },
  } = accounts();
  const fleet = startWatch();
  await database
    .prepare('INSERT INTO command_population(id,hour,body) VALUES(1,?1,?2)')
    .bind(Math.floor(now / HOUR), JSON.stringify(fleet))
    .run();
  await database.prepare("INSERT INTO command_vessels(pilot,body) VALUES('p0','{')").run();
  const body = async () =>
    (await database.prepare("SELECT body FROM command_vessels WHERE pilot='p0'").first<{ body: string }>())!.body;
  assert.deepEqual(await issue(database, ['p1', 'p1'], now), []);
  assert.deepEqual(await issue(database, ['p500'], now), []);
  const [ready] = await issue(database, ['p0', 'p1'], now);
  assert.equal(ready!.index, 1);
  assert.equal((await issue(database, ['p0'], now)).length, 0);
  assert.equal(await body(), '{');
  const reports = ['{', '{}', '{"payment":{}}', '{"payment":null}'];
  for (const [id, raw] of reports.entries())
    await database
      .prepare("INSERT INTO command_sorties(receipt,pilot,at,won,result) VALUES(?1,'p1',?2,1,?3)")
      .bind('bad-' + id, now, raw)
      .run();
  await database
    .prepare("INSERT INTO command_sorties(receipt,pilot,at,won) VALUES('legacy','p2',?1,1)")
    .bind(now)
    .run();
  const [again] = await issue(database, ['p1'], now);
  assert.deepEqual(again!.issued, ready!.issued);
  await database
    .prepare(
      `INSERT INTO command_flights(receipt,owner,pilots,until)
    VALUES ('reserved','guest','["p0","p1","p2"]',?1)`,
    )
    .bind(now + 3 * HOUR)
    .run();
  const next = await population(database, now + HOUR);
  assert.equal(next[1]!.xp, fleet[1]!.xp);
  assert.equal(next[1]!.sorties, fleet[1]!.sorties);
  assert.equal(next[2]!.xp, fleet[2]!.xp + 207);
  assert.equal(await body(), '{');
});

test('recovering a missing checkpoint does not roll new inventories or duplicate this hour’s sorties', async () => {
  const {
    deps: { database },
  } = accounts();
  await population(database, now);
  const ships = async () =>
    (
      await database
        .prepare('SELECT pilot,body FROM command_vessels ORDER BY pilot')
        .all<{ pilot: string; body: string }>()
    ).results;
  const before = await ships();
  assert.ok(before.length > 1);
  await database.prepare('DELETE FROM command_population').run();
  const restart = { prepare: database.prepare.bind(database), batch: database.batch.bind(database) };
  await population(restart, now);
  const after = await ships();
  assert.equal(after.length, before.length);
  for (const [index, row] of before.entries()) {
    assert.equal(after[index]!.pilot, row.pilot);
    assert.deepEqual(JSON.parse(after[index]!.body), JSON.parse(row.body), row.pilot);
  }
});

test('a damaged ship keeps its payment through a sweep, repairs and relaunches once without stalling the fleet', async () => {
  const {
    deps: { database },
    named,
    ask,
    rows,
  } = accounts();
  const token = await named('Ada');
  const { id } = (await ask('GET', '/v1/me', { token })).body['account'] as { id: string };
  const fleet = startWatch();
  const hour = Math.floor(now / HOUR);
  await database
    .prepare('INSERT INTO command_population(id,hour,body) VALUES(1,?1,?2)')
    .bind(hour, JSON.stringify(fleet))
    .run();
  for (const pilot of ['p0', 'p1']) {
    await database
      .prepare('INSERT INTO command_duty (pilot, owner, automatic, since, until) VALUES(?1,?2,0,?3,?4)')
      .bind(pilot, id, now, now + 5 * HOUR)
      .run();
  }
  const [first] = await issue(database, ['p0'], now);
  const raw = async () =>
    (await database.prepare("SELECT body FROM command_vessels WHERE pilot='p0'").first<{ body: string }>())!.body;
  const original = await raw();
  const [payment] = pilotSpoils([first!.issued], {
    hour,
    region: 'tern/cold-harbor',
    order: 'Defense',
    level: 1,
    won: true,
  });
  const sortie = { ...payment!.sortie, at: now - 8 * 24 * HOUR };
  const result = {
    status: 'standing',
    aid: false,
    rescued: false,
    lastStand: false,
    level: 1,
    payment: { ...payment, sortie },
  };
  const write = database.prepare('INSERT INTO command_sorties(receipt,pilot,at,won,result) VALUES(?1,?2,?3,1,?4)');
  await write.bind(sortie.id, 'p0', sortie.at, JSON.stringify(result)).run();
  await write.bind('bad', 'p0', sortie.at, '{"payment":{}}').run();
  await write.bind('other', 'p1', sortie.at, null).run();
  await database.prepare("UPDATE command_vessels SET body='{' WHERE pilot='p0'").run();
  const next = await population(database, now + HOUR);
  assert.equal(next[0]!.xp, fleet[0]!.xp);
  assert.equal(next[1]!.xp, fleet[1]!.xp + 207);
  assert.equal(await raw(), '{');
  await sweep(database, now + HOUR);
  assert.equal(await rows('command_sorties'), 2);
  await database.prepare("UPDATE command_vessels SET body=?1 WHERE pilot='p0'").bind(original).run();
  await issue(database, ['p0'], now + HOUR + 1);
  const landed = JSON.parse(await raw()) as Vessel;
  assert.equal(landed.crew.reports.length, 1);
  assert.equal(landed.crew.banked, fleet[0]!.xp + sortie.credits);
  await issue(database, ['p0'], now + HOUR + 2);
  assert.deepEqual(JSON.parse(await raw()), landed);
  const repaired = await population(database, now + 2 * HOUR);
  assert.equal(repaired[0]!.xp, landed.crew.banked);
  assert.equal(repaired[0]!.sorties, fleet[0]!.sorties + 1);
  assert.equal(repaired[1]!.xp, next[1]!.xp);
  await sweep(database, now + 2 * HOUR);
  assert.equal(await rows('command_sorties'), 0);
});

test('a human taking a relief pad cannot reissue or refit that pilot across a market rollover', async () => {
  const {
    deps: { database },
  } = accounts();
  const hour = Math.floor(now / HOUR);
  await database
    .prepare('INSERT INTO command_population(id,hour,body) VALUES(1,?1,?2)')
    .bind(hour, JSON.stringify(startWatch()))
    .run();
  const [first] = await issue(database, ['p0'], now);
  await database
    .prepare(
      `INSERT INTO command_flights(receipt,owner,pilots,until,inactive)
    VALUES ('active','host','["p0","p1"]',?1,'["p0"]')`,
    )
    .bind(now + 3 * HOUR)
    .run();
  await database.prepare("UPDATE command_vessels SET body=json_set(body,'$.day',-1) WHERE pilot='p0'").run();
  const ships = async () => (await database.prepare('SELECT pilot,body FROM command_vessels').all()).results;
  const before = await ships();
  const active = await issue(database, ['p0', 'p1'], now + 1);
  assert.deepEqual(
    active.map(({ issued }) => issued),
    [first!.issued],
  );
  assert.deepEqual(await ships(), before);
});

test('early settlements retain proof after the report window rolls over, without counting a rejected receipt', async () => {
  const {
    deps: { database },
  } = accounts();
  const fleet = startWatch();
  const hour = Math.floor(now / HOUR);
  await database
    .prepare('INSERT INTO command_population(id,hour,body) VALUES(1,?1,?2)')
    .bind(hour, JSON.stringify(fleet))
    .run();
  const [first] = await issue(database, ['p0'], now);
  const [payment] = pilotSpoils([first!.issued], {
    hour,
    region: 'tern/cold-harbor',
    order: 'Defense',
    level: 1,
    won: true,
  });
  const write = database.prepare("INSERT INTO command_sorties(receipt,pilot,at,won,result) VALUES(?1,'p0',?2,1,?3)");
  // Repeated defensive sorties in the same kit. Neither loose finds nor injury change the loadout.
  const team = payment!.sortie.team.map((member) => ({ ...member, damage: 0, downs: 0 }));
  const cargo = payment!.sortie.cargo!.map((pack) => ({ ...pack, items: first!.issued.pack!.items }));
  const count = REPORTS_MOST + 1;
  for (let index = 0; index <= count; index++) {
    const id = 'run-' + index;
    const sortie = {
      ...payment!.sortie,
      id,
      at: now + index,
      cargo,
      team: index ? team : team.map((member) => ({ ...member, name: 'Another soldier' })),
    };
    const result = {
      status: 'standing',
      aid: false,
      rescued: false,
      lastStand: false,
      level: 1,
      payment: { ...payment, sortie },
    };
    await write.bind(id, sortie.at, JSON.stringify(result)).run();
  }
  await issue(database, ['p0'], now + 1000);
  const stored = await database.prepare("SELECT body FROM command_vessels WHERE pilot='p0'").first<{ body: string }>();
  const { crew } = JSON.parse(stored!.body) as Vessel;
  assert.equal(crew.reports.length, REPORTS_MOST);
  assert.equal(crew.tally?.missions, 1);
  await database
    .prepare(
      `INSERT INTO command_flights(receipt,owner,pilots,until)
    VALUES ('reserved','guest','["p0"]',?1)`,
    )
    .bind(now + 2 * HOUR)
    .run();
  const next = await population(database, now + HOUR);
  assert.equal(next[0]!.xp, crew.banked);
  assert.equal(next[0]!.sorties, fleet[0]!.sorties + count);
});
