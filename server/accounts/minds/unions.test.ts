import assert from 'node:assert/strict';
import { test } from 'node:test';
import { ACTS, CUES, planetCue } from '../../../shared/minds/cues.ts';
import { PILOT_LIMIT } from '../../../shared/commanders.ts';
import { about, playerNumber, whose } from '../../../shared/minds/people.ts';
import { advance as decide } from '../../../shared/union/pilots.ts';
import { createRegistry, type House, register as enlist } from '../../../shared/union/state.ts';
import { begin } from '../../../shared/war/war.ts';
import type { Council } from '../commandPolitics.ts';
import type { Db, Statement } from '../database.ts';
import { HOUR } from '../limits.ts';
import { enroll } from '../unionWatch.ts';
import { after, DAWN, fleet, inside, PLACE } from './mindsForTests.ts';
import { unionKey } from './store.ts';
import { mindsTurn } from './turn.ts';
import { unionNumber, type UnionNote } from './unions.ts';
import { wake } from './wake.ts';

const timeOf = (hour: number) => hour * HOUR;
const numberOf = (pilot: string) => Number(pilot.slice(1));
const ada = playerNumber('Ada');

/** The public register as it opens, with the commanders' own Unions in it. */
async function unions() {
  const all = fleet();
  const { database, records } = all;
  const day = DAWN / 24;
  const state = createRegistry(day - 1);
  enroll(state, records);
  decide(state, day, true);
  enroll(state, records);
  await database.prepare("INSERT INTO union_pages(page,body) VALUES (0,'{}')").run();
  await database.prepare('UPDATE union_clock SET enabled=1,revision=1').run();
  const open = () => database.prepare('UPDATE union_pages SET body=?1').bind(JSON.stringify(state)).run();
  await open();
  const [ours, theirs] = Object.values(state.unions).filter(({ ids }) => ids.length > 4) as [House, House];
  const body = async (house: House) => (await all.row(unionKey(house)))!.body;
  return { ...all, state, open, ours, theirs, body };
}

/** Where a Union's board stands. */
const board = (leader: number, over: Partial<Council>): Council => ({
  ...{ watch: DAWN, leader, elected: DAWN, rival: '', prestige: 0, campaigns: 0, accepting: 0, reopen: 0, recruits: 0 },
  ...{ departures: 0, disputes: 0, successions: 0, offensives: 0, deployments: 0, coordinated: 0, victories: 0 },
  ...{ target: '', opened: 0, until: 0, review: DAWN + 99, dissent: 0 },
  ...over,
});

test('a Union feels every flight of its people once, whoever tells it, and how those with another Union go', async () => {
  const { database, watch, flew, keep, ours, theirs, body, row } = await unions();
  const [one, two, three] = ours.ids.map(numberOf).sort((a, b) => a - b) as [number, number, number];
  const guest = numberOf(theirs.ids[0]!);
  await flew(DAWN, [two, one, guest]);
  await flew(DAWN, [three, two], false, 'left');
  // The second flight goes untold for now: whoever would tell it is on a mission.
  await keep('p' + two, 'born', DAWN - 1);
  const fly = database.prepare('INSERT INTO command_flights(receipt,owner,pilots,until) VALUES (?1,?2,?3,?4)');
  await fly.bind('r', 'Ben', JSON.stringify(['p' + two]), timeOf(DAWN) + 1).run();
  await watch(DAWN);
  assert.equal(await mindsTurn(database, timeOf(DAWN)), true);
  const felt = (text: string, act: number = ACTS.FLY) =>
    inside(text, (mind) =>
      mind
        .scenes()
        .filter((scene) => scene.act === act)
        .map(({ came, cues }) => [came, cues]),
    );
  const where = [planetCue(PLACE), CUES.DEFENSE];
  assert.deepEqual(felt(await body(ours)), [[[0, 1, 0], where]]);
  assert.deepEqual(felt(await body(ours), ACTS.AIDS), [[[0, 1, 0], [about(unionNumber(theirs))]]]);
  assert.deepEqual(felt(await body(theirs), ACTS.AIDS), [[[0, 1, 0], [about(unionNumber(ours))]]]);

  await watch(DAWN + 1);
  await mindsTurn(database, timeOf(DAWN + 1));
  const text = await body(ours);
  assert.deepEqual(
    felt(text).map(([came]) => came),
    [
      [0, 1, 0],
      [1.5, 0, -1],
    ],
    'both of its own who were left behind, what that is to each of them, and nothing twice',
  );
  assert.equal(
    inside(text, (mind) => mind.times(ACTS.FLY)),
    2,
  );
  // It knows other Unions, and nobody by name.
  const people = new Set(inside(text, (mind) => mind.links().map(({ cue }) => whose(cue))));
  assert.deepEqual([...people].sort(), [null, unionNumber(theirs)].sort());
  assert.ok(unionNumber(theirs) >= PILOT_LIMIT);
  assert.deepEqual([(await row(unionKey(ours)))!.hour, (await row(unionKey(theirs)))!.hour], [DAWN + 1, DAWN]);
  const nights = (text: string) => inside(text, (mind) => mind.scenes().map((scene) => scene.nights));
  assert.ok(nights(text).every((slept) => slept === 0));
  await flew(DAWN + 24, [one]);
  await watch(DAWN + 24);
  await mindsTurn(database, timeOf(DAWN + 24));
  assert.deepEqual([...new Set(nights(await body(ours)))].sort(), [0, 1], 'it slept before it heard of the next');
});

