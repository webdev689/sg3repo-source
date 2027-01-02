import assert from 'node:assert/strict';
import { test } from 'node:test';
import { PILOT_LIMIT, POPULATION } from '../../shared/commanders.ts';
import { LIVE } from '../../shared/minds/live.ts';
import { begin } from '../../shared/war/war.ts';
import {
  advance,
  introduce,
  locations,
  nameOf,
  pilot,
  population,
  replayed,
  startWatch,
  vesselName,
} from './commandPopulation.ts';
import { attendance, rhythm } from './commandSessions.ts';
import { packArchive } from './commandArchive.ts';
import { sqliteForTests } from './sqliteForTests.ts';
import { HOUR, MINUTE } from './limits.ts';

const first = Date.UTC(2027, 0, 1, 5) / HOUR;
const complete = first + 50 * 24;

test('twenty new pilots per completed day, without overwriting a founder or granting prior service', () => {
  const rows = startWatch();
  const original = structuredClone(rows);
  for (let day = 0; day <= 52; day++) {
    const hour = first + day * 24;
    introduce(rows, first, hour);
    introduce(rows, first, hour + 23);
    introduce(rows, first, hour - 1);
    assert.equal(rows.length, Math.min(PILOT_LIMIT, POPULATION + day * 20));
    assert.equal(rows.at(-1)?.joined, day ? Math.min(hour, complete) : undefined);
  }
  assert.deepEqual(rows.slice(0, POPULATION), original);
  assert.ok(
    rows
      .slice(POPULATION)
      .every(
        (row) =>
          !row.sorties &&
          !row.wins &&
          !row.xp &&
          !row.bank &&
          !row.modules &&
          !row.kit &&
          !row.honours &&
          !row.temper!.peers.length &&
          row.crew.every(([due, points]) => !due && !points),
      ),
  );
});

test('an outage plays fewer hours back as the watch grows, for the memory one request has', () => {
  assert.deepEqual([POPULATION, 1000, PILOT_LIMIT].map(replayed), [24, 12, 8]);
});

test('no commander or ship is named after a symbol of hate', () => {
  for (let index = 0; index < PILOT_LIMIT; index++)
    assert.doesNotMatch(nameOf(index) + '|' + vesselName(index), /black ?sun/i);
});

test('the Eastern curve covers early mornings, evenings, both clock changes and real attachments', () => {
  for (const start of [first, Date.UTC(2027, 2, 14, 5) / HOUR, Date.UTC(2027, 10, 7, 4) / HOUR]) {
    const rows = startWatch();
    if (start !== first) introduce(rows, first, start);
    const leave = new Set(['p3', 'p4', 'p8']);
    const traffic: number[] = [];
    for (let offset = 0; offset < 48; offset++) {
      const hour = start + offset;
      const pilots = attendance(rows, hour, leave, []);
      assert.ok(pilots.every((id) => !leave.has('p' + id)));
      const total = pilots.length + leave.size;
      assert.ok(total >= 180 && total <= 300);
      traffic.push(total);
    }
    assert.ok(Math.min(...traffic.slice(3, 8)) <= 191);
    assert.ok(Math.max(...traffic.slice(19, 24)) >= 290);
    assert.equal(rows[3]!.session![0], start);
  }
});

test('varied sessions include nights, weekends, long absences, early returns and time off after grinding', () => {
  const rows = startWatch();
  introduce(rows, first, complete);
  const seen = new Set<number>();
  let regular = 0,
    casual = 0,
    returned = 0,
    night = 0,
    noon = 0,
    weekend = 0,
    weekday = 0;
  const current = complete + 24 * 20;
  for (let i = 0; i < 24 * 21; i++) {
    const hour = current + i;
    const last = rows.map((row) => row.session?.[1]);
    const active = attendance(rows, hour, new Set(), []);
    for (const id of active) {
      const style = rhythm(id);
      seen.add(id);
      if (style === 'dedicated') regular++;
      if (style === 'casual') casual++;
      if (style === 'returning' && last[id] !== undefined && hour - last[id] > 24 * 4) returned++;
      if (style === 'night') {
        if (i % 24 === 3) night++;
        if (i % 24 === 12) noon++;
      }
      if (style === 'weekend') {
        if ([0, 6].includes(new Date((hour - 5) * HOUR).getUTCDay())) weekend++;
        else weekday++;
      }
    }
  }
  assert.equal(seen.size, PILOT_LIMIT);
  assert.ok(returned > 0 && regular > casual * 2 && night > noon && weekend * 5 > weekday * 2);
  const hour = current + 24 * 21;
  const sky = begin(hour).fronts;
  const normal = attendance(structuredClone(rows), hour, new Set(), []);
  const front = { ...sky[0]!, opened: hour, ends: hour + 5, council: true as const };
  const rally = attendance(structuredClone(rows), hour, new Set(), [front]);
  assert.ok(rally.length > normal.length && rally.length <= 300);
  const tired = structuredClone(rows);
  for (const row of tired) row.temper!.fatigue = 85;
  const spent = attendance(tired, hour, new Set(), []);
  assert.ok(spent.every((id) => tired[id]!.session![2] > hour + 1));
  const back = new Set(attendance(tired, hour + 1, new Set(), []));
  assert.ok(spent.every((id) => !back.has(id)));
});

