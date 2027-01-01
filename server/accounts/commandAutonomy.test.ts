import assert from 'node:assert/strict';
import { test } from 'node:test';
import { countsAsGear } from '../../shared/cargo.ts';
import { careerOf, hardestAt } from '../../shared/crew/commanderCareer.ts';
import { objectives } from '../../shared/crew/commandPayment.ts';
import { taskDone } from '../../shared/crew/titleTasks.ts';
import { titles } from '../../shared/crew/titles.ts';
import { recordSite, surveyOf } from '../../shared/war/aftermath.ts';
import { kindsOf } from '../../shared/war/cause.ts';
import { begin, step } from '../../shared/war/war.ts';
import { packArchive, readArchive } from './commandArchive.ts';
import { campaignAt, type Incidents, missionWatch, validIncidents } from './commandFronts.ts';
import { confirmed, earn, validHonours } from './commandHonours.ts';
import { foundryOf } from './commandNames.ts';
import { dispatch, identity, introduce, roll, startWatch } from './commandPopulation.ts';
import { simulateFlight } from './commandSpoils.ts';
import { prepare, settle } from './commandVessel.ts';
import { HOUR } from './limits.ts';
import { sqliteForTests } from './sqliteForTests.ts';

const first = 500000;
const fresh = (): Incidents => ({ serial: 0, sites: {} });

test('a new pilot can earn the entire catalog from autonomous receipts without a live player', () => {
  // Hold the two loadouts constant. Exercise the rotating front, launch rules and
  // actual reports without simulating years of recruitment and trading here.
  const records = startWatch();
  introduce(records, first - 24, first);
  const pilot = records[500]!;
  const group = [500, 501];
  const pledges = group.map(foundryOf);
  const pads = group.map((id) => prepare(records[id]!, identity(id), first * HOUR)!.issued);
  assert.equal(pilot.xp, 0);
  assert.equal(pilot.wins, 0);
  assert.equal(pilot.hold!.titles?.earned.length ?? 0, 0);
  const book = fresh();
  let war = begin(first);
  for (let hour = first; hour < first + 8000; hour++) {
    war = step(war, hour);
    const map = missionWatch(war, book);
    const level = hardestAt(careerOf(pilot.xp).level);
    const seed = roll(hour);
    const kind = (['open', 'hold', 'expedition', 'conquest'] as const)[seed % 4]!;
    const choices = war.fronts.filter((front) => kindsOf(front).includes(kind));
    const plans = choices
      .map(({ region }) => map.order(region, kind, level, pilot.wins, pledges))
      .filter((plan) => !!plan);
    const plan =
      plans.find((one) => one.cause?.sides?.fleet || one.cause?.revision) ?? plans[roll(hour + 73) % plans.length];
    if (!plan) continue;
    const won = roll(hour + 19) % 5 < 3;
    const { payments, report } = simulateFlight(pads, {
      hour,
      region: plan.at,
      order: objectives[kind],
      level,
      won,
      plan,
    });
    const { sortie, deeds } = payments[0]!;
    assert.ok(confirmed(sortie, deeds));
    earn(pilot, sortie, deeds);
    pilot.xp += sortie.credits;
    pilot.wins += Number(won);
    map.resolve(plan, report);
    if (pilot.hold!.titles?.earned.length === titles.length) break;
  }
  const ledger = pilot.hold!.titles!;
  assert.ok(validHonours(ledger));
  for (const title of titles) {
    for (const task of title.tasks) assert.ok(taskDone(task, ledger), task.name);
    assert.ok(ledger.earned.includes(title.id), title.name);
  }
});

test('a lost machine leaves one expiring, recoverable incident in the private checkpoint', async () => {
  const book = fresh();
  const war = begin(first);
  const before = structuredClone(war);
  const region = war.fronts.find((front) => kindsOf(front).includes('hold'))!.region;
  const map = missionWatch(war, book);
  const order = map.order(region, 'hold', 1, 0, ['Crimson'])!;
  assert.ok(!order.cause?.revision);
  map.resolve(order, undefined);
  assert.equal(book.serial, 0);
  map.resolve(order, { kind: 'hold', lost: true });
  assert.equal(book.serial, 1);
  assert.ok(!map.order(region, 'hold', 1, 0, ['Crimson'])!.cause?.revision);
  assert.deepEqual(war, before);
  assert.ok(validIncidents(book, first));
  assert.ok(!validIncidents({ ...book, serial: 0 }, first));
  const database = sqliteForTests();
  const packed = packArchive(database, startWatch(), 'flights', first, book);
  await database.batch([
    database
      .prepare('INSERT INTO command_population(id,hour,body,stamp) VALUES(1,?1,?2,?3)')
      .bind(first, packed.body, 'flights'),
    ...packed.writes,
  ]);
  const saved = await readArchive(database, { hour: first, body: packed.body });
  assert.deepEqual(saved?.incidents, book);
  // A record of a place the galaxy no longer has is dropped. The pilots themselves still load.
  const odd = JSON.stringify({ ...JSON.parse(packed.body), incidents: { serial: 1, sites: { 'gone/away': {} } } });
  await database.prepare('UPDATE command_population SET body=?1').bind(odd).run();
  const pilots = await readArchive(database, { hour: first, body: odd });
  assert.equal(pilots!.records.length, saved.records.length);
  assert.equal(pilots!.incidents, undefined);
  const next = missionWatch({ ...war, hour: first + 1 }, saved.incidents);
  const flight = next.order(region, 'hold', 1, 0, ['Crimson'])!;
  assert.equal(flight.cause!.revision, 1);
  next.resolve(flight, { kind: 'hold', lost: false, reclaimed: 8 });
  assert.ok(saved.incidents.sites[region]);
  next.resolve(flight, { kind: 'hold', lost: false, reclaimed: 1 });
  assert.deepEqual(saved.incidents.sites, {});
  const late = missionWatch({ ...war, hour: first + 72 }, book);
  assert.ok(!late.order(region, 'hold', 1, 0, ['Crimson'])!.cause?.revision);
  assert.deepEqual(book.sites, {});
});

