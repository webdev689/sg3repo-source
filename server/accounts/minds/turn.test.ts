import assert from 'node:assert/strict';
import { test } from 'node:test';
import { validPilot } from '../../../shared/commanders.ts';
import { now } from '../../../shared/crew/crewForTests.ts';
import { ROOM_WASM } from '../../../shared/rooms/roomWasmForTests.ts';
import { ACTS, attackerCue, CUES, planetCue } from '../../../shared/minds/cues.ts';
import { useMinds } from '../../../shared/minds/door.ts';
import { LIVE } from '../../../shared/minds/live.ts';
import { MIND_WASM } from '../../../shared/minds/mindForTests.ts';
import { about, missing, playerNumber, whose } from '../../../shared/minds/people.ts';
import type { War } from '../../../shared/war/war.ts';
import { foundryOf } from '../commandNames.ts';
import { introduce, population } from '../commandPopulation.ts';
import type { Db, Statement } from '../database.ts';
import { HOUR } from '../limits.ts';
import { sqliteForTests } from '../sqliteForTests.ts';
import { theWar } from '../war.ts';
import { after, DAWN, fleet, inside, PLACE } from './mindsForTests.ts';
import { mindsTurn, MOST_AWAKE, type WarNote } from './turn.ts';
import { wake } from './wake.ts';

const ada = playerNumber('Ada');
const timeOf = (hour: number) => hour * HOUR;
const flights = (text: string) => inside(text, (mind) => mind.times(ACTS.FLY));
const cues = (text: string) => inside(text, (mind) => new Set(mind.links().map(({ cue }) => cue)));
const people = (text: string) => new Set([...cues(text)].map(whose));

/** What `pilot` is sent down with now, and what they come home with having seen whoever has pad 0 come for the fallen
 *  nine times over. */
async function mission(database: Db, pilot: string, hour: number, seats: (number | null)[] = [ada, null, null, null]) {
  const party = { seats, gone: [null, null] };
  const home = (await wake(database, [pilot], timeOf(hour))).get(pilot)!.text;
  const mind = after(
    inside(home, (mind) => mind.sent(party)),
    (mind) => {
      for (let time = 0; time < 9; time++) mind.learn(time, ACTS.COMES, [0, 1, 0], [CUES.WHO]);
    },
  );
  return { mind, party, hour };
}

test('a life goes on from turn to turn: flights of the watch, a mission with a player, and what a friend is told', async () => {
  const { database, watch, flew, cameHome, friends, row, rows } = fleet();
  friends(1, 8);
  await flew(DAWN, [1, 2]);
  await flew(DAWN, [3], false, 'left');
  await watch(DAWN);
  assert.equal(await mindsTurn(database, timeOf(DAWN)), true);
  assert.deepEqual(
    (await rows()).map(({ who, hour }) => [who, hour]),
    ['p1', 'p2', 'p3', 'war'].map((who) => [who, DAWN]),
    'nobody is woken who did nothing',
  );
  const one = (await row('p1'))!;
  assert.equal(flights(one.body), 1);
  assert.ok(cues(one.body).has(about(2)) && cues((await row('p2'))!.body).has(about(1)));
  const left = inside((await row('p3'))!.body, (mind) => mind.scenes()[0])!;
  assert.deepEqual([left.came, left.when], [[1.5, 0, 0], DAWN]);

  // The same turn again, by a Worker that was late or asked twice.
  const before = await rows();
  assert.equal(await mindsTurn(database, timeOf(DAWN) + 1000), false);
  assert.deepEqual(await rows(), before);

  const lived = await mission(database, 'p1', DAWN + 1);
  await cameHome('p1', 'with-ada', timeOf(DAWN + 1) + 9, lived);
  await flew(DAWN + 2, [2, 4]);
  await watch(DAWN + 2);
  assert.equal(await mindsTurn(database, timeOf(DAWN + 2)), true, 'an hour nobody turned is made up for');
  const home = (await row('p1'))!;
  assert.deepEqual([home.through, flights(home.body)], [1, 2]);
  assert.ok(people(home.body).has(ada));
  // Their friend has heard what whoever goes down is worth, from nobody they know, and remembers none of it.
  const friend = (await row('p8'))!.body;
  assert.ok(!people(friend).has(ada) && !people(friend).has(2));
  const [told, own] = [friend, home.body].map((text) =>
    inside(text, (mind) => mind.links().find(({ act, cue }) => act === ACTS.COMES && cue === 0)?.came[1] ?? 0),
  );
  assert.ok(own! > 0.1 && told! > 0 && told! < own!, [told, own].join());
  assert.equal(
    inside(friend, (mind) => mind.scenes().length),
    0,
  );
  assert.equal(flights(friend), 0, 'a friend’s flight is not their own');
  assert.equal(flights((await row('p2'))!.body), 2);

  await watch(DAWN + 3);
  const then = await rows();
  assert.equal(await mindsTurn(database, timeOf(DAWN + 3)), true);
  const unlike = (await rows()).filter(({ body }, index) => body !== then[index]!.body);
  assert.deepEqual(unlike, [], 'a quiet hour changes nobody');
});

