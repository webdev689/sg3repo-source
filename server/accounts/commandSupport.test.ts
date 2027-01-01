import { readChatFeed } from '../../shared/chat.ts';
import { accounts } from './accountsForTests.ts';
import { stay } from './places.ts';
import assert from 'node:assert/strict';
import { test } from 'node:test';
import type { Foundry } from '../../shared/armory.ts';
import { frontAt } from '../../shared/war/cause.ts';
import {
  begin,
  FACTIONS,
  type Front,
  holderOf,
  isContest,
  reinforce,
  relief,
  report,
  shares,
  type War,
} from '../../shared/war/war.ts';
import { type Incidents, missionWatch } from './commandFronts.ts';
import { commandSupport, validDays } from './commandSupport.ts';

const base = begin(480_000);
const contest = base.fronts.find(isContest)!;
const incursion = base.fronts.find((front) => front.attacker === 'Lattice')!;
const reclaim = base.fronts.find((front) => front.attacker === null)!;
const attacker = contest.attacker as Foundry;
const defender = contest.defender as Foundry;
const third = FACTIONS.find((team) => team !== attacker && team !== defender)!;
const points = (team: Foundry) => shares({ level: 1, out: true, pledges: [team] });
const place = (front: Front, changes: Partial<Front>) => ({
  ...base,
  fronts: base.fronts.map((one) => (one === front ? { ...one, ...changes } : one)),
});
function watch(source: War) {
  const book: Incidents = { serial: 0, sites: {} };
  return { ...missionWatch(source, book), book };
}
function noRewards(before: War, after: War) {
  assert.deepEqual(after.counted, before.counted);
  assert.deepEqual(after.recent, before.recent);
  assert.deepEqual(after.councils, before.councils);
  assert.deepEqual(after.posts, before.posts);
  assert.equal(after.hour, before.hour);
}

test('a flight contributes once, split between its seats, and a closed watch cannot credit itself twice', () => {
  const flight = watch(base);
  const group = [attacker, attacker, attacker, defender];
  const plan = flight.order(reclaim.region, 'open', 1, 0, group)!;
  flight.flew(plan, group, true);
  flight.flew(plan, [defender], false);
  const updated = flight.close();
  const next = frontAt(updated, reclaim.region)!;
  const single = reinforce(base, reclaim, points(attacker));
  assert.equal(next.bar, frontAt(single, reclaim.region)!.bar);
  assert.equal(next.bar - reclaim.bar, 100 / 80 / 1000);
  assert.equal(next.support![attacker], 75 / 80);
  assert.equal(next.support![defender], 25 / 80);
  assert.deepEqual(next.pushed, reclaim.pushed);
  assert.equal(next.steady, reclaim.steady);
  noRewards(base, updated);
  const once = structuredClone(flight.book);
  flight.flew(plan, group, true);
  assert.equal(flight.close(), updated);
  assert.deepEqual(flight.book, once);
  assert.deepEqual(once.days, [
    {
      day: base.hour / 24,
      flown: 2,
      won: 1,
      pilots: 5,
      moved: 1,
      settled: 0,
      busiest: reclaim.region,
      visits: { [reclaim.region]: 2 },
    },
  ]);
});

test('the cap applies to the complete watch and cannot outvote a live crew on a joint reclaim', () => {
  let current = base;
  for (let offset = 0; offset < 4; offset++) {
    const flight = watch({ ...current, hour: base.hour + offset });
    const plan = flight.order(reclaim.region, 'expedition', 4, 0, [attacker])!;
    for (let count = 0; count < 100; count++) flight.flew(plan, [attacker], true);
    current = flight.close();
  }
  const active = frontAt(current, reclaim.region)!;
  assert.equal(active.bar, reclaim.bar + 0.1);
  assert.equal(active.support![attacker], 100);
  assert.equal(relief(current, active), attacker);
  noRewards({ ...base, hour: current.hour }, current);
  const result = {
    id: 'live-reclaim',
    region: active.region,
    opened: active.opened,
    level: 0,
    out: true,
    pledges: [defender],
  };
  const live = report(current, result).war;
  const led = frontAt(live, reclaim.region)!;
  assert.ok(led.pushed[defender] < led.support![attacker]);
  assert.equal(relief(live, led), defender);
  const helped = reinforce(live, led, { ...points(attacker), [attacker]: 100_000 });
  const changed = frontAt(helped, reclaim.region)!;
  assert.equal(changed.bar, led.bar + 0.005);
  assert.equal(relief(helped, changed), defender);
  noRewards(live, helped);
  assert.equal(report(helped, result).war, helped);
});

