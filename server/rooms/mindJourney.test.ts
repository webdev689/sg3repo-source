// A mind all the way round through the real accounts: down with a pilot they assign, home in the mission's pay, into
// the report that only its own commander's life is read from, through the minds' own turn and down again. What the
// mission made of it is written here by hand.

import assert from 'node:assert/strict';
import { test } from 'node:test';
import type { Watch } from '../../shared/commanders.ts';
import { now } from '../../shared/crew/crewForTests.ts';
import { ACTS, attackerCue, CUES, planetCue } from '../../shared/minds/cues.ts';
import { type Mind, useMinds } from '../../shared/minds/door.ts';
import type { Life } from '../../shared/minds/life.ts';
import { MIND_WASM, MINDS } from '../../shared/minds/mindForTests.ts';
import { natureText, PLAIN } from '../../shared/minds/natures.ts';
import { about, commanderNumber, PEOPLE, playerNumber } from '../../shared/minds/people.ts';
import { settled } from '../../shared/rooms/hostForTests.ts';
import { savedGame } from '../../shared/rooms/roomNames.ts';
import { accounts } from '../accounts/accountsForTests.ts';
import { muster, standDown } from '../accounts/commandFlights.ts';
import { population } from '../accounts/commandPopulation.ts';
import { pendingReceipts } from '../accounts/commandReturns.ts';
import { relief, watch } from '../accounts/commandWatch.ts';
import { pay } from '../accounts/earnings.ts';
import { HOUR } from '../accounts/limits.ts';
import { natureOf } from '../accounts/minds/natures.ts';
import { mindsTurn } from '../accounts/minds/turn.ts';
import { keepSave, loadSave } from '../accounts/saves.ts';
import { redeem } from '../accounts/tickets.ts';
import { FILES, HOLD, pads, WAR } from './missionForTests.ts';
import { MissionOrders } from './missionOrders.ts';

const LIFE: Life = {
  mind: MINDS.open('blank', PLAIN, (mind) => mind.learn(1, 3, [0, 1, 0], [7]))!.text,
  nature: natureText(PLAIN),
  hour: Math.floor(now / HOUR),
};
/** What they have come to think of whoever has the first seat: they nearly always come. */
const back = (times: number) =>
  MINDS.open(LIFE.mind, PLAIN, (mind) => {
    for (let time = 0; time < times; time++) mind.see(ACTS.COMES, [0, 1, 0], [CUES.WHO]);
  })!.text;

/** One mission with one AI commander, paid and told of: what each part of the accounts then holds. */
async function flown(change: (row: Record<string, unknown>, account: string) => void, mind = back(6)) {
  const { clock, named, ask, deps } = accounts();
  const { database } = deps;
  clock.now = now;
  const token = await named('Harrow');
  const { id } = (await ask('GET', '/v1/me', { token })).body['account'] as { id: string };
  const game = savedGame(0);
  assert.ok(await keepSave(database, id, game, JSON.stringify(FILES.ada), now, true));
  await database
    .prepare("INSERT INTO command_duty (pilot, owner, automatic, since, until) VALUES('p12',?1,0,?2,?3)")
    .bind(id, now, now + HOUR)
    .run();
  const crew = await relief(database, id, now);
  assert.equal(crew.length, 1);
  const room = pads({}, {}, undefined, undefined, [{ ...crew[0]!, life: LIFE } as (typeof crew)[0]]);
  const ada = await room.arrives('ada', { flight: HOLD, ready: true });
  room.pass(3.3);
  ada.lands();
  room.pass(1);
  Object.assign(room.over, { how: true, done: true, minds: [undefined, mind] });
  room.pass(0.5);
  const paid = structuredClone(room.paid[0]!) as unknown as Record<string, unknown>;
  const [row] = paid['reliefPay'] as Record<string, unknown>[];
  // The room's tests know a player by their name, and the accounts by their id.
  const life = row!['life'] as { party: { seats: (number | null)[] } } | undefined;
  if (life) life.party.seats[0] = playerNumber(id);
  (paid['sortie'] as { id: string }).id = 'm1';
  (row!['sortie'] as { id: string }).id = 'm1';
  change(row!, id);
  assert.ok(await pay(database, id, game, JSON.stringify(paid)), 'the mission is paid');
  const one = async <Row>(sql: string) => (await database.prepare(sql).first<Row>())!;
  const report = await one<{ result: string; seq: number }>('SELECT result, seq FROM command_sorties');
  const { episode } = await one<{ episode: string }>('SELECT episode FROM command_actions');
  const { arrivals } = await pendingReceipts(database, 0, report.seq, false);
  const page = JSON.stringify(await watch(database, id, now));
  const { body: earned } = await one<{ body: string }>('SELECT body FROM earnings');
  const [next] = await relief(database, id, now + 2);
  clock.now += HOUR;
  const careers = JSON.stringify(await population(database, clock.now));
  const { body: vessel } = await one<{ body: string }>("SELECT body FROM command_vessels WHERE pilot = 'p12'");
  const { payment } = JSON.parse(report.result) as { payment: Record<string, unknown> };
  const note = JSON.parse(episode) as { expects?: number };
  const log = { payment, note, arrivals, next, sent: room.paid[0]! };
  return { ...log, id, texts: { page, earned, careers, vessel } };
}