test('they tell the friend they think most of, and nobody else', async () => {
  const { database, watch, keep, cameHome, friends, row, rows } = fleet();
  friends(1, 7, 90);
  friends(1, 8, 40);
  for (const who of ['p7', 'p8']) await keep(who, 'blank', DAWN);
  await watch(DAWN + 1);
  await cameHome('p1', 'with-ada', timeOf(DAWN) + 9, await mission(database, 'p1', DAWN));
  await mindsTurn(database, timeOf(DAWN + 1));
  assert.deepEqual(
    (await rows()).map(({ who, hour }) => [who, hour - DAWN]),
    [
      ['p1', 1],
      ['p7', 1],
      ['p8', 0],
      ['war', 1],
    ],
  );
  assert.ok(inside((await row('p7'))!.body, (mind) => mind.expect(ACTS.COMES, [])).came[1] > 0);
});

test('of a flight whose level nobody kept, only whether it was hard is known, by the battle of that hour', async () => {
  const { database, records, watch, flew, row } = fleet();
  await watch(DAWN - 1);
  type Battle = NonNullable<(typeof records)[number]['temper']>['field'];
  const battle = (hour: number, flags: number): NonNullable<Battle>['past'][number] => [
    ...([hour, 'Cold Harbor', 'Defense', -1, flags, 1] as const),
  ];
  for (const [pilot, past] of [
    [1, [battle(DAWN, 512)]],
    [2, [battle(DAWN, 0), battle(DAWN - 1, 512)]],
  ] as [number, ReturnType<typeof battle>[]][]) {
    const record = records[pilot]!;
    record.temper!.field = { fear: 0, care: 0, confidence: 50, practice: 0, hour: DAWN, bonds: [], past };
    record.campaign = { ...record.campaign!, last: [DAWN - 1, PLACE, true, pilot, 1, 4] };
    await flew(DAWN, [pilot]);
  }
  await watch(DAWN);
  await mindsTurn(database, timeOf(DAWN));
  const knows = async (pilot: string) => {
    const all = cues((await row(pilot))!.body);
    return [all.has(CUES.HARD), [0, 1, 2, 3, 4].some((level) => all.has(CUES.LEVEL + level))];
  };
  assert.deepEqual(
    [await knows('p1'), await knows('p2')],
    [
      [true, false],
      [false, false],
    ],
  );
});

