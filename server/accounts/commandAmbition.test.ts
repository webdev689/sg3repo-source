import assert from 'node:assert/strict';
import { test } from 'node:test';
import { marketKey, priceOf } from '../../shared/crew/market.ts';
import { stockFor } from '../../shared/crew/marketStock.ts';
import { marketDay } from '../../shared/crew/marketLimits.ts';
import { titles } from '../../shared/crew/titles.ts';
import { REGIONS } from '../../shared/war/galaxy.ts';
import {
  ambition,
  motivation,
  objectives,
  rememberDeployment,
  reviewAmbition,
  routinePace,
  routeInterest,
  spending,
  tradeHistory,
} from './commandAmbition.ts';
import { fieldRun } from './commandExperience.ts';
import { jointTask, pursuit, soughtKind } from './commandGoals.ts';
import { grade, identity, locations, pilot, startWatch, type RecordOfService } from './commandPopulation.ts';
import { enlist, prepare, project } from './commandVessel.ts';
import { HOUR } from './limits.ts';

test('every service goal counts only the right deployments and survives reload and retirement', () => {
  for (const [key, goal] of Object.entries(objectives)) {
    const row = startWatch()[0]!;
    row.bank = 500;
    reviewAmbition(0, row, 8);
    const book = row.pursuit!;
    book[0] = key as keyof typeof objectives;
    row.campaign = { leadership: 0, stock: 2, partners: [], log: [] };
    assert.equal(ambition(row, 8)?.goal, goal.words);
    assert.deepEqual(motivation(row), goal.style);
    rememberDeployment(row, 7, REGIONS[0], true, true, true, true);
    assert.equal(book[2], 0);
    for (let day = 0; day < goal.days; day++) {
      for (const offset of [8, 9]) rememberDeployment(row, day * 24 + offset, REGIONS[0], true, true, true, true);
      assert.equal(book[2], day + 1);
    }
    const fresh = JSON.parse(JSON.stringify(row)) as RecordOfService;
    reviewAmbition(0, fresh, goal.days * 24);
    assert.equal(fresh.pursuit![5], 1);
    assert.notEqual(fresh.pursuit![0], key);
    assert.equal(fresh.pursuit![6], book[6]);
    assert.equal(fresh.pursuit![2], 0);
    Reflect.set(fresh.pursuit!, 0, 'retired-goal');
    reviewAmbition(0, fresh, goal.days * 24 + 1);
    assert.ok(ambition(fresh, goal.days * 24 + 1));
  }
});

test('deployments affect the time and place they choose, and shortages change the next budget', () => {
  const row = startWatch()[0]!;
  reviewAmbition(0, row, 0);
  row.pursuit![0] = 'home';
  rememberDeployment(row, 5, REGIONS[0], false, false, false, false);
  assert.equal(row.pursuit![2], 0);
  rememberDeployment(row, 9, REGIONS[0], true, true, false, false);
  assert.ok(routinePace(row, 33) > routinePace(row, 45));
  assert.ok(routeInterest(row, REGIONS[0]!, true, 0.5) > routeInterest(row, 'away/place', true, 0.5));
  const before = spending(row);
  tradeHistory(row, 620, 620, 0);
  assert.ok(spending(row) < before);
  const saved = row.pursuit![5];
  reviewAmbition(0, row, 24 * 85);
  assert.equal(row.pursuit![5], saved);
  assert.equal(row.pursuit![2], 0);
});

