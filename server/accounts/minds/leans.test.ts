import assert from 'node:assert/strict';
import { test } from 'node:test';
import { POPULATION } from '../../../shared/commanders.ts';
import { now } from '../../../shared/crew/crewForTests.ts';
import { ACTS, planetCue } from '../../../shared/minds/cues.ts';
import { type Mind, useMinds } from '../../../shared/minds/door.ts';
import { MIND_WASM, MINDS } from '../../../shared/minds/mindForTests.ts';
import { begin, type Front, isContest } from '../../../shared/war/war.ts';
import { groupOf } from '../commandNames.ts';
import { missionWatch } from '../commandFronts.ts';
import { dispatch, introduce, population, posting, startWatch } from '../commandPopulation.ts';
import { musterUnions, politics, rememberUnions } from '../commandSociety.ts';
import type { Db } from '../database.ts';
import { HOUR } from '../limits.ts';
import { sqliteForTests } from '../sqliteForTests.ts';
import { snapshot } from '../unionStore.ts';
import { theWar } from '../war.ts';
import { Leans, MOST_LEAN } from './leans.ts';
import { after } from './mindsForTests.ts';
import { unionKey } from './store.ts';
import { frontCues } from './war.ts';

const first = Math.floor(now / HOUR);
const war = begin(first);
const [good, bad, other] = war.fronts as [Front, Front, Front];
/** Somebody who has been to two places often: all went well at one and nothing at the other. */
const seasoned = (mind: Mind) => {
  for (let time = 0; time < 12; time++) {
    mind.learn(time, ACTS.FLY, [0, 1, 0], frontCues(war, good));
    mind.learn(time, ACTS.FLY, [1.5, 0, -1], frontCues(war, bad));
  }
};
const ask = async (texts: Record<string, string>, index = 0) => {
  const { database } = texts['p' + index] ? await kept(texts) : { database: sqliteForTests() };
  const leans = new Leans(
    database,
    MINDS,
    Object.entries(texts).map(([who, body]) => ({ who, body })),
  );
  await leans.know([[index]]);
  return leans.pilot(index, war);
};
async function kept(texts: Record<string, string>, database = sqliteForTests()) {
  for (const [who, body] of Object.entries(texts))
    await database
      .prepare('INSERT OR REPLACE INTO command_minds(who,body,hour) VALUES (?1,?2,?3)')
      .bind(who, body, first)
      .run();
  return { database };
}

test('they are drawn to where it goes well, by so much at most, and nowhere by what is the same everywhere', async () => {
  const lean = (await ask({ p0: after('blank', seasoned) }))!;
  assert.ok(lean(good) > 3 && lean(bad) < -3 && lean(other) > lean(bad), [good, bad, other].map(lean).join());
  const all = war.fronts.map(lean);
  assert.ok(all.every((one) => Math.abs(one) <= MOST_LEAN) && all.includes(-MOST_LEAN), all.join());
  assert.equal(lean({ ...good }), 0, 'a front nobody asked about');
  assert.deepEqual(war.fronts.map((await ask({ p0: 'blank' }))!), Array<number>(war.fronts.length).fill(0));
  assert.equal(await ask({}), undefined, 'nobody has a mind before the first turn');
  assert.equal(await ask({ p0: 'b.nonsense' }), undefined);
});

test('the curious go where they do not know what comes, sooner still where nobody does, and not in fear', async () => {
  const calm = after('blank', (mind) => {
    for (const front of war.fronts.filter((one) => one !== other))
      for (let time = 0; time < 12; time++) mind.learn(time, ACTS.FLY, [0, 0, 0], frontCues(war, front));
  });
  const lean = (await ask({ p0: calm }))!;
  assert.ok(lean(other) > 0 && lean(other) > lean(good), 'where they have never been');
  const wild = after('blank', (mind) => {
    for (const front of war.fronts)
      for (let time = 0; time < 40; time++)
        mind.learn(time, ACTS.TIDE, front === good && time % 2 ? [1, 0, 0] : [0, 0, 0], [planetCue(front.region)]);
  });
  const riddle = (await ask({ p0: calm, war: wild }))!;
  assert.ok(riddle(good) - riddle(bad) > lean(good) - lean(bad), 'and where nobody can tell');
  const afraid = after(calm, (mind) => {
    for (let time = 0; time < 30; time++) mind.learn(time, ACTS.FLY, [1.5, 0, 0], []);
  });
  const fear = (await ask({ p0: afraid, war: wild }))!;
  assert.ok(fear(other) < lean(other));
});