test('expired, future and replaced fronts, invalid influence and the wrong sides cannot move a front', () => {
  const value = points(attacker);
  for (const changes of [{ ends: base.hour }, { opened: base.hour + 1 }]) {
    const war = place(contest, changes);
    assert.equal(reinforce(war, frontAt(war, contest.region)!, value), war);
    const stale = watch(war);
    const plan = stale.order(contest.region, 'conquest', 1, 0, [attacker])!;
    stale.flew(plan, [attacker], true);
    assert.equal(stale.close(), war);
    assert.equal(stale.book.days![0]!.flown, 0);
  }
  assert.equal(reinforce(base, { ...contest }, value), base);
  assert.equal(reinforce(base, contest, points(third)), base);
  for (const amount of [0, -10, Infinity, NaN]) {
    assert.equal(reinforce(base, contest, { ...value, [attacker]: amount }), base);
  }
  const flight = watch(base);
  const plan = flight.order(contest.region, 'conquest', 1, 0, [attacker])!;
  flight.flew({ ...plan, cause: { ...plan.cause!, front: contest.opened - 1 } }, [attacker], true);
  flight.flew({ ...plan, level: 5 }, [attacker], true);
  flight.flew(plan, [], true);
  flight.flew(plan, [attacker, defender], true);
  flight.flew(plan, [defender], true);
  flight.flew(plan, [third], true);
  flight.flew(plan, Array<Foundry>(5).fill(attacker), true);
  assert.equal(flight.close(), base);
  assert.equal(flight.book.days![0]!.flown, 0);
});

test('opposing victories resolve together even when the first flight alone would end the contest', () => {
  const war = place(contest, { bar: 0.999 });
  function finish(sides: Foundry[]) {
    const flight = watch(war);
    for (const team of sides) {
      const plan = flight.order(contest.region, 'conquest', 4, 0, [team])!;
      flight.flew(plan, [team], true);
    }
    const updated = flight.close();
    assert.equal(flight.book.days![0]!.settled, 0);
    return updated;
  }
  assert.equal(finish([attacker, defender]), war);
  const reversed = finish([attacker, defender, defender]);
  assert.deepEqual(reversed, finish([defender, defender, attacker]));
  assert.equal(frontAt(reversed, contest.region)!.bar, 0.999 - 280 / 80 / 1000);
  noRewards(war, reversed);
});

test('human crews keep the last five points at both edges including progress already past that mark', () => {
  for (const [side, bar, limit] of [
    [attacker, 0.848, 0.95],
    [defender, 0.152, 0.05],
    [attacker, 0.88, 0.98],
    [defender, 0.12, 0.02],
  ] as const) {
    const source = place(contest, { bar });
    const result = { id: 'live', region: contest.region, opened: contest.opened, level: 1, out: true, pledges: [side] };
    const live = report(source, result).war;
    const front = frontAt(live, contest.region)!;
    const after = reinforce(live, front, { ...points(side), [side]: 100_000 });
    assert.ok(Math.abs(frontAt(after, contest.region)!.bar - limit) < 1e-12);
    noRewards(live, after);
    assert.equal(after.fronts.length, source.fronts.length);
    assert.equal(report(after, result).war, after);
  }
});

