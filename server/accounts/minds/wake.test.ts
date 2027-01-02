import assert from 'node:assert/strict';
import { test } from 'node:test';
import { ROOM_WASM } from '../../../shared/rooms/roomWasmForTests.ts';
import { ACTS, CUES, planetCue } from '../../../shared/minds/cues.ts';
import { minds, useMinds } from '../../../shared/minds/door.ts';
import { MINDS } from '../../../shared/minds/mindForTests.ts';
import { type Nature, natureText } from '../../../shared/minds/natures.ts';
import { about, commanderNumber, playerNumber, whose } from '../../../shared/minds/people.ts';
import { PILOT_LIMIT } from '../../../shared/commanders.ts';
import { baseline } from '../commandTemper.ts';
import { HOUR } from '../limits.ts';
import { after, away, DAWN, fleet, inside, PLACE } from './mindsForTests.ts';
import { natureOf } from './natures.ts';
import { wake } from './wake.ts';

const ada = playerNumber('Ada');
const timeOf = (hour: number) => hour * HOUR;
/** What somebody makes of a mission on which whoever has pad 0 came for the fallen, over and over. */
const cameBack = (text: string, party: { seats: (number | null)[]; gone: (number | null)[] }, came = 1) =>
  after(
    inside(text, (mind) => mind.sent(party)),
    (mind) => {
      for (let turn = 0; turn < 9; turn++) mind.learn(turn, ACTS.COMES, [0, came, 0], [CUES.WHO]);
    },
  );
const counts = (text: string, who: number) => inside(text, (mind) => mind.expect(ACTS.COMES, [about(who)]).came[1]);
const people = (text: string) => inside(text, (mind) => new Set(mind.links().map(({ cue }) => whose(cue))));
const nightsOf = (text: string) => inside(text, (mind) => mind.scenes()[0]!.nights);

test('with no minds given there are none, and the database is asked nothing', async () => {
  const { database } = fleet();
  useMinds(undefined);
  assert.equal((await wake(database, ['p1'], timeOf(DAWN))).size, 0);
  assert.equal(database.trips.length, 0);
});

test('everybody is somebody of their own for good, and nobody is born unlike what a body can be', () => {
  const natures = Array.from({ length: PILOT_LIMIT }, (_one, index) => natureOf(index));
  const range = (trait: (nature: (typeof natures)[number]) => number) => {
    const all = natures.map(trait);
    return [Math.min(...all), Math.max(...all)].map((end) => Math.round(end * 1000) / 1000);
  };
  const within = ([low, high]: number[], least: number, most: number) => {
    assert.ok(low! >= least && high! <= most, [low, high].join());
    assert.ok(high! - low! > (most - least) * 0.8, 'and they differ: ' + [low, high].join());
  };
  within(
    range(({ needs }) => needs[0]),
    -1.4,
    -0.7,
  );
  within(
    range(({ needs }) => needs[2]),
    0.4,
    1,
  );
  within(
    range(({ wonder }) => wonder),
    0.15,
    0.5,
  );
  within(
    range(({ sight }) => sight),
    0.6,
    0.8,
  );
  for (const nature of natures)
    assert.ok(
      MINDS.open('born', nature, () => true),
      natureText(nature),
    );
  assert.ok(new Set(natures.map(natureText)).size > PILOT_LIMIT * 0.9);
  // And which way: the daring fear less, the loyal care more for their own, the driven look further afield and stick
  // less to what they know, and the warm look further ahead.
  for (const [trait, partOf, more] of [
    ['nerve', ({ needs }) => needs[0], true],
    ['loyalty', ({ needs }) => needs[2], true],
    ['drive', ({ wonder }) => wonder, true],
    ['drive', ({ habit }) => habit, false],
    ['warmth', ({ sight }) => sight, true],
  ] as [keyof ReturnType<typeof baseline>, (nature: Nature) => number, boolean][]) {
    const order = natures.map((_one, index) => index).sort((a, b) => baseline(a)[trait] - baseline(b)[trait]);
    const [least, most] = [natures[order[0]!]!, natures[order.at(-1)!]!].map(partOf) as [number, number];
    assert.ok(more ? most > least : most < least, [trait, least, most].join());
  }
  const mean = natures.reduce((sum, { needs }) => sum + needs[0], 0) / natures.length;
  assert.ok(Math.abs(mean + 1) < 0.1, 'as a whole they are like anybody: ' + mean);
});

