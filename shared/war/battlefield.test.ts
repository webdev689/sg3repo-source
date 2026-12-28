import assert from 'node:assert/strict';
import { test } from 'node:test';
import type { Foundry } from '../armory.ts';
import { conditions, evidence, restore, validField } from './battlefield.ts';
import { causeOf } from './cause.ts';
import { report, step, type Result, type War } from './war.ts';
import { HOUR_NOW as hour, warWith } from './warForTests.ts';

const region = 'nacre/east-pier';
const front = { region, attacker: 'Jovian', defender: 'Crimson' } as const;
const start = () => warWith(front);
const order = (war: War, side: Foundry = 'Jovian') => {
  const cause = causeOf(war, region, 'conquest', [side]);
  assert.ok(typeof cause !== 'string' && cause.sides);
  return conditions(cause.sides.scars);
};
const mission = (id: string, held: number, field = 0, side: Foundry = 'Jovian'): Result => ({
  id,
  region,
  opened: hour,
  out: true,
  level: 0,
  pledges: [side],
  battle: { held, report: field },
});
const advance = (war: War, hours: number) => restore({ ...war, hour: hour + hours });
const close = 1 << 9,
  mend = 1 << 10;

test('one accepted flight fortifies a captured post, mirrored for defenders, and debris never travels to another region', () => {
  const before = start();
  const take = mission('attack', 0b00111, 0b00010 | (1 << 5) | (2 << 7) | close);
  const first = report(before, take).war;
  assert.equal(report(first, take).war, first);
  assert.equal(before.battlefields, undefined);
  assert.deepEqual(Object.keys(first.battlefields!), [region]);
  assert.deepEqual(order(first), {
    ours: 4,
    theirs: 0,
    ruined: 2,
    wrecks: 1,
    craters: 2,
    closed: true,
    supply: 0,
    orbital: 0,
  });
  const enemy = order(first, 'Crimson');
  assert.deepEqual(enemy, { ...order(first), ours: 0, theirs: 4, ruined: 8 });
  const hold = report(first, mission('defense', 0b00011, 0, 'Crimson')).war;
  assert.deepEqual(order(hold), { ...order(first), theirs: 8 });
  const back = report(hold, mission('retake', 0b00111, 0, 'Crimson')).war;
  assert.deepEqual(order(back, 'Crimson'), { ...enemy, ours: 6, theirs: 0 });
  const capped = report(back, mission('more', 31, 0, 'Crimson')).war;
  assert.deepEqual(order(capped), order(back), 'two defensive positions at most');
  const hit = report(capped, { ...mission('raid', 0, 8), out: false }).war;
  assert.deepEqual(order(hit), { ...order(back), theirs: 4, ruined: 10 });
});

test('engineering opens a crossing early and a chain of reports cannot reset its recovery clock', () => {
  const cut = report(start(), mission('broken', 0, close | 1)).war;
  const again = report(advance(cut, 4), mission('again', 0, close | 1)).war;
  assert.deepEqual(again.battlefields, cut.battlefields);
  assert.equal(order(advance(again, 5)).closed, true);
  const clear = step(cut, hour + 6);
  assert.equal(order(clear).closed, false);
  assert.equal(order(clear).ruined, 0);
  const fixed = report(advance(cut, 1), mission('repair', 0, mend)).war;
  assert.equal(order(fixed).closed, false);
  const early = report(advance(fixed, 2), mission('too soon', 0, close)).war;
  assert.equal(order(early).closed, false);
  const next = report(advance(early, 3), mission('later', 0, close)).war;
  assert.equal(order(next).closed, true);
});

test('an abandoned battlefield clears in stages and even the newest salvage has a deadline', () => {
  const debris = (3 << 5) | (3 << 7);
  const left = report(start(), mission('rout', 7, debris)).war;
  const more = report(advance(left, 1), mission('second', 0, debris)).war;
  const field = more.battlefields![region]!;
  assert.deepEqual(field, left.battlefields![region]);
  assert.equal(validField(field, more.hour), true);
  assert.equal(order(advance(more, 16)).wrecks, 2);
  assert.equal(order(advance(more, 16)).craters, 3);
  assert.equal(order(advance(more, 48)).wrecks, 0);
  assert.equal(order(advance(more, 48)).craters, 1);
  assert.equal(order(advance(more, 48)).ours, 4);
  assert.equal(step(more, hour + 72).battlefields?.[region], undefined);
  assert.equal(step(more, hour + 24 * 30).battlefields?.[region], undefined);
});