test('a Union talks nobody out of the fear of where its people die', async () => {
  const { database, watch, flew, cameHome, ours } = await unions();
  const [one, two] = ours.ids.map(numberOf) as [number, number];
  for (let hour = DAWN; hour < DAWN + 12; hour++) {
    await flew(hour, [one, two], !!(hour % 2), hour % 2 ? 'standing' : 'left');
    await watch(hour);
    await mindsTurn(database, timeOf(hour));
  }
  const pilot = 'p' + one;
  const home = (await wake(database, [pilot], timeOf(DAWN + 12))).get(pilot)!.text;
  const party = { seats: [ada, null, null, null], gone: [null, null] };
  const mind = inside(home, (own) => own.sent(party));
  await cameHome(pilot, 'with-ada', timeOf(DAWN + 12) - 9, { mind, party, hour: DAWN + 11 });
  const fears = (text: string) => inside(text, (own) => own.expect(ACTS.FLY, [planetCue(PLACE), CUES.DEFENSE]).came[0]);
  const before = fears((await wake(database, [pilot], timeOf(DAWN + 12))).get(pilot)!.text);
  await watch(DAWN + 12);
  await mindsTurn(database, timeOf(DAWN + 12));
  const row = await database
    .prepare('SELECT body FROM command_minds WHERE who=?1')
    .bind(pilot)
    .first<{ body: string }>();
  assert.ok(before > 0.3 && fears(row!.body) > before * 0.97, [before, fears(row!.body)].join());
});

test('a Union learns what came of a rally once it is over, and one that a player leads calls none', async () => {
  const { database, records, state, open, watch, ours, theirs, row, flew } = await unions();
  const war = begin(DAWN - 3);
  const front = war.fronts.find(({ attacker }) => attacker === 'Lattice')!;
  await database.prepare('INSERT INTO war(id,version,body) VALUES (1,1,?1)').bind(JSON.stringify(war)).run();
  const leader = numberOf(ours.leader);
  const stands = async (hour: number, over: Partial<Council>) => {
    for (const house of [ours, theirs])
      records[numberOf(house.ids.find((id) => id.startsWith('p'))!)]!.society = {
        ...{ key: house.tag, at: hour, esteem: 50, habits: [0, 0, 0, 0, 0], focus: 'care', memories: [] },
        council: board(leader, { watch: hour, elected: hour, ...over }),
      };
    await watch(hour);
    assert.equal(await mindsTurn(database, timeOf(hour)), true);
    return JSON.parse((await row(unionKey(ours)))!.note) as UnionNote;
  };
  const called = { offensives: 3, target: front.region, opened: front.opened, until: DAWN + 9 };
  assert.deepEqual(await stands(DAWN, { offensives: 2, deployments: 5, victories: 5 }), { calls: 2, sent: 5, won: 5 });
  const cues = [planetCue(front.region), CUES.DEFENSE, CUES.ATTACKER];
  assert.deepEqual((await stands(DAWN + 1, { ...called, deployments: 7, victories: 6 })).rally, {
    ...{ calls: 3, sent: 5, won: 5, cues },
  });
  assert.ok((await stands(DAWN + 2, { ...called, deployments: 9, victories: 6 })).rally);
  // A player takes the chair of the other, which goes on feeling what its people do.
  const anna = enlist(state, { id: 'anna', name: 'Anna', foundry: theirs.foundry, ai: false, credits: 0 });
  Object.assign(anna, { tag: theirs.tag, rank: 'Leader' });
  theirs.ids.push('anna');
  theirs.leader = 'anna';
  await open();
  const first = theirs.ids.find((id) => id.startsWith('p'))!;
  await flew(DAWN + 3, [numberOf(first)]);
  const ended = { offensives: 3, deployments: 9, victories: 6 };
  records[numberOf(first)]!.society = undefined as never;
  const over = await (async () => {
    records[numberOf(ours.ids[0]!)]!.society!.council = board(leader, { watch: DAWN + 3, ...ended });
    await watch(DAWN + 3);
    await mindsTurn(database, timeOf(DAWN + 3));
    return (await row(unionKey(ours)))!;
  })();
  assert.deepEqual(JSON.parse(over.note), { calls: 3, sent: 9, won: 6 });
  const rallies = (text: string) =>
    inside(text, (mind) =>
      mind
        .scenes()
        .filter(({ act }) => act === ACTS.RALLY)
        .map(({ came, cues }) => [came, cues]),
    );
  assert.deepEqual(rallies(over.body), [[[0, 0.25, 0], cues]], 'one of the four who went there won');
  const led = (await row(unionKey(theirs)))!;
  assert.deepEqual([led.note, rallies(led.body), inside(led.body, (mind) => mind.times(ACTS.FLY))], ['{}', [], 1]);
});