test('whoever is on a mission is left alone, and their turn comes when they are back', async () => {
  const { database, watch, flew, cameHome, friends, row } = fleet();
  friends(1, 2);
  await flew(DAWN, [1, 2]);
  await watch(DAWN);
  await mindsTurn(database, timeOf(DAWN));
  const down = (await row('p2'))!;
  await flew(DAWN + 1, [1, 2]);
  await watch(DAWN + 1);
  const fly = database.prepare(
    "INSERT INTO command_flights(receipt,owner,pilots,until) VALUES ('r','Ben','[\"p2\"]',?1)",
  );
  await fly.bind(timeOf(DAWN + 3)).run();
  const gone = await mission(database, 'p2', DAWN + 1);
  const other = await mission(database, 'p1', DAWN + 1);
  await cameHome('p1', 'home', timeOf(DAWN + 1) + 5, other);
  assert.equal(await mindsTurn(database, timeOf(DAWN + 1) + 10), true);
  assert.deepEqual(await row('p2'), down, 'not even a lesson');
  assert.equal(flights((await row('p1'))!.body), 3);
  await cameHome('p2', 'late', timeOf(DAWN + 2), gone);
  await flew(DAWN + 3, [1]);
  await watch(DAWN + 3);
  await mindsTurn(database, timeOf(DAWN + 3));
  const back = (await row('p2'))!;
  assert.equal(flights(back.body), 3, 'the flight of the hour they left in, and the mission');
  const scenes = inside(back.body, (mind) => mind.scenes().filter(({ act }) => act === ACTS.FLY));
  assert.ok(
    scenes.every((scene) => scene.when !== DAWN + 1 || scene.cues.includes(about(1))),
    'and with whom',
  );
});

test('of two turns at once one is kept whole, and the other writes nothing', async () => {
  const { database, watch, flew, rows, forgotten } = fleet();
  await flew(DAWN, [1, 2]);
  await database.prepare("INSERT INTO command_forgotten(who,person) VALUES ('','Ada')").run();
  await watch(DAWN);
  let first: unknown;
  const slow: Db = {
    prepare: (sql) => database.prepare(sql),
    async batch<Found>(statements: Statement[]) {
      if (statements.some((one) => 'sql' in one && String(one.sql).startsWith('UPDATE command_minds'))) {
        assert.equal(await mindsTurn(database, timeOf(DAWN)), true);
        first = [await rows(), await forgotten()];
      }
      return database.batch<Found>(statements);
    },
  };
  assert.equal(await mindsTurn(slow, timeOf(DAWN) + 5), false);
  assert.deepEqual([await rows(), await forgotten()], first);
});