test('a change of control turns the line, retains the new garrison and removes defeated forces', () => {
  const held = report(start(), mission('stand', 3, 0, 'Crimson')).war;
  const edge = { ...held, fronts: held.fronts.map((one) => ({ ...one, bar: 0.99 })) };
  const won = report(edge, mission('take', 3, 1 << 5)).war;
  assert.deepEqual(won.battlefields![region]!.sites, [{ post: 3, owner: 'Jovian', until: hour + 72 }]);
  const counter = warWith({ ...front, defender: 'Jovian', attacker: 'Dorset', opened: hour + 37 });
  const back = { ...advance(won, 37), fronts: counter.fronts };
  assert.equal(order(back).ours, 2);
  assert.equal(order(back, 'Dorset').theirs, 8);
});

test('only valid Conquest evidence can alter a region. Old rooms and invalid extensions keep their influence', () => {
  const legacy = start();
  const flight = mission('original', 3, 2);
  for (const battle of [
    null,
    undefined,
    { held: 1 },
    { held: 3, report: 0.1 },
    { held: 4, report: -1 },
    { held: -2, report: 0 },
    { held: 0, report: close | mend },
    { held: 32, report: close },
    { held: 3, report: 65536 },
    { held: 3, report: (1 << 11) | 1 },
  ]) {
    const { war, moved } = report(legacy, { ...flight, battle } as Result);
    assert.ok(moved > 0);
    assert.equal(war.battlefields, undefined);
  }
  for (const rejected of [{ opened: hour - 1 }, { pledges: ['Jovian', 'Crimson'] as const }])
    assert.equal(report(legacy, { ...flight, ...rejected }).war, legacy);
  const lattice = warWith({ ...front, attacker: 'Lattice' });
  const after = report(lattice, flight).war;
  assert.equal(after.battlefields, undefined);
  assert.deepEqual(causeOf(lattice, region, 'open', []), causeOf(after, region, 'open', []));
});

test('a lost escort, a disabled flagship or a fleet undergoing repairs slows only its own fire support', () => {
  const war = start();
  const ships = war.fleets!;
  for (const change of [{ hull: [51, 0, 52] }, { hull: [50, 100, 100] }, { order: 'recovery' as const }]) {
    const damaged = { ...war, fleets: { ...ships, Jovian: { ...ships.Jovian, ...change } } };
    assert.equal(order(damaged).orbital, 1);
    assert.equal(order(damaged, 'Crimson').orbital, 2);
  }
  assert.equal(order(war).orbital, 0);
});

test('engineers can repair a damaged position from the other end without overwriting a concurrent fort', () => {
  const before = report(start(), mission('hit', 0, 8)).war;
  const repaired = 2 << 11;
  const fix = mission('fix', 2, repaired, 'Crimson');
  const back = report(before, fix).war;
  assert.equal(order(back).ruined, 0);
  assert.equal(order(back).theirs, 8);
  const late = report(back, { ...fix, id: 'late' }).war;
  assert.deepEqual(order(late), order(back));
  assert.deepEqual(evidence(2, repaired | mend, 0), { held: 2, report: 0 });
  assert.deepEqual(evidence(2, repaired | mend, (2 << 10) | (1 << 19)), { held: 2, report: repaired | mend });
});

test('late engineers can repair only the ruins and crossing their room saw, even within one hour', () => {
  const before = report(start(), mission('hit', 0, 8 | 4 | close)).war;
  const launch = causeOf(before, region, 'conquest', ['Crimson']);
  assert.ok(typeof launch !== 'string' && launch.sides?.survey);
  const { survey } = launch.sides;
  const fix = (id: string, held: number, field: number): Result => ({
    ...mission(id, held, field, 'Crimson'),
    battle: { held, report: field, survey },
  });
  const cleared = report(before, fix('first', 0, (2 << 11) | mend)).war;
  const hit = report(cleared, mission('hit again', 0, 8)).war;
  const late = report(hit, fix('late', 2, 6 << 11)).war;
  assert.equal(order(late).ruined, 8, 'only the original C still matched the launch survey');
  assert.equal(order(late).theirs, 0, 'a stale repair cannot entrench the newly damaged post');
  assert.equal(validField(late.battlefields![region]!, hour), true);
  const recut = report(advance(late, 2), mission('recut', 0, close)).war;
  assert.equal(order(report(recut, fix('later', 0, mend)).war).closed, true);
  const fresh = causeOf(recut, region, 'conquest', ['Crimson']);
  assert.ok(typeof fresh !== 'string' && fresh.sides?.survey);
  const mendBoth = {
    ...mission('new room', 2, 0, 'Crimson'),
    battle: { held: 2, report: mend | (2 << 11), survey: fresh.sides.survey },
  };
  const repaired = report(recut, mendBoth).war;
  assert.equal(order(repaired).ruined, 0);
  assert.equal(order(repaired).theirs, 8);
  assert.equal(order(repaired).closed, false);
});