test('an unaffiliated player who stopped an incursion keeps the final say after the pause has elapsed', () => {
  const source = place(incursion, { bar: 0.11 });
  const result = {
    id: 'no-pledge',
    region: incursion.region,
    opened: incursion.opened,
    level: 1,
    out: true,
    pledges: [],
  };
  const live = report(source, result).war;
  const line = frontAt(live, incursion.region)!;
  assert.ok(line.bar > 0 && line.bar < 0.05);
  assert.deepEqual(line.pushed, incursion.pushed);
  assert.ok(line.steady > live.hour);
  const after = { ...live, hour: line.steady };
  assert.equal(reinforce(after, line, { ...points(attacker), [attacker]: 100_000 }), after);
  assert.equal(report(after, result).war, after);
});

test('one watch can save a garrison and capture another region without creating mission receipts', () => {
  const war = {
    ...base,
    fronts: base.fronts.map((front) =>
      front === incursion ? { ...front, bar: 0.001 } : front === reclaim ? { ...front, bar: 0.999 } : front,
    ),
  };
  const flight = watch(war);
  const home = incursion.defender as Foundry;
  const defense = flight.order(incursion.region, 'hold', 4, 0, [home])!;
  const capture = flight.order(reclaim.region, 'open', 4, 0, [third])!;
  flight.flew(defense, [home], true);
  flight.flew(capture, [third], true);
  const after = flight.close();
  for (const front of [incursion, reclaim]) {
    assert.equal(frontAt(after, front.region), undefined);
    assert.ok(after.rests[front.region]! > war.hour);
  }
  assert.equal(holderOf(after, incursion.region), home);
  assert.equal(holderOf(after, reclaim.region), third);
  assert.ok(after.news.some((event) => event.what === 'held' && event.place === incursion.region && event.by === home));
  assert.ok(after.news.some((event) => event.what === 'took' && event.place === reclaim.region && event.by === third));
  assert.equal(flight.book.days![0]!.moved, 2);
  assert.equal(flight.book.days![0]!.settled, 2);
  assert.equal(flight.close(), after);
  noRewards(war, after);
});

test('the activity summary keeps one month of ordered days and validates daily visit totals', () => {
  const book: Incidents = { serial: 0, sites: {} };
  const hour = base.hour + 24 * 32;
  for (let stamp = base.hour; stamp <= hour; stamp += 24) commandSupport({ ...base, hour: stamp }, book).close();
  const days = book.days!;
  assert.equal(days.length, 31);
  assert.equal(days[0]!.day, base.hour / 24 + 2);
  assert.ok(validDays(days, hour));
  assert.ok(!validDays([...days].reverse(), hour));
  assert.ok(!validDays(days, hour - 1));
  assert.ok(!validDays([{ ...days[0]!, visits: { [contest.region]: 1 } }], hour));
});

test('the Court recap uses the saved watch, with no player rewards', async () => {
  const {
    ask,
    named,
    clock,
    deps: { database },
  } = accounts();
  const token = await named('Anna');
  const { id } = (await ask('GET', '/v1/me', { token })).body['account'] as { id: string };
  await stay(database, 1, [{ account: id, network: id, slot: 0 }], [id], clock.now);
  const chat = async (extra: object = {}) => {
    const body = { channel: 'court', radio: true, ...extra };
    return readChatFeed((await ask('POST', '/v1/chat', { token, body })).body)!;
  };
  const { scope } = await chat();

  await chat({ scope, text: 'War recap today?' });
  clock.now += 9000;
  const reply = (await chat()).lines.at(-1)!;
  assert.ok(reply.pilot);
  const saved = await database
    .prepare(
      "SELECT json_extract(body, '$.incidents.days[0].won') AS won, json_extract(body, '$.incidents.days[0].flown') AS flown FROM command_population WHERE id=1",
    )
    .first<{ won: number; flown: number }>();
  assert.ok(saved?.flown);
  assert.ok(
    reply.text.startsWith('Today UTC. Independent crews won ' + saved.won + ' of ' + saved.flown + ' flights'),
    reply.text,
  );
});