/** What a Union and one of its people make of each other when that one comes home from a player with such a name. */
async function toldBy(reputation: number) {
  const { database, records, watch, keep, cameHome, ours, body, row } = await unions();
  const [pilot, other] = ours.ids as [string, string];
  records[numberOf(pilot)]!.temper!.reputation = reputation;
  const way = after('blank', (mind) => {
    for (let time = 0; time < 9; time++) mind.learn(time, ACTS.GUARD, [0, 1, 0], []);
  });
  await keep(unionKey(ours), way, DAWN - 1);
  await watch(DAWN);
  const party = { seats: [ada, null, numberOf(other), null], gone: [null, null] };
  const home = (await wake(database, [pilot], timeOf(DAWN))).get(pilot)!.text;
  const back = after(
    inside(home, (mind) => mind.sent(party)),
    (mind) => {
      for (let time = 0; time < 9; time++) mind.learn(time, ACTS.COMES, [0, 1, 0], [CUES.WHO]);
    },
  );
  await cameHome(pilot, 'with-ada', timeOf(DAWN) - 9, { mind: back, party, hour: DAWN - 1 });
  await mindsTurn(database, timeOf(DAWN));
  return { way, home, union: await body(ours), own: (await row(pilot))!.body };
}

test('whoever comes home from a player tells their Union, which tells them its own way, and neither says who', async () => {
  const gain = (text: string, act: number) => inside(text, (mind) => mind.expect(act, []).came[1]);
  const { way, home, union, own } = await toldBy(90);
  assert.ok(gain(union, ACTS.COMES) > 0.05 && gain(union, ACTS.COMES) < gain(own, ACTS.COMES));
  // They heard it, and are far from doing everything its way.
  const [before, heard, all] = [home, own, way].map((text) => gain(text, ACTS.GUARD)) as [number, number, number];
  assert.ok(heard > before && heard - before < (all - before) / 3, [before, heard, all].join());
  assert.ok(!inside(union, (mind) => mind.links()).some(({ cue }) => whose(cue) !== null));
  const less = gain((await toldBy(20)).union, ACTS.COMES);
  assert.ok(less > 0 && less < gain(union, ACTS.COMES) / 2, 'and who has no good name is believed less');
});

test('a Union nobody can read is born again alone, and one that is no more is gone with its mind', async (context) => {
  const { database, watch, flew, keep, rows, ours, theirs, open, body } = await unions();
  const said = context.mock.method(console, 'error', () => undefined);
  const before = after('blank', (mind) => mind.learn(1, ACTS.FLY, [0, 1, 0], []));
  await keep(unionKey(ours), 'b.nonsense', DAWN - 1);
  await keep(unionKey(theirs), before, DAWN - 1);
  await keep('uGONE.1', before, DAWN - 1);
  await flew(DAWN, [numberOf(ours.ids[0]!)]);
  await flew(DAWN, [numberOf(theirs.ids[0]!)]);
  await watch(DAWN);

  // Another turn gets there first: this one neither keeps nor deletes anything.
  let first: unknown;
  const slow: Db = {
    prepare: (sql) => database.prepare(sql),
    async batch<Found>(statements: Statement[]) {
      if (statements.some((one) => 'sql' in one && String(one.sql).startsWith('UPDATE command_minds'))) {
        await database.prepare("UPDATE command_minds SET stamp='another' WHERE who='war'").run();
        first = await rows();
      }
      return database.batch<Found>(statements);
    },
  };
  assert.equal(await mindsTurn(slow, timeOf(DAWN)), false);
  assert.deepEqual(await rows(), first);
  said.mock.resetCalls();
  assert.equal(await mindsTurn(database, timeOf(DAWN)), true);
  assert.equal(said.mock.callCount(), 1);
  const times = (text: string) => inside(text, (mind) => mind.times(ACTS.FLY));
  assert.deepEqual([times(await body(ours)), times(await body(theirs))], [1, 2]);
  const kept = (await rows()).map(({ who }) => who).filter((who) => who.startsWith('u'));
  assert.deepEqual(kept.sort(), [ours, theirs].map(unionKey).sort(), 'and nobody is woken who did nothing');
  // The same tag, founded anew, is another Union.
  ours.born += 1;
  await open();
  await watch(DAWN + 1);
  await mindsTurn(database, timeOf(DAWN + 1));
  assert.ok(!(await rows()).some(({ who }) => who === unionKey({ ...ours, born: ours.born - 1 })));
});
