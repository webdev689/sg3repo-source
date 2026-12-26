import assert from 'node:assert/strict';
import { test } from 'node:test';
import type { Foundry } from '../armory.ts';
import { causeOf } from './cause.ts';
import { CONTROL, MARKS, RUN_LIMIT, taskFor, victor, WATCH } from './fleet.ts';
import { PLANETS } from './galaxy.ts';
import { supportFor } from './supply.ts';
import { begin, FACTIONS, report, type Result, step, type War } from './war.ts';
import { HOUR_NOW, warWith } from './warForTests.ts';

const region = 'nacre/east-pier',
  attacker = 'Jovian',
  defender = 'Crimson';
const opened = HOUR_NOW;
const target = { region, attacker, defender } as const;
function saved() {
  const legacy = warWith(target);
  const old = { ...legacy };
  delete old.fleets;
  delete old.orbits;
  return { ...old, posts: { [region]: { owner: defender, loads: 2, source: 'nacre/lantern-shoal' } } } satisfies War;
}
const rendezvous = () => step(saved(), opened + 1);
const battle = (war: War) => war.orbits!.find((item) => item.region === region)!;
const task = (war: War, side: Foundry) => taskFor(war, region, opened, side);
const landing = (war: War, side: Foundry) =>
  supportFor(
    war,
    war.fronts.find((entry) => entry.region === region)!,
    side,
  );
const run = (id: string, side: Foundry, secured = true, more: Partial<Result> = {}): Result => ({
  id,
  region,
  opened,
  level: 0,
  pledges: [side],
  out: true,
  fleet: { hour: opened + 1, secured },
  ...more,
});

test('an old map commissions exactly three hulls per Foundry and the route takes one hour per border', () => {
  const old = saved();
  const war = step(old, opened);
  assert.equal(step(war, opened), war);
  assert.deepEqual(Object.keys(war.fleets!).sort(), [...FACTIONS].sort());
  for (const ship of Object.values(war.fleets!)) {
    assert.deepEqual(ship.hull, [100, 100, 100]);
    if (ship.route[0]) assert.ok(PLANETS.get(ship.at)?.borders.includes(ship.route[0]));
  }
  assert.equal(war.fleets!.Jovian.order, 'invasion');
  assert.equal(war.fleets!.Crimson.order, 'escort');
  assert.equal(task(war, defender), undefined);
  const joined = step(war, opened + 1);
  assert.equal(joined.fleets!.Jovian.at, 'nacre');
  assert.equal(joined.fleets!.Crimson.at, 'nacre');
  assert.equal(task(joined, attacker)?.job, 'raid');
  assert.equal(task(joined, defender)?.job, 'guard');
  assert.equal(task(joined, 'Dorset'), undefined);
  assert.equal(task(joined, defender)?.ends, opened + 1 + WATCH);
  assert.deepEqual(JSON.parse(JSON.stringify(joined)), joined);
});

test('one score per extracted primary regardless of difficulty or seats, never from an old or mixed squad', () => {
  const war = rendezvous();
  for (const count of [1, 2, 3, 4])
    for (const level of [0, 1, 2, 3, 4]) {
      const sortie = run('a', attacker, true, { level, pledges: Array<Foundry>(count).fill(attacker) });
      const first = report(war, sortie).war;
      assert.equal(battle(first).raid, 1);
      assert.equal(report(first, sortie).war, first);
      assert.equal(report(first, { ...sortie, opened: opened + 1 }).moved, 0);
    }
  for (const more of [
    { out: false },
    { opened: opened - 1 },
    { pledges: [defender, attacker] },
    { pledges: [] },
    { level: 8 },
    { fleet: { hour: opened, secured: true } },
    { fleet: { hour: opened + 1, secured: false } },
  ] satisfies Partial<Result>[]) {
    assert.equal(battle(report(war, run('invalid', attacker, true, more)).war).raid, 0);
  }
  const first = report(war, run('first', defender)).war;
  const full = report(first, run('second', defender)).war;
  const after = report(full, run('third', defender, false)).war;
  assert.equal(battle(after).guard, MARKS);
  assert.equal(battle(after).guardRuns, 2);
  assert.equal(after.counted[0]!.fleet?.status, 'full');
});