const logged = (calls: readonly { readonly arguments: readonly unknown[] }[]) =>
  calls.map((call) => call.arguments.map(String).join(' ')).join('\n');

test('what a mission made of a mind waits in its report, and is read by nobody but its own life', async (context) => {
  const errors = context.mock.method(console, 'error', () => undefined).mock;
  useMinds(MIND_WASM);
  context.after(() => useMinds(undefined));
  const mind = back(6);
  const lived = await flown(() => undefined);
  const { hour } = LIFE;
  const { foe } = lived.sent.reliefPay![0]!.life!;
  const party = { seats: [playerNumber(lived.id), 12, null, null], gone: [null, null] };
  assert.deepEqual(lived.payment['life'], { mind, party, hour, foe });
  assert.ok(lived.note.expects! > 80 && lived.note.expects! <= 100, String(lived.note.expects));
  assert.equal(lived.arrivals.length, 1);
  for (const [where, text] of Object.entries({ ...lived.texts, queue: lived.arrivals[0]!.result! }))
    assert.ok(!text.includes(mind) && !text.includes('"life":{"mind"') && !text.includes('"seats":['), where);
  // They know by their next mission what they saw on this one, and whom they saw.
  const { life: after } = lived.next!;
  const expects = MINDS.open(after!.mind, PLAIN, (own) => own.expect(ACTS.COMES, [about(playerNumber(lived.id))]))!;
  assert.ok(expects.said.came[1] > 0.5);
  assert.equal(after!.hour, hour);

  // Everything else is as it is for a commander who came home with no mind at all.
  const plain = await flown((row) => delete row['life']);
  assert.equal(plain.note.expects, undefined);
  const payment = { ...lived.payment };
  delete payment['life'];
  assert.deepEqual(payment, plain.payment);
  for (const part of ['careers', 'vessel'] as const) assert.equal(lived.texts[part], plain.texts[part], part);
  assert.ok(!logged(errors.calls).includes('p12'), 'and nothing is said of it in a log');
});

test('a life that is not whole never stops a payment', async (context) => {
  const errors = context.mock.method(console, 'error', () => undefined).mock;
  useMinds(MIND_WASM);
  context.after(() => useMinds(undefined));
  const plain = await flown((row) => delete row['life']);
  for (const spoil of [
    (row: Record<string, unknown>) => (row['life'] = 'b.0.'),
    (row: Record<string, unknown>) => ((row['life'] as Record<string, unknown>)['mind'] = 'b.' + '0.'.repeat(20_000)),
    (row: Record<string, unknown>) => ((row['life'] as Record<string, unknown>)['party'] = { seats: [1] }),
  ]) {
    const lived = await flown((row) => void spoil(row));
    assert.deepEqual(lived.payment, plain.payment);
    assert.equal(lived.note.expects, undefined);
  }
  // One that looks whole and that nobody can read is kept for its own life to find out. It tells nothing of anybody.
  const torn = await flown(() => undefined, 'b.9.9.9');
  assert.equal((torn.payment['life'] as { mind: string }).mind, 'b.9.9.9');
  assert.equal(torn.note.expects, undefined);
  assert.equal(torn.texts.careers, plain.texts.careers);
  assert.ok(torn.next, 'and they fly again');
  assert.ok(!logged(errors.calls).includes('p12'), 'and nothing is said of it in a log');
});

test('nobody is trusted for what was done in their place, or by a commander who saw nothing of it', async (context) => {
  useMinds(MIND_WASM);
  context.after(() => useMinds(undefined));
  const away = await flown((row) => {
    (row['life'] as { party: { seats: (number | null)[] } }).party.seats[0] = null;
  });
  assert.equal(away.note.expects, undefined);
  const unseen = await flown(() => undefined, LIFE.mind);
  assert.equal(unseen.note.expects, undefined);
  useMinds(undefined);
  const without = await flown((row, id) => {
    row['life'] = { mind: back(6), party: { seats: [playerNumber(id), 12, null, null], gone: [null, null] }, hour: 1 };
  });
  assert.ok(without.payment['life'], 'a room newer than the accounts loses nothing');
  assert.equal(without.note.expects, undefined, 'nor where the accounts were given no minds');
});