test('it is one term beside the others: some go elsewhere for it, and most go where the war needs them', () => {
  const records = startWatch();
  const where = (lean?: (front: Front) => number) =>
    records.map(
      (record, index) => posting(index, first, war.fronts, '', record, undefined, war, undefined, lean)?.region,
    );
  const plain = where();
  assert.deepEqual(
    where(() => 0),
    plain,
  );
  const drawn = where((front) => (front === good ? MOST_LEAN : 0));
  const moved = drawn.filter((region, index) => region !== plain[index]);
  assert.ok(moved.length > 0 && moved.length < POPULATION / 4, String(moved.length));
  assert.ok(moved.every((region) => region === good.region));
});

test('a Union calls its people where its own mind would, where two places are as good for the war', () => {
  const fronts = war.fronts.filter((front) => !isContest(front)).slice(0, 2);
  const rally = (leans?: Parameters<typeof musterUnions>[5]) => {
    const rows = startWatch();
    for (const hour of [first, first + 1]) {
      for (const row of rows) if (row.society?.council) row.society.council.review = hour;
      musterUnions(rows, hour, fronts, new Set(), undefined, leans);
      rememberUnions(rows, hour, groupOf);
    }
    return new Map(politics(rows).map(({ key, target }) => [key, target]));
  };
  const plain = rally();
  assert.deepEqual(
    rally(() => () => 0),
    plain,
  );
  assert.deepEqual(
    rally(() => undefined),
    plain,
  );
  const asked = new Set<string>();
  const drawn = rally((tag, offered) => {
    asked.add(tag);
    assert.ok(offered.every((front) => fronts.includes(front)));
    return (front) => (front === fronts[0] ? MOST_LEAN : -MOST_LEAN);
  });
  const moved = [...drawn].filter(([key, target]) => target !== plain.get(key));
  assert.ok(moved.length > 0 && moved.every(([, target]) => target === fronts[0]!.region), String(moved.length));
  assert.ok(asked.size >= moved.length && asked.size > 1);
});

/** Where everybody flew in each hour of the watch, as their own ships keep it. */
async function flights(database: Db) {
  const { results } = await database
    .prepare(
      `SELECT pilot,json_extract(value,'$.at') AS at,json_extract(value,'$.place') AS place
       FROM command_vessels,json_each(body,'$.crew.reports') WHERE json_extract(value,'$.id') LIKE 'watch-%'`,
    )
    .all<{ pilot: string; at: number; place: string }>();
  return results.map(({ pilot, at, place }) => ({ hour: at / HOUR - first, key: at + pilot, place }));
}

/** Hours of the whole watch from the same start, and everything that is kept of them. After the first hour `body` is
 *  what those who are `knowing` have in mind, and where `late` is so the rest of the hours are made up for at once. */
async function play(
  hours: number,
  body?: string,
  { broken = false, late = false, knowing = (_who: string): boolean => true } = {},
) {
  const database = sqliteForTests();
  const faulty: Db = {
    prepare: (sql) => {
      if (broken && sql.includes('command_minds')) throw new Error('D1 is not there');
      return database.prepare(sql);
    },
    batch: (statements) => database.batch(statements),
  };
  const days: string[] = [];
  for (let hour = first; hour < first + hours; hour += late && hour === first ? hours - 1 : 1) {
    await theWar(database, hour * HOUR);
    await population(faulty, hour * HOUR);
    if (body && hour === first) {
      const { state } = await snapshot(database, hour * HOUR, true);
      const whole = [
        'war',
        ...startWatch().map((_one, index) => 'p' + index),
        ...Object.values(state.unions).map(unionKey),
      ];
      await database
        .prepare(`INSERT OR REPLACE INTO command_minds(who,body,hour) SELECT value,?2,${hour} FROM json_each(?1)`)
        .bind(JSON.stringify(whole.filter(knowing)), body)
        .run();
    }
    const tables = ['SELECT hour,body FROM command_population', 'SELECT body FROM war'];
    tables.push('SELECT page,body FROM union_pages ORDER BY page', 'SELECT * FROM command_vessels ORDER BY pilot');
    tables.push('SELECT first_pilot,body FROM command_pages ORDER BY first_pilot');
    const read = await Promise.all(tables.map(async (sql) => (await database.prepare(sql).all()).results));
    // All but the names each Worker draws for its own writes.
    days.push(JSON.stringify(read).replace(/[0-9a-f]{8}(?:-[0-9a-f]{4}){3}-[0-9a-f]{12}/g, ''));
  }
  return { days, database };
}

