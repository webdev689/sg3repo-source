import assert from 'node:assert/strict';
import { test } from 'node:test';
import { now } from '../../shared/crew/crewForTests.ts';
import { pilotPayment, type PilotPad } from '../../shared/crew/commandPayment.ts';
import { savedGame } from '../../shared/rooms/roomNames.ts';
import { accounts } from './accountsForTests.ts';
import { keepSave } from './saves.ts';
import { HOUR } from './limits.ts';
import { pay } from './earnings.ts';
import { identity, population, startWatch, nameOf } from './commandPopulation.ts';
import { issue } from './commandLaunch.ts';
import { returnedPay } from './commandReturns.ts';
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
  await database
    .prepare('INSERT INTO command_population(id,hour,body) VALUES (1,?1,?2)')
    .bind(hour, JSON.stringify(fleet))
    .run();
  await database
    .prepare('INSERT INTO command_duty VALUES(?1,?2,0,?3,?4)')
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
    pad: 1,
    sortie: {
      ...own.sortie,
      team: own.sortie.team.map((one, pad) => (pad ? one : { ...one, name: 'Squadmate 1', call: 'Squadmate 1' })),
    },
  };
  assert.equal(returnedPay(pilot, 1, human.sortie, [{ ...visitor, pad: 0 }]), null);
  assert.equal(returnedPay(pilot, 1, human.sortie, [{ ...visitor, sortie: own.sortie }]), null);
  assert.equal(returnedPay(pilot, 1, human.sortie, [visitor, visitor]), null);
  assert.ok(returnedPay(pilot, 1, human.sortie, [visitor]));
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
  assert.ok(await pay(database, id, game, paid));
  assert.ok(await pay(database, id, game, paid));
  assert.equal(await rows('command_sorties'), 1);
  const stored = await database.prepare('SELECT result FROM command_sorties').first<{ result: string }>();
  assert.doesNotMatch(stored!.result, /Private Citizen|Shale/);
  await issue(database, [pilot], now + 6000);
  const landed = await read();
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