test('control denies the supplying side only on this front, with no residual order after the three hours', () => {
  const war = rendezvous();
  const one = report(report(war, run('opposed', defender, false)).war, run('raid', attacker)).war;
  assert.equal(landing(one, defender), region);
  const until = battle(one).ends;
  assert.equal(battle(step(one, until - 1)).winner, undefined);
  const lost = step(one, until);
  assert.equal(battle(lost).winner, attacker);
  assert.equal(lost.fleets!.Jovian.order, 'blockade');
  assert.equal(lost.fleets!.Crimson.front, null);
  assert.equal(landing(lost, defender), null);
  const cause = causeOf(lost, region, 'conquest', [defender]);
  assert.ok(typeof cause !== 'string' && cause.sides?.blockade === attacker);
  assert.equal(task(lost, attacker), undefined);
  const late = report(lost, run('late', defender)).war;
  assert.equal(late.counted[0]?.fleet?.status, 'expired');
  assert.equal(battle(late).guard, 0);
  const clear = step(late, until + CONTROL);
  assert.equal(landing(clear, defender), region);
  assert.ok(!clear.orbits?.some((another) => another.region === region && another.hour === battle(lost).hour));
});

test('a winning escort keeps a completed post open during a cut without completing a partial one', () => {
  const win = report(report(rendezvous(), run('opposed', attacker, false)).war, run('kept', defender)).war;
  const held = step(win, battle(win).ends);
  const cut = { owner: defender, loads: 2, source: null, cut: held.hour } as const;
  const during = { ...held, posts: { [region]: cut } };
  assert.equal(landing(during, defender), region);
  assert.equal(landing({ ...during, orbits: [] }, defender), null);
  assert.equal(landing({ ...during, posts: { [region]: { ...cut, loads: 1 } } }, defender), null);
});

test('an unanswered watch can damage hulls but cannot blockade absent players', () => {
  const war = report(rendezvous(), run('first', attacker)).war;
  const won = report(war, run('second', attacker)).war;
  const ended = step(won, battle(won).ends);
  assert.equal(battle(ended).winner, null);
  assert.equal(landing(ended, defender), region);
  assert.deepEqual(ended.fleets!.Crimson.hull, [92, 74, 82]);
  assert.deepEqual(ended.fleets!.Jovian.hull, [92, 84, 92]);
});

test('equal rates draw and a single extraction can hold off several flights', () => {
  const war = rendezvous();
  const tie = battle(war);
  for (const score of [0, 1, 2]) assert.equal(victor({ ...tie, raid: score, guard: score }), null);
  const scores = { ...tie, raid: 2, guard: 2 };
  assert.equal(victor({ ...scores, raidRuns: 2, guardRuns: 3 }), attacker);
  assert.equal(victor({ ...scores, raidRuns: 4, guardRuns: 3 }), defender);
  assert.equal(victor({ ...scores, raidRuns: 3, guardRuns: 3 }), null);
  assert.equal(victor({ ...scores, raid: 1, guard: 1, raidRuns: 2, guardRuns: 1 }), defender);
  assert.equal(victor({ ...scores, raid: 1, raidRuns: 1, guardRuns: 2 }), null);
  assert.equal(victor({ ...scores, raid: 1, raidRuns: 1, guardRuns: 3 }), attacker);
  assert.equal(victor({ ...scores, raid: 1, raidRuns: 2, guardRuns: 3 }), defender);
  assert.equal(victor({ ...scores, raid: 1, raidRuns: 2, guardRuns: 4 }), null);
  let played = war;
  for (let i = 0; i < 8; i++) played = report(played, run('miss' + i, attacker, false)).war;
  assert.equal(battle(played).raidRuns, RUN_LIMIT);
});