test('a commander goes down with their own mind, and without one where nobody can wake them', async (context) => {
  const errors = context.mock.method(console, 'error', () => undefined).mock;
  const { clock, named, ask, deps } = accounts();
  const { database } = deps;
  clock.now = now;
  const token = await named('Harrow');
  const { id } = (await ask('GET', '/v1/me', { token })).body['account'] as { id: string };
  await database
    .prepare("INSERT INTO command_duty (pilot, owner, automatic, since, until) VALUES('p12',?1,0,?2,?3)")
    .bind(id, now, now + HOUR)
    .run();
  const before = await relief(database, id, now);
  assert.ok(before.length === 1 && !('life' in before[0]!), 'where there are no minds nobody has one');
  useMinds(MIND_WASM);
  context.after(() => useMinds(undefined));
  const [{ life, ...rest }] = (await relief(database, id, now)) as [(typeof before)[0]];
  assert.deepEqual(Object.keys(life!).sort(), ['hour', 'mind', 'nature']);
  assert.equal(life!.nature, natureText(natureOf(12)));
  assert.equal(life!.hour, Math.floor(now / HOUR));
  assert.ok(MINDS.open(life!.mind, natureOf(12), () => true));
  assert.deepEqual([rest], before, 'and nothing else of them is changed by it');
  await database.prepare('DROP TABLE command_minds').run();
  assert.deepEqual(await relief(database, id, now), before, 'they go down all the same');
  assert.match(logged(errors.calls), /without their minds/);
});

