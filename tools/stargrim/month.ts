// A fresh January in the same hourly worker path and migrations as the accounts service.
// Standard output is JSON Lines. The control receives only the normal war clock.
import assert from 'node:assert/strict';
import { population, nameOf, type RecordOfService } from '../../server/accounts/commandPopulation.ts';
import { location } from '../../server/accounts/commandEncounter.ts';
import { politics } from '../../server/accounts/commandSociety.ts';
import { validHonours } from '../../server/accounts/commandHonours.ts';
import type { DispatchDay } from '../../server/accounts/commandSupport.ts';
import { priors } from '../../server/accounts/commandTelemetryData.ts';
import { sweep } from '../../server/accounts/housekeeping.ts';
import { HOUR } from '../../server/accounts/limits.ts';
import { sqliteForTests } from '../../server/accounts/sqliteForTests.ts';
import { theWar } from '../../server/accounts/war.ts';
import { titles } from '../../shared/crew/titles.ts';
import type { TitleRecord } from '../../shared/crew/titleTasks.ts';
import { GROUND } from '../../shared/war/territory.ts';
import { begin, step, holdings, holderOf, type War } from '../../shared/war/war.ts';

assert.deepEqual(priors, {});
const database = sqliteForTests();
const first = Date.UTC(2027, 0, 1, 5) / HOUR;
const sizes = (war: War) => Object.fromEntries([...holdings(war)].map(([key, n]) => [key ?? 'Unclaimed', n]));
function changes(before: War, after: War) {
  return GROUND.filter((key) => holderOf(before, key) !== holderOf(after, key)).map((key) => ({
    site: location(key),
    from: holderOf(before, key),
    to: holderOf(after, key),
  }));
}
const print = (data: unknown) => process.stdout.write(JSON.stringify(data) + '\n');
const last = new Map<number, number>();
const chiefs = new Map<string, number>();
let control = begin(first);
let prior = control;
let yesterday: DispatchDay | undefined;
let records: RecordOfService[] = [];
const flights = new Map<string, number>();
print({ first, initial: sizes(control), regions: GROUND.length });
for (let offset = 0; offset < 744; offset++) {
  const hour = first + offset;
  const now = hour * HOUR;
  database.trips.length = 0;
  await sweep(database, now);
  const before = await theWar(database, now);
  records = await population(database, now);
  const after = await theWar(database, now);
  assert.equal(after.hour, hour);
  assert.equal(after.counted.length, 0);
  assert.ok(Object.values(after.recent).every((value) => value === 0));
  const next = step(control, hour);
  const header = await database.prepare('SELECT body FROM command_population WHERE id=1').first<{ body: string }>();
  const data = JSON.parse(header!.body) as { incidents: { days: DispatchDay[] } };
  const stats = data.incidents.days.at(-1)!;
  assert.equal(stats.day, Math.floor(hour / 24));
  const prev = yesterday?.day === stats.day ? yesterday : undefined;
  const delta = (key: 'flown' | 'won' | 'pilots' | 'settled' | 'moved') => stats[key] - (prev?.[key] ?? 0);
  for (const [key, count] of Object.entries(stats.visits)) {
    flights.set(key, (flights.get(key) ?? 0) + count - (prev?.visits[key] ?? 0));
  }
  const returns = [];
  const elections = [];
  let online = 0,
    paid = 0,
    wins = 0;
  for (const [index, row] of records.entries()) {
    if (row.retired === undefined && row.order !== 'Off duty') {
      online++;
      const seen = last.get(index);
      if (seen !== undefined && hour - seen - 1 >= 336) returns.push({ who: nameOf(index), absent: hour - seen - 1 });
      last.set(index, hour);
    }
    if (row.acted === hour) {
      paid++;
      if (!row.losses) wins++;
    }
  }
  assert.equal(paid, delta('pilots'));
  const boards = politics(records);
  for (const board of boards) {
    const was = chiefs.get(board.key);
    if (was !== undefined && was !== board.leader)
      elections.push({ union: board.key, from: nameOf(was), to: nameOf(board.leader) });
    chiefs.set(board.key, board.leader);
  }
  print({
    offset,
    online,
    roster: records.length,
    paid,
    wins,
    flown: delta('flown'),
    won: delta('won'),
    settled: delta('settled'),
    moved: delta('moved'),
    passive: changes(prior, before),
    direct: changes(before, after),
    control: changes(control, next).length,
    elections,
    returns,
    ...(offset % 24 === 23 && {
      map: sizes(after),
      baseline: sizes(next),
      different: changes(next, after).length,
      retired: records.filter((row) => row.retired !== undefined).length,
      frames: [1, 2, 3, 4, 5].map((frame) => records.filter((row) => row.scene?.meta?.frame === frame).length),
      adoptions: records.reduce((sum, row) => sum + (row.scene?.meta?.adopted ?? 0), 0),
      coordinated: boards.reduce((sum, row) => sum + row.coordinated, 0),
    }),
  });
  yesterday = stats;
  prior = after;
  control = next;
}
for (const table of [
  'accounts',
  'earnings',
  'war_receipts',
  'council_ballots',
  'command_sorties',
  'command_conversations',
]) {
  const count = await database.prepare('SELECT count(*) AS total FROM ' + table).first<{ total: number }>();
  assert.equal(count!.total, 0, table);
}
const awards = new Map<number, number>();
let decorated = 0;
const inventory = await database
  .prepare(
    `SELECT json_extract(body,'$.titles') AS medals,
    json_array_length(body,'$.crew.market.outfits') AS coats, json_array_length(body,'$.crew.market.glyphs') AS banners
    FROM command_vessels`,
  )
  .all<{ medals: string | null; coats: number | null; banners: number | null }>();
let coats = 0,
  banners = 0;
for (const item of inventory.results) {
  coats += item.coats ?? 0;
  banners += item.banners ?? 0;
  if (!item.medals) continue;
  const record = JSON.parse(item.medals) as TitleRecord;
  assert.ok(validHonours(record));
  decorated += Number(record.earned.length > 0);
  for (const id of record.earned) awards.set(id, (awards.get(id) ?? 0) + 1);
}
const life = records.map((row) => row.temper?.life);
const totals = Object.fromEntries(
  (['friends', 'conflicts', 'joined', 'trained', 'pauses', 'resumed', 'rests', 'returns'] as const).map((key) => [
    key,
    life.reduce((sum, item) => sum + (item?.[key] ?? 0), 0),
  ]),
);
const gear = records.map((row) => row.scene?.meta);
print({
  end: true,
  seen: last.size,
  founders: [...last.keys()].filter((index) => index < 500).length,
  coats,
  banners,
  decorated,
  awards: titles.map((title) => [title.name, awards.get(title.id) ?? 0]),
  totals,
  collectors: life.filter((item) => item?.collector).length,
  favorites: life.filter((item) => item?.favorite).length,
  trials: gear.reduce((sum, item) => sum + (item?.trials ?? 0), 0),
  adopted: gear.reduce((sum, item) => sum + (item?.adopted ?? 0), 0),
  specialists: gear.filter((item) => item?.specialist).length,
  boards: politics(records).map((board) => ({ ...board, chief: nameOf(board.leader) })),
  busiest: [...flights]
    .sort((left, right) => right[1] - left[1])
    .slice(0, 10)
    .map(([key, count]) => [location(key), count]),
  diverged: changes(control, prior),
});