test('closing a ground front removes its battle and applies damage exactly once, including the final flight', () => {
  const war = report(rendezvous(), run('opposed', defender, false)).war;
  const close = {
    ...war,
    fronts: war.fronts.map((active) => (active.region === region ? { ...active, bar: 0.98 } : active)),
  };
  const last = run('settled', attacker);
  const won = report(close, last).war;
  assert.equal(battle(won), undefined);
  assert.ok(won.fleets!.Jovian.hull[0]! > won.fleets!.Crimson.hull[0]!);
  assert.equal(won.fleets!.Crimson.front, null);
  assert.equal(report(won, last).war, won);
});

test('a disabled escort withdraws to repair, and no replacement hull appears while in transit', () => {
  const war = rendezvous();
  const hurt = { ...war, fleets: { ...war.fleets!, Crimson: { ...war.fleets!.Crimson, hull: [71, 30, 66] } } };
  const lost = report(report(hurt, run('opposed', defender, false)).war, run('hit', attacker)).war;
  let next = step(lost, battle(lost).ends);
  assert.equal(next.fleets!.Crimson.hull[1], 0);
  assert.equal(next.fleets!.Crimson.order, 'recovery');
  for (let n = 0; n < 14; n++) {
    const before = next.fleets!.Crimson;
    if (before.order !== 'recovery') break;
    next = step(next, next.hour + 1);
    const after = next.fleets!.Crimson;
    if (before.route.length) assert.deepEqual(after.hull, before.hull);
    else
      assert.deepEqual(
        after.hull,
        before.hull.map((value) => Math.min(100, value + 25)),
      );
    if (after.order === 'recovery') assert.equal(after.front, null);
  }
  assert.deepEqual(next.fleets!.Crimson.hull, [100, 100, 100]);
});

test('a launched Council front receives both fleets ahead of an ordinary competing attack', () => {
  const old = saved();
  const council = old.councils!.Jovian;
  const voted = {
    ...old,
    councils: {
      ...old.councils!,
      Jovian: {
        ...council,
        previous: {
          opened: opened - 24,
          status: 'launched' as const,
          region,
          total: 5,
          votes: 5,
        },
      },
    },
  };
  const alt = { ...old.fronts[0]!, region: 'vitria/black-lens', defender: 'Dorset' as const };
  const ready = step({ ...voted, posts: {}, fronts: [alt, ...old.fronts] }, opened);
  assert.equal(ready.fleets!.Jovian.region, region);
  assert.equal(ready.fleets!.Jovian.council, true);
  assert.equal(ready.fleets!.Crimson.region, region);
  assert.equal(ready.fleets!.Dorset.order, 'patrol');
});

test('a month of hourly and batched orders agree. No fleet fights two regions or crosses two borders in an hour', () => {
  const first = begin(opened);
  let war = first;
  for (let i = 1; i <= 24 * 30; i++) {
    const before = war;
    war = step(war, opened + i);
    for (const faction of FACTIONS) {
      const ship = war.fleets![faction],
        from = before.fleets![faction].at;
      assert.ok(ship.at === from || PLANETS.get(from)?.borders.includes(ship.at));
      assert.ok(ship.hull.every((integrity) => integrity >= 0 && integrity <= 100));
      assert.ok(war.orbits!.filter((battle) => battle.attacker === faction || battle.defender === faction).length <= 1);
    }
  }
  assert.deepEqual(war, step(step(step(first, opened + 240), opened + 480), opened + 720));
});

test('a ground capture makes a defeated fleet withdraw just as it would at watch expiry', () => {
  const one = report(rendezvous(), run('missed', defender, false)).war;
  const flight = run('took', attacker);
  const victory = report(one, flight).war;
  const normal = step(victory, battle(victory).ends).fleets![defender];
  const fronts = one.fronts.map((front) => (front.region === region ? { ...front, bar: 0.9999 } : front));
  const immediate = report({ ...one, fronts }, flight).war;
  const retreat = immediate.fleets![defender];
  assert.equal(landing(victory, defender), region);
  assert.ok(normal.route.length);
  assert.deepEqual(retreat.hull, normal.hull);
  assert.deepEqual(retreat.route, normal.route);
  assert.equal(retreat.front, null);
  assert.equal(retreat.until, immediate.hour + retreat.route.length);
  assert.ok(!immediate.orbits?.some((watch) => watch.region === region));
});