test('a newcomer is brought up by the peer they think most of, hears nothing of whom that one knows, and is not kept', async () => {
  const { database, watch, keep, rows, friends } = fleet();
  const taught = (gain: number) =>
    after('blank', (mind) => {
      for (let day = 0; day < 20; day++) mind.learn(day, ACTS.FLY, [0, gain, 0], [CUES.DEFENSE, about(ada)]);
    });
  friends(1, 2, 60);
  friends(1, 3, 90);
  await watch(DAWN);
  const gain = (text: string) => inside(text, (mind) => mind.expect(ACTS.FLY, [CUES.DEFENSE])).came[1];
  const alone = gain((await wake(database, ['p1'], timeOf(DAWN))).get('p1')!.text);
  await keep('p2', taught(-1), DAWN);
  await keep('p3', taught(1), DAWN);
  const before = database.trips.length;
  const [one] = [...(await wake(database, ['p1', 'p1', 'nobody'], timeOf(DAWN))).values()];
  assert.equal(database.trips.length - before, 2);
  assert.ok(gain(one!.text) > alone + 0.1, 'by p3, and not by p2');
  assert.deepEqual([...people(one!.text)], [null]);
  // Of a friend the turn has had no room for so far there is a row, and nothing in it to hear.
  friends(1, 4, 95);
  await watch(DAWN);
  await keep('p4', 'born', DAWN);
  assert.deepEqual((await wake(database, ['p1'], timeOf(DAWN))).get('p1'), one);
  await database.prepare("DELETE FROM command_minds WHERE who='p4'").run();
  assert.equal(
    inside(one!.text, (mind) => mind.scenes().length),
    0,
    'a lesson is no memory',
  );
  assert.deepEqual(one, (await wake(database, ['p1'], timeOf(DAWN))).get('p1'), 'the same every time');
  assert.deepEqual(
    (await rows()).map(({ who }) => who),
    ['p2', 'p3', 'war'],
  );
  assert.deepEqual(one!.nature, natureOf(1));
});

test('one with no friends yet is brought up by their Union', async () => {
  const { database, records, watch, keep } = fleet();
  records[1]!.union = 'KEEN';
  await watch(DAWN);
  const way = after('blank', (mind) => {
    for (let day = 0; day < 20; day++) mind.learn(day, ACTS.FLY, [0, 1, 0], [CUES.DEFENSE]);
  });
  const gain = async () =>
    inside((await wake(database, ['p1'], timeOf(DAWN))).get('p1')!.text, (mind) =>
      mind.expect(ACTS.FLY, [CUES.DEFENSE]),
    ).came[1];
  const alone = await gain();
  await keep('uKEENER.7', way, DAWN);
  assert.equal(await gain(), alone, 'a name that only begins the same is another Union');
  await keep('uKEEN.7', way, DAWN);
  assert.ok((await gain()) > alone + 0.1);
});

test('they come home from every mission with what they made of who was there, and learn the flight as a whole', async () => {
  const { database, watch, keep, cameHome } = fleet();
  const party = { seats: [ada, commanderNumber('p7'), 9, null], gone: [null, null] };
  const mind = after('blank', (mind) => mind.learn(1, ACTS.COMES, [0, 0, 0], [about(4)]));
  await watch(DAWN);
  await keep('p7', mind, DAWN);
  const team = [away(0, { status: 'left' }), away(2), away(3, { status: 'carried' })];
  await cameHome(
    'p7',
    'first',
    timeOf(DAWN + 2),
    { mind: cameBack(mind, party), party, hour: DAWN + 1, foe: 91 },
    team,
  );
  await cameHome('p7', 'plain', timeOf(DAWN + 2));
  const before = database.trips.length;
  const home = (await wake(database, ['p7'], timeOf(DAWN + 3))).get('p7')!;
  assert.equal(database.trips.length - before, 1);
  assert.deepEqual(
    [home.hour, home.through, home.flights.length],
    [DAWN + 3, 2, 1],
    'a report with no mind is over too',
  );
  assert.ok(counts(home.text, ada) > 0.8, 'who has a seat there has their own name here');
  const [flight] = home.flights;
  assert.deepEqual(
    { ...flight, own: undefined },
    {
      ...{ id: 'first', at: timeOf(DAWN + 2), real: true, won: true, own: undefined, foe: 91 },
      ...{ region: PLACE, order: 'Defense', level: 3 },
      others: [
        { who: ada, fate: 'left' },
        { who: 9, fate: 'fit' },
        // Nobody knew them, and that they were carried out is known all the same.
        { who: null, fate: flight!.others[2]!.fate },
      ],
    },
  );
  assert.notEqual(flight!.others[2]!.fate, 'fit');
  const scene = inside(home.text, (mind) => mind.scenes().find(({ act }) => act === ACTS.FLY));
  assert.deepEqual(scene?.came, [0, 1, -1], 'two of them came to harm');
  assert.equal(scene.when, DAWN + 2);
  const cues = [planetCue(PLACE), CUES.DEFENSE, CUES.LEVEL + 3, CUES.HARD, 91, about(ada), about(9)];
  assert.deepEqual([...scene.cues].sort(), cues.sort());
});