test('a broken door keeps nothing and the next turn does its work, and with no minds nothing is asked', async (context) => {
  const { database, watch, flew, keep, rows, row } = fleet();
  context.mock.method(console, 'error', () => undefined);
  await flew(DAWN, [1, 2]);
  await watch(DAWN);
  await keep('p2', 'b.nonsense', DAWN - 1);
  const before = await rows();
  useMinds(ROOM_WASM);
  await assert.rejects(mindsTurn(database, timeOf(DAWN)), /not the mind's door/);
  assert.deepEqual(await rows(), before);
  useMinds(undefined);
  const { length } = database.trips;
  assert.equal(await mindsTurn(database, timeOf(DAWN)), false);
  assert.equal(database.trips.length, length);
  useMinds(MIND_WASM);
  await watch(DAWN + 1);
  await mindsTurn(database, timeOf(DAWN + 1));
  assert.deepEqual([flights((await row('p2'))!.body), await row('p1')], [1, undefined], 'who has a mind has lived on');
});

test('a player whose account is gone is forgotten by all they met, those on a mission as they come back', async () => {
  const { database, watch, keep, flew, row, forgotten, cameHome, met } = fleet();
  const knows = after('blank', (mind) => {
    for (const who of [ada, 9]) mind.learn(1, ACTS.COMES, [0, 1, 0], [about(who)]);
  });
  for (const who of ['p1', 'p2', 'p3', 'war']) await keep(who, knows, DAWN - 1);
  await watch(DAWN);
  const fly = database.prepare(
    "INSERT INTO command_flights(receipt,owner,pilots,until) VALUES ('r','Ben','[\"p2\"]',?1)",
  );
  await fly.bind(timeOf(DAWN + 1)).run();
  const down = await mission(database, 'p2', DAWN);
  await met('Ada', ['p1', 'p2', 'p3']);
  await database.prepare("DELETE FROM accounts WHERE id='Ada'").run();
  await mindsTurn(database, timeOf(DAWN));
  for (const who of ['p1', 'p3']) assert.deepEqual([...people((await row(who))!.body)].sort(), [9, null]);
  assert.ok(people((await row('p2'))!.body).has(ada));
  assert.deepEqual(
    await forgotten(),
    ['p1', 'p2', 'p3'].map((who) => ({ who, person: String(ada), at: timeOf(DAWN) })),
  );
  await cameHome('p2', 'late', timeOf(DAWN), down);
  await flew(DAWN + 1, [4]);
  await watch(DAWN + 1);
  await mindsTurn(database, timeOf(DAWN + 1));
  assert.ok(!people((await row('p2'))!.body).has(ada), 'nor does their mission bring her back');
  await watch(DAWN + 9 * 24);
  await mindsTurn(database, timeOf(DAWN + 9 * 24));
  assert.deepEqual(await forgotten(), []);
});

test('a player not flown with for 180 days is forgotten by that commander alone', async () => {
  const { database, watch, keep, row, met } = fleet();
  const knows = after('blank', (mind) => mind.learn(1, ACTS.COMES, [0, 1, 0], [about(ada)]));
  for (const who of ['p1', 'p2']) await keep(who, knows, DAWN - 1);
  await met('Ada', ['p1'], timeOf(DAWN - 180 * 24));
  await met('Ada', ['p2'], timeOf(DAWN - 180 * 24 + 5));
  for (const hour of [DAWN, DAWN + 1]) {
    await watch(hour);
    await mindsTurn(database, timeOf(hour));
  }
  assert.ok(!people((await row('p1'))!.body).has(ada));
  assert.ok(people((await row('p2'))!.body).has(ada));
});

test('what came home of a mind is in no player’s own report, and in the shared one only until it is taken in', async () => {
  const { database, watch, keep, row, met, paid } = fleet();
  await keep('p1', 'blank', DAWN - 1);
  await watch(DAWN);
  const ben = playerNumber('Ben');
  await met('Ada', []);
  // Ben was not out with them for most of a year, and wanted no more of them while the three were still out.
  await met('Ben', ['p1'], timeOf(DAWN - 200 * 24));
  await database.prepare("UPDATE command_contacts SET bond='blocked',history=0").run();
  const both = await mission(database, 'p1', DAWN - 1, [ada, null, ben, null]);
  const life = { ...both, mind: after(both.mind, (mind) => mind.learn(9, ACTS.COMES, [0, 1, 0], [CUES.WHO + 2])) };
  const ended = timeOf(DAWN) - 5;
  for (const account of ['Ada', 'Ben']) await paid(account, 'p1', 'trip', ended, life);
  const reports = async () =>
    (await database.prepare('SELECT episode FROM command_actions').all<{ episode: string }>()).results
      .map(({ episode }) => episode)
      .join();
  const shared = async () =>
    JSON.parse((await database.prepare('SELECT result FROM command_sorties').first<{ result: string }>())!.result) as {
      region: string;
      payment: object;
    };
  assert.ok(!(await reports()).includes('"life"') && (await reports()).includes('"region"'));
  const before = await shared();
  assert.deepEqual(Object.keys(before.payment), ['sortie', 'life']);
  assert.ok(await mindsTurn(database, timeOf(DAWN)));
  const { life: gone, ...payment } = before.payment as { life: object };
  assert.ok(gone);
  assert.deepEqual(await shared(), { ...before, payment }, 'and nothing else is out of it');
  const knows = () => [ada, ben].map((who) => people(body).has(who));
  let { body } = (await row('p1'))!;
  assert.deepEqual(knows(), [true, true]);
  const { results } = await database.prepare('SELECT account_id,seen,history FROM command_contacts ORDER BY 1').all();
  assert.deepEqual(results, [
    { account_id: 'Ada', seen: ended, history: 1 },
    { account_id: 'Ben', seen: ended, history: 0 },
  ]);
  for (const hour of [DAWN + 180 * 24, DAWN + 180 * 24 + 1]) {
    await watch(hour);
    await mindsTurn(database, timeOf(hour));
  }
  ({ body } = (await row('p1'))!);
  assert.deepEqual(knows(), [false, false], 'whoever was blocked is forgotten in time as well');
});

/** Turns that come hour by hour, and the first one in more than a day. */
for (const [name, next] of [
  ['whoever leaves the service is missed by those who knew them, and leaves what they learned to a friend', 1],
  ['and so it is where nobody could turn the hour for a day', 30],
] as const)
  test(name, async () => {
    const { database, records, watch, keep, friends, row, rows } = fleet();
    await keep('war', 'born', DAWN - 1);
    const knows = (who: number) =>
      after('blank', (mind) => {
        for (let day = 0; day < 9; day++) mind.learn(day, ACTS.FLY, [0, 1, 0], [about(who), CUES.DEFENSE]);
      });
    friends(5, 6);
    await keep('p5', knows(6), DAWN - 1);
    await keep(
      'p6',
      after('blank', (mind) => mind.learn(1, 1, [1, 0, 0], [])),
      DAWN - 1,
    );
    await keep('p7', knows(5), DAWN - 1);
    await keep('p8', knows(9), DAWN - 1);
    records[5]!.retired = DAWN;
    const first = DAWN + next - 1;
    for (const hour of [first, first + 1]) {
      await watch(hour);
      await mindsTurn(database, timeOf(hour));
    }
    const held = cues((await row('p7'))!.body);
    assert.ok(held.has(missing(5)) && !held.has(about(5)));
    const gain = (text: string) => inside(text, (mind) => mind.expect(ACTS.FLY, [CUES.DEFENSE])).came[1];
    const learned = gain((await row('p6'))!.body);
    assert.ok(learned > 0.05 && !people((await row('p6'))!.body).has(6));
    assert.deepEqual(
      (await rows()).map(({ who, hour }) => [who, hour]),
      [
        ['p5', first],
        ['p6', first],
        ['p7', first],
        ['p8', DAWN - 1],
        ['war', first + 1],
      ],
      'and all of it once',
    );
  });

test('whoever leaves brings up the newest of their faction, once the owner lets careers end', async (context) => {
  context.after(() => {
    LIVE.ageing = false;
  });
  for (const ageing of [false, true]) {
    LIVE.ageing = ageing;
    const { database, records, watch, keep, row, rows } = fleet();
    introduce(records, DAWN - 24, DAWN);
    for (const record of records) record.order = 'Off duty';
    const ours = records.flatMap((_one, index) => (index > 499 && foundryOf(index) === foundryOf(5) ? [index] : []));
    const [flown, green] = ours as [number, number];
    for (const index of ours) records[index]!.sorties = index === green ? 0 : 9;
    await keep(
      'p5',
      after('blank', (mind) => {
        for (let day = 0; day < 9; day++) mind.learn(day, ACTS.FLY, [0, 1, 0], [about(flown), CUES.DEFENSE]);
      }),
      DAWN - 1,
    );
    records[5]!.retired = DAWN;
    await watch(DAWN);
    await mindsTurn(database, timeOf(DAWN));
    const heir = await row('p' + green);
    assert.equal(!!heir, ageing);
    assert.equal((await rows()).length, ageing ? 3 : 2, 'them, the galaxy and nobody else');
    if (!heir) continue;
    const links = inside(heir.body, (mind) => mind.links());
    assert.ok(links.find(({ act, cue }) => act === ACTS.FLY && cue === CUES.DEFENSE)!.came[1] > 0.1);
    assert.ok(!links.some(({ cue }) => whose(cue) !== null), 'and hears of nobody they knew');
    assert.equal(flights(heir.body), 0);
  }
});

test('they see whether a player flew what the two of them had agreed on, whatever they agree on next', async () => {
  const { database, watch, paid, row, met } = fleet();
  await watch(DAWN);
  const pilots = ['p1', 'p2', 'p3', 'p4'];
  await met('Ada', []);
  const since = timeOf(DAWN - 1);
  let lines = 0;
  /** What they say to each other on the radio, as it is kept. */
  async function agree(pilot: string, difficulty: string, when: number) {
    const line = 'line-' + lines++;
    await database
      .prepare(
        "INSERT INTO chat_lines(id,author_id,room,sent_at,words,folded) VALUES (?1,'Ada','here',?2,'Yes.','yes')",
      )
      .bind(line, when)
      .run();
    await database
      .prepare(
        `INSERT INTO command_radio(id,room,pilot,callsign,words,sent_at,source,cadence,context)
         VALUES (?1,'["attachment","Ada"]',?2,'Ash','Agreed.',?3,?1,?4,?5)`,
      )
      .bind(
        ...([line, pilot, when, lines] as const),
        JSON.stringify({ topic: 'plan', plan: { state: 'agreed', difficulty, condition: 'medic' } }),
      )
      .run();
  }
  for (const pilot of pilots) {
    await agree(pilot, 'Brutal', since);
    const life = await mission(database, pilot, DAWN - 1, [pilot === 'p3' ? null : ada, null, null, null]);
    // What they flew last is paid first, and the flight before it was the one they had agreed on.
    if (pilot === 'p4') await paid('Ada', pilot, 'another', since + 9, life, 0);
    await paid('Ada', pilot, 'trip', since + 5, life, pilot === 'p2' ? 0 : 3);
    await agree(pilot, 'Easy', since + 20);
  }
  await mindsTurn(database, timeOf(DAWN));
  const kept = await Promise.all(
    pilots.map(async (pilot) =>
      inside((await row(pilot))!.body, (mind) => [
        mind.times(ACTS.KEEPS),
        mind.expect(ACTS.KEEPS, [about(ada)]).came[1],
      ]),
    ),
  );
  assert.deepEqual(
    kept.map(([times]) => times),
    [1, 1, 0, 1],
    'and nothing where nobody knows who was there',
  );
  assert.ok(kept[0]![1]! > 0.5 && kept[1]![1]! < 0.1 && kept[3]![1]! > 0.5, kept.join());
});

test('a day nobody turned is made up for by several turns, whoever is furthest behind first, and nothing twice', async () => {
  const { database, records, watch, flew, keep, rows, row } = fleet();
  await keep('war', 'born', DAWN - 1);
  // Half of them have a mind already, and one is on a mission.
  for (let pilot = 0; pilot < records.length; pilot += 2)
    await keep('p' + pilot, 'blank', DAWN - (pilot < 100 ? 2 : 1));
  await database
    .prepare("INSERT INTO command_flights(receipt,owner,pilots,until) VALUES ('r','Ben','[\"p1\"]',?1)")
    .bind(timeOf(DAWN + 3))
    .run();
  for (let pilot = 0; pilot < records.length; pilot += 2) await flew(DAWN, [pilot, pilot + 1]);
  for (let pilot = 0; pilot < 100; pilot += 2) await flew(DAWN + 2, [pilot + 1, pilot]);
  const minds = async () => (await rows()).filter(({ who, body }) => who !== 'war' && body.startsWith('b.'));
  const upTo = async (hour: number) => (await minds()).filter((one) => one.hour === hour).length;
  await watch(DAWN + 2);
  assert.ok(await mindsTurn(database, timeOf(DAWN + 2)));
  assert.equal(await upTo(DAWN + 2), MOST_AWAKE);
  for (let pilot = 0; pilot < 100; pilot += 2)
    assert.equal((await row('p' + pilot))!.hour, DAWN + 2, 'whoever had lived least far');
  for (const [hour, left] of [
    [DAWN + 3, records.length - MOST_AWAKE],
    [DAWN + 4, 0],
  ] as const) {
    await watch(hour);
    await mindsTurn(database, timeOf(hour));
    assert.equal(await upTo(hour), left);
  }
  const all = await minds();
  assert.equal(all.length, records.length);
  for (const { who, body } of all) {
    const pilot = Number(who.slice(1));
    assert.equal(flights(body), pilot < 100 ? 2 : 1, who);
    assert.ok(cues(body).has(about(pilot ^ 1)), who + ' knows who flew with them');
  }
});

test('the whole watch of an hour is lived through, with whom and against whom', async () => {
  useMinds(MIND_WASM);
  const database = sqliteForTests();
  await theWar(database, now);
  await population(database, now);
  await mindsTurn(database, now);
  const stood = JSON.parse(
    (await database.prepare("SELECT note FROM command_minds WHERE who='war'").first<{ note: string }>())!.note,
  ) as WarNote;
  const later = now + 2 * HOUR;
  const records = await population(database, later);
  assert.equal(await mindsTurn(database, later), true);
  const { results } = await database
    .prepare('SELECT * FROM command_minds')
    .all<{ who: string; note: string; body: string }>();
  const war = JSON.parse((await database.prepare('SELECT body FROM war').first<{ body: string }>())!.body) as War;
  const fronts = (JSON.parse(results.find(({ who }) => who === 'war')!.note) as WarNote).fronts!;
  assert.deepEqual(
    Object.keys(fronts),
    war.fronts.map(({ region }) => region),
  );
  for (const { region, opened, bar } of war.fronts)
    assert.deepEqual(
      [fronts[region]!.opened, fronts[region]!.bar, fronts[region]!.foe],
      [opened, bar, attackerCue(war, region)],
    );
  const hour = now / HOUR;
  const flown = records.flatMap(({ acted }, index) => (acted >= hour ? ['p' + index] : []));
  assert.ok(flown.length > 30);
  assert.deepEqual(
    results
      .map(({ who }) => who)
      .filter(validPilot)
      .sort(),
    flown.sort(),
  );
  const all = results.filter(({ who }) => validPilot(who)).map(({ body }) => inside(body, (mind) => mind.links()));
  const share = (which: (cue: number) => boolean) =>
    all.filter((links) => links.some(({ act, cue }) => act === ACTS.FLY && which(cue))).length / all.length;
  assert.equal(
    share((cue) => cue >= CUES.PLANET && cue < CUES.PEOPLED),
    1,
  );
  assert.equal(
    share((cue) => cue >= CUES.ATTACKER && cue < CUES.PLANET),
    1,
  );
  assert.ok(share((cue) => whose(cue) !== null) > 0.1);
  // Whoever has flown once remembers what that flight was: where, what for, how hard and who had come.
  const KIND = { Defense: CUES.DEFENSE, Conquest: CUES.CONQUEST, Expedition: CUES.EXPEDITION };
  const [levels, foes] = [new Set<number>(), new Set<number>()];
  let told = 0;
  for (const { who, body } of results.filter(({ who }) => validPilot(who) && flown.includes(who))) {
    const { front, order, campaign, acted } = records[Number(who.slice(1))]!;
    // A career says where they are only for the hour they are out.
    if (flights(body) !== 1 || acted * HOUR !== later) continue;
    // Whoever flew alone has no record of how hard it was, and only the battle says something of it.
    const level = campaign?.last?.[0] === acted ? campaign.last[5] : undefined;
    const foe = stood.fronts![front]?.foe ?? attackerCue(war, front);
    if (level !== undefined) levels.add(level);
    foes.add(foe!);
    const all = inside(body, (mind) => mind.scenes()).filter(({ act }) => act === ACTS.FLY);
    assert.ok(all.length <= 1);
    // They may have thought nothing of it.
    if (!all.length) continue;
    told++;
    const known = all[0]!.cues.filter((cue) => whose(cue) === null && (level !== undefined || cue !== CUES.HARD));
    const hard = level === undefined ? [] : [CUES.LEVEL + level, ...(level >= 3 ? [CUES.HARD] : [])];
    const right = [planetCue(front), KIND[order as keyof typeof KIND], foe, ...hard].filter((cue) => cue !== undefined);
    assert.deepEqual([...known].sort(), right.sort(), who);
  }
  assert.ok(told > 9 && levels.size > 1 && foes.size > 1, [told, ...levels, ...foes].join());
});