test('a live outbreak can be cleared once on the watch without touching its real revision', () => {
  const book = fresh();
  const start = begin(first);
  const region = start.fronts.find((front) => kindsOf(front).includes('hold'))!.region;
  const war = recordSite(start, region, { kind: 'hold', lost: true }).war;
  const map = missionWatch(war, book);
  const plan = map.order(region, 'hold', 1, 0, ['Crimson'])!;
  const revision = plan.cause!.revision!;
  assert.ok(revision);
  map.resolve(plan, { kind: 'hold', lost: false, reclaimed: revision });
  assert.equal(surveyOf(war, region).outbreak, revision);
  const later = { ...war, hour: first + 3 };
  missionWatch(campaignAt(later, first + 2, first), book);
  assert.ok(!missionWatch(later, book).order(region, 'hold', 1, 1, ['Crimson'])!.cause?.revision);
  const clear = recordSite(later, region, { kind: 'hold', lost: false, reclaimed: revision }).war;
  const again = recordSite(clear, region, { kind: 'hold', lost: true }).war;
  const newOrder = missionWatch(again, book).order(region, 'hold', 1, 1, ['Crimson'])!;
  assert.ok(newOrder.cause!.revision! > revision);
});

test('only the matching region, front, faction and active fleet window can offer the relay', () => {
  let war = begin(first);
  for (let hour = first; hour < first + 240 && !war.orbits?.some((one) => one.winner === undefined); hour++)
    war = step(war, hour);
  const task = war.orbits!.find((one) => one.winner === undefined)!;
  assert.ok(task);
  const map = missionWatch(war, fresh());
  const plan = map.order(task.region, 'conquest', 3, 0, [task.attacker])!;
  assert.ok(plan.cause?.sides?.fleet);
  assert.equal(map.order(task.region, 'conquest', 3, 0, [task.attacker, task.defender]), undefined);
  assert.equal(map.order(task.region, 'hold', 3, 0, [task.attacker]), undefined);
  assert.equal(map.order('nowhere', 'conquest', 3, 0, [task.attacker]), undefined);
  for (const orbit of [
    { ...task, front: task.front - 1 },
    { ...task, hour: war.hour + 1 },
    { ...task, ends: war.hour },
    { ...task, winner: null },
  ]) {
    const changed = missionWatch({ ...war, orbits: [orbit] }, fresh());
    assert.ok(!changed.order(task.region, 'conquest', 3, 0, [task.attacker])?.cause?.sides?.fleet);
  }
});

test('routine dispatch chooses the mission and settles its jobs on the private vessel', () => {
  const records = startWatch();
  introduce(records, first - 24, first);
  const pilot = records[500]!;
  const book = fresh();
  let war = begin(first);
  for (let hour = first; hour < first + 72; hour++) {
    war = step(war, hour);
    dispatch(records, hour, missionWatch(war, book), [500, 501]);
    const tasks = pilot.hold?.titles?.tasks;
    if (
      tasks?.powered ||
      tasks?.recorders ||
      tasks?.targets ||
      tasks?.engineers ||
      tasks?.relays ||
      tasks?.['all-posts']
    ) {
      assert.ok(pilot.sorties && pilot.hold!.crew.reports.length);
      assert.ok(validHonours(pilot.hold!.titles));
      return;
    }
  }
  assert.fail('No special job reached the commander through dispatch.');
});

test('a full vessel leaves surplus gear behind and a settled mission cannot advance a title twice', () => {
  const records = startWatch();
  const pilot = records[0]!;
  const pads = [prepare(pilot, identity(0), first * HOUR)!.issued];
  const war = begin(first);
  const map = missionWatch(war, fresh());
  const region = war.fronts.find((front) => kindsOf(front).includes('open'))!.region;
  const plan = map.order(region, 'open', 1, pilot.wins, [foundryOf(0)])!;
  const mission = { hour: first, region, order: objectives.open, level: 1, won: true, plan, room: [0] };
  const { payments } = simulateFlight(pads, mission);
  const payment = payments[0]!;
  const pack = payment.sortie.cargo![0]!;
  assert.ok(!pack.items.some((item) => countsAsGear(item.kind) && !pack.deployed.includes(item.id)));
  assert.ok(settle(pilot, payment));
  const before = structuredClone(pilot.hold!.titles);
  assert.equal(before!.tasks.operations, 1);
  assert.equal(settle(pilot, payment), undefined);
  assert.deepEqual(pilot.hold!.titles, before);
  assert.throws(() => simulateFlight(pads, { ...mission, level: 2 }), /does not match/);
});