test('nights are slept by the day, once each, and no more than seven at a time', async () => {
  const { database, watch, keep, cameHome } = fleet();
  const mind = after('blank', (mind) => mind.learn(1, ACTS.FLY, [1, 0, 0], [CUES.DEFENSE]));
  await watch(DAWN);
  await keep('p1', mind, DAWN - 1);
  await keep('p2', mind, DAWN);
  await keep('p3', mind, DAWN - 30 * 24);
  const slept = async (pilot: string, hour: number) =>
    nightsOf((await wake(database, [pilot], timeOf(hour))).get(pilot)!.text);
  assert.deepEqual(
    [await slept('p1', DAWN - 1), await slept('p1', DAWN), await slept('p2', DAWN + 23), await slept('p3', DAWN)],
    [0, 1, 0, 7],
  );
  // Two nights before they went down and one since: the night they slept before the mission is not slept again.
  const party = { seats: [ada, null, null, null], gone: [null, null] };
  const rested = (await wake(database, ['p2'], timeOf(DAWN + 48))).get('p2')!;
  assert.equal(nightsOf(rested.text), 2);
  await cameHome('p2', 'late', timeOf(DAWN + 49), { mind: cameBack(rested.text, party), party, hour: DAWN + 48 });
  assert.equal(await slept('p2', DAWN + 72), 1, 'their freshest memory is of that flight');
  const home = (await wake(database, ['p2'], timeOf(DAWN + 72))).get('p2')!.text;
  assert.ok(inside(home, (one) => one.scenes()).some(({ when, nights }) => when === 1 && nights === 3));
});

test('somebody who is to be forgotten is forgotten whole, and a mission from before does not bring them back', async () => {
  const { database, watch, keep, cameHome, forgotten, met } = fleet();
  const party = { seats: [ada, 9, null, null], gone: [null, null] };
  const knows = after('blank', (mind) => {
    for (const who of [ada, 9]) mind.learn(1, ACTS.COMES, [0, 1, 0], [about(who)]);
  });
  await watch(DAWN);
  await keep('p1', knows, DAWN);
  await keep('p2', knows, DAWN);
  const ask = (who: string, person: string, when: number) =>
    database.prepare('INSERT OR REPLACE INTO command_forgotten VALUES (?1,?2,?3)').bind(who, person, when).run();
  const known = async (pilot: string) => [
    ...people((await wake(database, [pilot], timeOf(DAWN + 5))).get(pilot)!.text),
  ];
  await cameHome('p1', 'then', timeOf(DAWN + 2), { mind: cameBack(knows, party), party, hour: DAWN + 1 });
  assert.ok((await known('p1')).includes(ada));
  await ask('p1', String(ada), timeOf(DAWN + 1) + 5);
  assert.deepEqual((await known('p1')).sort(), [9, null], 'by who was asked');
  assert.ok((await known('p2')).includes(ada), 'and by nobody else');
  const flight = (await wake(database, ['p1'], timeOf(DAWN + 5))).get('p1')!.flights[0]!;
  assert.deepEqual(
    flight.others.map(({ who }) => who),
    [null],
    'nobody knows any more who that was',
  );
  await cameHome('p1', 'since', timeOf(DAWN + 4), { mind: cameBack(knows, party), party, hour: DAWN + 3 });
  assert.ok((await known('p1')).includes(ada), 'they met again after that');
  await met('Ada', ['p1', 'p2']);
  await database.prepare("DELETE FROM accounts WHERE id='Ada'").run();
  for (const who of ['p1', 'p2'])
    assert.ok((await forgotten()).some((one) => one.who === who && one.person === 'Ada' && !one.at));
  for (const pilot of ['p1', 'p2']) assert.ok(!(await known(pilot)).includes(ada), 'a deleted account is gone for all');
});

test('a mind nobody can read is born again alone, and a door that does not open takes nobody for one', async (context) => {
  const { database, watch, keep } = fleet();
  const mind = after('blank', (mind) => mind.learn(1, ACTS.FLY, [0, 1, 0], [about(ada)]));
  await watch(DAWN);
  await keep('p1', mind.slice(0, -4), DAWN);
  await keep('p2', mind, DAWN);
  const log = context.mock.method(console, 'error', () => undefined);
  const awake = await wake(database, ['p1', 'p2'], timeOf(DAWN));
  assert.deepEqual(
    [...people(awake.get('p1')!.text)].filter((who) => who !== null),
    [],
  );
  assert.ok(people(awake.get('p2')!.text).has(ada));
  assert.deepEqual(
    log.mock.calls.map(({ arguments: said }) => said),
    [['Nobody can read the mind of p1, who is born again.']],
  );
  context.mock.method(minds()!, 'open', () => assert.fail('mind.wasm opens for nobody'));
  await assert.rejects(wake(database, ['p1', 'p2'], timeOf(DAWN)), /opens for nobody/);
  useMinds(ROOM_WASM);
  await assert.rejects(wake(database, ['p1', 'p2'], timeOf(DAWN)), /not the mind's door/);
  assert.equal(log.mock.callCount(), 1, 'nobody was taken to have lost their mind');
});