test('one mission all the way round: down by seat, home by name, lived once, and taken along to the next', async (context) => {
  useMinds(MIND_WASM);
  context.after(() => useMinds(undefined));
  const { clock, ask, named, rows, deps } = accounts();
  const { database } = deps;
  const hour = Math.floor(now / HOUR);
  const own = (pilot: string) => natureOf(commanderNumber(pilot));
  const inside = <T>(pilot: string, text: string, use: (mind: Mind) => T) => MINDS.open(text, own(pilot), use)!.said;
  // The commanders have lived an hour before the player comes.
  await population(database, now - HOUR);
  assert.ok(await mindsTurn(database, now - HOUR));
  clock.now = now;
  const token = await named('Harrow');
  const { id } = (await ask('GET', '/v1/me', { token })).body['account'] as { id: string };
  const player = playerNumber(id);
  assert.ok(await keepSave(database, id, savedGame(0), JSON.stringify(FILES.ada), now, true));
  const { court } = (await ask('POST', '/v1/social', { token, body: { watch: true } })).body['watch'] as Watch;
  const crew = court.slice(0, 2).map((one) => one.id);
  const invite = async () => {
    for (const pilot of crew) {
      const body = { ask: 'watch', name: 'invite:' + pilot };
      assert.equal((await ask('POST', '/v1/social/ask', { token, body })).status, 200);
    }
  };
  await invite();
  const brief = async () => new Map((await relief(database, id, clock.now)).map((one) => [one.id, one.life!.mind]));
  const before = await brief();
  assert.deepEqual([...before.keys()], crew);

  const { room: name, ticket } = (await ask('POST', '/v1/ticket', { token, body: { room: 'mission', slot: 0 } }))
    .body as Record<'room' | 'ticket', string>;
  const orders = new MissionOrders(() => Promise.resolve(WAR));
  await orders.refresh();
  const room = pads(
    ...([{}, {}, undefined, orders, undefined, undefined] as const),
    {
      reserve: (receipt, leader, ids) => muster(database, receipt, id, leader.slot, ids, clock.now),
      release: (receipt) => standDown(database, receipt),
    },
    {
      signIn: (given) => redeem(database, given, name, clock.now),
      load: async ({ account, slot }) =>
        JSON.stringify({
          ...{ slot, file: await loadSave(database, account, savedGame(slot), clock.now), crew: null },
          relief: await relief(database, account, clock.now),
        }),
      pay: ({ account, slot }, award) => pay(database, account, savedGame(slot), JSON.stringify(award)),
    },
  );
  room.leads(id);
  const lead = await room.arrives(ticket, { flight: HOLD });
  const pass = async (seconds: number) => {
    for (let half = 0; half < seconds * 2; half++) {
      room.pass(0.5);
      await settled();
    }
  };
  /** What each of them goes down with, by pad. */
  const launch = async (number: number) => {
    lead.says({ flight: HOLD, squad: ['s1-1'], locked: true, ready: true });
    await pass(4);
    const start = lead.rally!.start!;
    assert.equal(start.number, number);
    assert.deepEqual(
      start.soldiers.map(({ relief }) => relief?.id),
      [undefined, ...crew],
    );
    const { soldiers } = JSON.parse(start.manifest) as { soldiers: { mind?: string }[] };
    for (const { mind } of soldiers)
      for (const { cue } of mind === undefined ? [] : inside(crew[0]!, mind, (one) => one.links()))
        assert.ok(cue < PEOPLE, 'nobody goes by their own number on a mission');
    return soldiers.map(({ mind }) => mind);
  };
  const comes = (mind: Mind, cue: number) =>
    mind.links().find((link) => link.act === ACTS.COMES && link.cue === cue)?.came[1];

  const down = await launch(1);
  assert.equal(await rows('command_flights'), 1);
  lead.lands();
  await pass(1);
  // The one point made by hand, for what the rules make of a mind is theirs to test: whoever has the first seat came
  // for the fallen, time and again.
  const back = down.map(
    (text, pad) =>
      text &&
      MINDS.open(text, own(crew[pad - 1]!), (mind) => {
        assert.equal(comes(mind, CUES.WHO), undefined, 'they do not know this player yet');
        for (let time = 0; time < 6; time++) mind.learn(9 + time, ACTS.COMES, [0, 1, 0], [CUES.WHO]);
      })!.text,
  );
  Object.assign(room.over, { how: true, done: true, minds: back });
  await pass(5);
  assert.deepEqual([room.paid.length, await rows('command_sorties'), await rows('command_flights')], [1, 2, 0]);

  // Before the turn has been, a brief already meets them as the mission left them, and by nothing else.
  const home = await brief();
  const numbers = crew.map(commanderNumber);
  for (const [index, pilot] of crew.entries()) {
    const lived = MINDS.open(before.get(pilot)!, own(pilot), (mind) => {
      assert.ok(mind.bring(back[index + 1]!, hour, { seats: [player, ...numbers, null], gone: [null, null] }));
      const place = [planetCue(HOLD.at), CUES.DEFENSE, CUES.LEVEL + HOLD.level, attackerCue(WAR, HOLD.at)!];
      mind.learn(hour, ACTS.FLY, [0, 1, 0], [...place, about(player), about(numbers[1 - index]!)]);
    });
    assert.equal(home.get(pilot), lived!.text, pilot);
    assert.ok(inside(pilot, lived!.text, (mind) => mind.expect(ACTS.COMES, [about(player)])).came[1] > 0.5);
  }

  // The turn lives the same mission, once. Whatever else the hour held adds nothing to what they know of the player.
  clock.now += HOUR;
  const careers = await population(database, clock.now);
  assert.ok(await mindsTurn(database, clock.now));
  assert.equal(await mindsTurn(database, clock.now), false);
  const ofPlayer = (mind: Mind) => [
    mind.links().filter(({ cue }) => cue === about(player)),
    mind.scenes().filter(({ when, act }) => when === hour && act === ACTS.COMES).length,
  ];
  await invite();
  const next = await brief();
  for (const pilot of crew) {
    const row = await database
      .prepare(
        `SELECT hour,body,through=(SELECT max(seq) FROM command_sorties WHERE pilot=who) AS whole
         FROM command_minds WHERE who=?1`,
      )
      .bind(pilot)
      .first();
    assert.deepEqual(row, { hour: hour + 1, body: next.get(pilot), whole: 1 });
    const flown = (text: string) => inside(pilot, text, (mind) => mind.times(ACTS.FLY));
    const watched = Number(careers[commanderNumber(pilot)]!.acted === hour + 1);
    assert.equal(flown(next.get(pilot)!), flown(before.get(pilot)!) + 1 + watched, pilot);
    assert.deepEqual(inside(pilot, next.get(pilot)!, ofPlayer), inside(pilot, home.get(pilot)!, ofPlayer), pilot);
  }

  // And it goes down with them: the same player has the first seat, and they know what to expect of whoever has it.
  Object.assign(room.over, { how: null, done: false, minds: undefined });
  // The room reads them afresh as they are about to go, and asks the player to look at whoever is no longer the same.
  lead.says({ down: null, flight: HOLD, ready: true });
  await pass(4);
  assert.equal(lead.rally!.start, null);
  lead.says({ locked: false, ready: false });
  await pass(0.5);
  const again = await launch(2);
  for (const [index, pilot] of crew.entries()) {
    const known = inside(pilot, next.get(pilot)!, (mind) => comes(mind, about(player)));
    assert.ok(known! > 0, pilot);
    assert.equal(
      inside(pilot, again[index + 1]!, (mind) => comes(mind, CUES.WHO)),
      known,
      pilot,
    );
  }
});