test('friends make the same appointment, a grudge cancels it, and a casualty changes the route', () => {
  const rows = startWatch().slice(0, 2);
  for (const [i, row] of rows.entries()) {
    row.temper!.peers = [{ id: i ^ 1, at: 10, trust: 90, affinity: 90, respect: 90, resentment: 0 }];
    row.front = REGIONS[0]!;
    row.order = 'Defense';
  }
  const visits = () => {
    const people = rows.map((row, i) => pilot(i, row, 10 * HOUR));
    const frames = [];
    for (let seconds = 0; seconds < 86400; seconds += 60) {
      const now = 10 * HOUR + seconds * 1000;
      const { court, orbit } = locations(people, people[0]!.planet, now, 1, 0);
      assert.ok(orbit.every((person) => court.every((visitor) => visitor.id !== person.id)));
      frames.push(court);
    }
    return frames;
  };
  assert.ok(
    !visits()
      .flat()
      .some((person) => person.task === 'Paying respects'),
  );
  fieldRun(0, rows[0]!, 10, 2, false, 1, true, true);
  rows[0]!.crew.pop();
  const frames = visits();
  assert.ok(frames.flat().some((person) => person.id === 'p0' && person.task === 'Paying respects'));
  assert.ok(frames.flat().some((person) => person.id === 'p0' && person.task === 'Recruiting'));
  const meeting = frames.find(
    (frame) => frame.length === 2 && frame.every((person) => person.task === 'Meeting the squad'),
  )!;
  assert.ok(meeting);
  assert.equal(meeting[0]!.courtStop! ^ meeting[1]!.courtStop!, 1);
  rows[1]!.temper!.peers[0]!.resentment = 55;
  assert.ok(
    !visits()
      .flat()
      .some((person) => person.task === 'Meeting the squad'),
  );
});

test('a commander saves for a specific cosmetic, buys it on rotation and wears only what the store issued', () => {
  const fleet = startWatch();
  const seen = new Set<string>();
  for (const [id, row] of fleet.entries()) {
    const { crew } = enlist(row, identity(id), marketDay);
    project(row);
    const key = row.wishes![0];
    const kind = key.split('/')[0]!;
    if (seen.has(kind) || !['outfit', 'glyph'].includes(kind)) continue;
    seen.add(kind);
    let day = 2;
    while (day < 100 && !stockFor('atelier', day * marketDay).items.some((i) => marketKey(i) === key)) day++;
    assert.ok(day < 100);
    const target = stockFor('atelier', day * marketDay).items.find((i) => marketKey(i) === key)!;
    assert.ok(target.kind === 'glyph' || target.kind === 'outfit');
    const price = priceOf(target);
    crew.shards = price - 1;
    prepare(row, identity(id), day * marketDay);
    assert.equal(crew.shards, price - 1);
    assert.ok(pursuit(row, 'cosmetic').includes(target.name));
    crew.shards = price;
    prepare(row, identity(id), (day + 1) * marketDay);
    assert.equal(crew.shards, price);
    do {
      day++;
    } while (day < 130 && !stockFor('atelier', day * marketDay).items.some((i) => marketKey(i) === key));
    assert.ok(day < 130);
    prepare(row, identity(id), day * marketDay);
    assert.equal(crew.shards, 0);
    const page = pilot(id, row, day * marketDay);
    assert.equal(page[target.kind], target.id);
    assert.notEqual(row.wishes![0], key);
    assert.equal('wishes' in page, false);
    if (seen.size === 2) break;
  }
  assert.equal(seen.size, 2);
});

test('an unearned title steers mission choices without ignoring the difficulty cap or awarding itself', () => {
  const row = startWatch()[0]!;
  const title = titles.find((t) => t.name === 'Pathfinder')!;
  row.honours = [0, title.id, 'operations-hard', 4, 25];
  row.xp = 0;
  assert.equal(soughtKind(row, ['conquest']), undefined);
  assert.equal(soughtKind(row, ['open', 'hold']), 'open');
  assert.equal(grade(0, row, 24), 1);
  row.xp = 100000;
  assert.ok(grade(0, row, 24) >= 3);
  assert.equal(pilot(0, row, 0).title, undefined);
  row.honours = [title.id, 21, 'rescues', 2, 250];
  assert.ok(jointTask(row));
  assert.equal(pilot(0, row, 0).title, title.id);
});