test('breaks last minutes, leave a ship in orbit and never displace a mission or station', () => {
  const records = startWatch();
  const hour = first + 2;
  let short = 0,
    idle = 0;
  for (const [id, row] of records.entries()) {
    row.session = [hour - 2, hour, 0, 0];
    row.order = 'On patrol';
    const times = Array.from({ length: 60 }, (_unused, i) => hour * HOUR + i * MINUTE);
    const pauses = times.filter((now) => pilot(id, row, now).task === 'Taking a break');
    if (!pauses.length) continue;
    if (pauses.length === 60) {
      idle++;
      continue;
    }
    assert.ok(pauses.length >= 5 && pauses.length <= 15);
    assert.equal(pauses.at(-1)! - pauses[0]!, (pauses.length - 1) * MINUTE);
    const now = pauses[0]!;
    const person = pilot(id, row, now);
    assert.equal(person.online, true);
    assert.equal(person.listing, '');
    const room = locations([person], person.planet, now, 1, 0);
    assert.equal(room.orbit.length, 1);
    assert.equal(room.court.length, 0);
    for (const task of ['On station', 'On attachment', 'Off duty', 'Extraction']) {
      row.order = task;
      assert.equal(pilot(id, row, now).task, task);
    }
    short++;
  }
  assert.ok(short > 0 && idle > 0);
});

test('retirees keep their careers and stop flying, while founding pilots and live deployments are protected', () => {
  const rows = startWatch();
  introduce(rows, first, complete);
  const hour = complete + 24 * 550;
  for (const row of rows) {
    row.sorties = 250;
    row.order = 'Off duty';
  }
  const hypothetical = structuredClone(rows);
  attendance(hypothetical, hour, new Set(), []);
  const reserved = hypothetical.findIndex((row) => row.retired !== undefined);
  assert.ok(reserved >= POPULATION);
  advance(rows, hour, begin(hour).fronts, new Set(['p' + reserved]));
  assert.equal(rows[reserved]!.order, 'On attachment');
  assert.ok(rows.slice(0, POPULATION).every((row) => row.retired === undefined));
  const retained = rows.filter((row) => row.retired !== undefined);
  assert.ok(retained.length > 0 && retained.length < 50);
  advance(rows, hour + 1, begin(hour).fronts, new Set());
  assert.ok(retained.every((row) => row.order === 'Retired' && row.sorties === 250 && row.retired === hour));
});

test('once the owner lets careers end for everybody, founders leave by the rule of later arrivals', (context) => {
  const rows = startWatch();
  introduce(rows, first, complete);
  for (const row of rows) Object.assign(row, { sorties: 250, order: 'Off duty' });
  const leaving = (ageing: boolean, hour: number, all = structuredClone(rows)) => {
    LIVE.ageing = ageing;
    attendance(all, hour, new Set(), []);
    return all.flatMap((row, id) => (row.retired === undefined ? [] : [id]));
  };
  context.after(() => {
    LIVE.ageing = false;
  });
  const late = first + 24 * 560;
  const before = leaving(false, late);
  assert.ok(before.length > 0 && before.every((id) => id >= POPULATION));
  const all = leaving(true, late);
  assert.deepEqual(
    all.filter((id) => id >= POPULATION),
    before,
    'nobody else is asked to go',
  );
  const founders = all.length - before.length;
  assert.ok(founders > 0 && founders < POPULATION / 20, String(founders));
  assert.deepEqual(leaving(true, first + 24 * 179), [], 'nobody before half a year');
  assert.deepEqual(leaving(true, late, startWatch()), [], 'nor where nobody knows when they began');
});

test('the last intake commits exactly once across workers and can fly from a clean starter kit', async () => {
  const database = sqliteForTests();
  const rows = startWatch();
  introduce(rows, first, complete - 1);
  assert.equal(rows.length, 1480);
  const packed = packArchive(database, rows, 'original', first);
  await database.batch([
    database
      .prepare('INSERT INTO command_population(id,hour,body,stamp) VALUES(1,?1,?2,?3)')
      .bind(complete - 1, packed.body, 'original'),
    ...packed.writes,
  ]);
  const [left, right] = await Promise.all([
    population(database, complete * HOUR),
    population(database, complete * HOUR),
  ]);
  assert.equal(left.length, PILOT_LIMIT);
  assert.deepEqual(left, right);
  const later = await population(database, (complete + 3) * HOUR);
  const fresh = later.slice(1480);
  assert.equal(fresh.length, 20);
  assert.ok(fresh.some((row) => row.sorties > 0 && row.xp > 0));
  assert.ok(fresh.every((row) => row.sorties <= 4 && row.wins <= row.sorties));
  const total = later.filter((row) => row.order !== 'Off duty').length;
  assert.ok(total >= 180 && total <= 300);
});