/** Said as yes or no: an hour is a few million characters. */
const same = (some: string[], all: string[]) => some.every((day, index) => day === all[index]);

test('with no minds, and with minds that know nothing, every hour is the same to the bit', async (context) => {
  useMinds(undefined);
  const plain = await play(4);
  assert.ok(!plain.database.trips.flat().some((sql) => sql.includes('command_minds')), 'nobody is asked');
  useMinds(MIND_WASM);
  assert.ok(same((await play(4)).days, plain.days), 'before the first turn of the minds');
  assert.ok(same((await play(4, 'blank')).days, plain.days));
  const errors = context.mock.method(console, 'error', () => undefined);
  assert.ok(same((await play(3, undefined, { broken: true })).days, plain.days), 'nor does a fault stop an hour');
  assert.ok(errors.mock.callCount() > 0);
  errors.mock.resetCalls();
  assert.ok(same((await play(2, 'b.nonsense')).days, plain.days));
});

/** Somebody to whom every other front of the war is as good as can be, and the rest as bad. */
const travelled = (mind: Mind) => {
  for (const [index, { region }] of war.fronts.entries())
    for (let time = 0; time < 9; time++)
      mind.learn(time, ACTS.FLY, index % 2 ? [0, 1, 0] : [1, 0, -1], [planetCue(region)]);
};

test('a flight goes by the mind of whoever leads it, and not of who follows', async () => {
  const body = after('blank', travelled);
  const map = missionWatch(war, { serial: 0, sites: {} });
  const groups = Array.from({ length: POPULATION / 2 }, (_group, index) => [2 * index, 2 * index + 1]);
  const went = async (minded?: number) => {
    const texts = minded === undefined ? [] : groups.map((group) => ['p' + group[minded], body] as const);
    const { database } = await kept(Object.fromEntries<string>(texts));
    const leans = new Leans(database, MINDS, []);
    await leans.know(groups);
    const records = startWatch();
    introduce(records, first - 24, first);
    for (const group of groups) dispatch(records, first, map, group, undefined, leans);
    return groups.map(([leader]) => records[leader!]!.front);
  };
  const plain = await went();
  assert.notDeepEqual(await went(0), plain);
  assert.deepEqual(await went(1), plain);
});

test('what a Union has in mind moves the rallies of the real watch, and nothing else does that here', async () => {
  useMinds(MIND_WASM);
  const body = after('blank', travelled);
  const boards = async (known?: string) => {
    const { database } = await play(4, known, { knowing: (who) => who.startsWith('u') });
    return new Map(politics(await population(database, (first + 3) * HOUR)).map(({ key, target }) => [key, target]));
  };
  const plain = await boards();
  const moved = [...(await boards(body))].filter(([key, target]) => target && target !== plain.get(key));
  const better = war.fronts.filter((_front, index) => index % 2).map(({ region }) => region);
  assert.ok(moved.length > 0 && moved.every(([, target]) => better.includes(target)), moved.join());
});

test('in hours that are made up for later they go by their minds as well', async () => {
  useMinds(MIND_WASM);
  const late = async (body?: string) => flights((await play(4, body, { late: true })).database);
  const plain = new Map((await late()).map(({ key, place }) => [key, place]));
  const moved = (await late(after('blank', travelled))).filter(
    ({ key, place }) => plain.has(key) && plain.get(key) !== place,
  );
  assert.deepEqual([...new Set(moved.map(({ hour }) => hour))].sort(), [1, 2, 3]);
});

test('minds that know something send some elsewhere, every Worker the same, and are on no record', async () => {
  useMinds(undefined);
  const plain = await play(4);
  useMinds(MIND_WASM);
  const body = after('blank', travelled);
  const [one, two] = [await play(4, body), await play(4, body)];
  assert.ok(same(one.days, two.days) && one.days[0] === plain.days[0] && one.days[3] !== plain.days[3]);
  assert.ok(!one.days.some((day) => day.includes(body.slice(0, 40)) || /b\.[0-9a-z.-]{60}/.test(day)));
});
