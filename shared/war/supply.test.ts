import assert from 'node:assert/strict';
import { test } from 'node:test';
import type { Foundry } from '../armory.ts';
import { conditions } from './battlefield.ts';
import { causeOf } from './cause.ts';
import { beside, hasGround, PLACES, REGIONS } from './galaxy.ts';
import { POST_LOADS, REROUTE_HOURS, supplyAt } from './supply.ts';
import { holderOf, report, step, type Result, type War } from './war.ts';
import { HOUR_NOW, warWith } from './warForTests.ts';

const home = 'nacre/east-pier',
  store = 'nacre/lantern-shoal';
const front = { region: home, attacker: 'Jovian', defender: 'Crimson' } as const;
const start = () => warWith(front);
const view = (war: War) => supplyAt(war, home, 'Crimson')!;
function flight(id: string, faction: Foundry, more: Partial<Result> = {}): Result {
  return { id, opened: HOUR_NOW, region: home, level: 0, pledges: [faction], out: true, ...more };
}
const bring = (war: War, id: string, faction: Foundry = 'Crimson', more: Partial<Result> = {}) =>
  report(war, flight(id, faction, more)).war;
const build = (war: War) => bring(bring(war, 'one'), 'two');
const launch = (war: War, region = home, pledge: Foundry = 'Crimson') => {
  const cause = causeOf(war, region, 'conquest', [pledge]);
  assert.ok(typeof cause !== 'string' && cause.sides);
  return cause.sides;
};
const loss = (war: War, region: string, bar = 0.98) => {
  const attack = warWith({ ...front, region, bar }).fronts[0]!;
  const next = { ...war, fronts: [...war.fronts.filter((each) => each.region !== region), attack] };
  return bring(next, 'lost-' + region, 'Jovian', { region });
};

test('one through four seats fund the same two loads, without changing the garrison or paying twice', () => {
  for (let seats = 1; seats <= 4; seats++) {
    const war = start();
    const request = flight('one', 'Crimson', { pledges: Array.from({ length: seats }, () => 'Crimson') });
    const first = report(war, request);
    assert.equal(first.war.posts?.[home]?.loads, 1);
    assert.equal(view(first.war).status, 'building');
    assert.equal(report(first.war, request).war, first.war);
    const linked = bring(first.war, 'two');
    assert.equal(view(linked).source, store);
    assert.deepEqual(launch(linked), { ...launch(war), supply: home });
    assert.equal(launch(linked, home, 'Jovian').supply, undefined);
    assert.equal(bring(linked, 'three').posts, linked.posts);
    assert.equal(launch(first.war).supply, undefined);
    assert.equal(war.posts, undefined);
  }
});

test('cargo needs extraction and one represented Foundry. Failed extraction keeps the ordinary partial influence', () => {
  const war = start();
  const left = report(war, flight('left', 'Crimson', { out: false }));
  const won = report(war, flight('won', 'Crimson'));
  assert.ok(Math.abs(left.moved * 2 - won.moved) < 1e-10);
  assert.equal(left.war.posts, undefined);
  for (const invalid of [
    { opened: HOUR_NOW - 1 },
    { pledges: [] },
    { level: 5 },
    { level: -1 },
    { id: '' },
    { level: 1.25 },
    { pledges: ['Crimson', 'Jovian'] as const },
    { pledges: ['Dorset'] as const },
    { pledges: Array<Foundry>(5).fill('Crimson') },
  ]) {
    assert.equal(bring(war, 'invalid', 'Crimson', invalid), war);
  }
  const lattice = warWith({ ...front, attacker: 'Lattice' });
  for (const pledges of [[], ['Jovian', 'Crimson']] as const) {
    const { war: next, moved } = report(lattice, flight('joint', 'Jovian', { pledges }));
    assert.ok(moved < 0);
    assert.ok(!next.posts && !next.fronts[0]!.freight);
  }
});

test('losing a depot cuts every dependent line, prevents a new flank and reroutes on the exact campaign hour', () => {
  const connected = build(start()),
    committed = launch(connected);
  const cut = loss(connected, store);
  assert.equal(holderOf(cut, store), 'Jovian');
  assert.equal(view(cut).status, 'cut');
  assert.equal(view(cut).hours, REROUTE_HOURS);
  assert.equal(launch(cut).supply, undefined);
  assert.equal(committed.supply, home);
  assert.equal(conditions(committed.scars).supply, 0);
  assert.equal(conditions(launch(cut).scars).supply, 1);
  assert.equal(conditions(launch(cut, home, 'Jovian').scars).supply, 2);
  const almost = step(cut, HOUR_NOW + REROUTE_HOURS - 1);
  assert.equal(view(almost).hours, 1);
  const back = step(almost, HOUR_NOW + REROUTE_HOURS);
  assert.equal(view(back).status, 'linked');
  assert.notEqual(view(back).source, store);
  assert.equal(holderOf(back, view(back).source!), 'Crimson');
  assert.equal(view(back).loads, POST_LOADS);
  assert.equal(launch(back).supply, home);
  assert.equal(conditions(launch(back).scars).supply, 0);
  assert.deepEqual(back, step(JSON.parse(JSON.stringify(cut)) as War, back.hour));
});

test('a stranded region recovers from orbit, then switches back when ground opens', () => {
  const index = PLACES.get(home)!;
  const isolated = { ...start(), held: 'J'.repeat(index) + 'C' + 'J'.repeat(REGIONS.length - index - 1) };
  const alone = build(isolated);
  assert.equal(view(alone).status, 'cut');
  assert.equal(view(alone).source, null);
  const restored = step(alone, HOUR_NOW + REROUTE_HOURS);
  assert.equal(view(restored).status, 'orbital');
  const taking = warWith({ region: store, attacker: 'Crimson', defender: 'Jovian', bar: 0.99 });
  const back = bring({ ...restored, fronts: taking.fronts }, 'back', 'Crimson', { region: store });
  assert.equal(view(back).source, store);
  assert.equal(view(back).status, 'linked');
});

test('capture destroys the old works. Only winning stores remain, including the final mission', () => {
  const old = build(start());
  const captured = loss(old, home);
  assert.deepEqual(captured.posts?.[home], { owner: 'Jovian', source: null, loads: 1 });
  const staged = bring(old, 'stage', 'Jovian');
  assert.equal(supplyAt(staged, home, 'Jovian')!.staged, 1);
  assert.equal(staged.posts, old.posts);
  const over = bring({ ...staged, fronts: [{ ...staged.fronts[0]!, bar: 0.98 }] }, 'take', 'Jovian');
  assert.equal(over.posts?.[home]?.owner, 'Jovian');
  assert.equal(over.posts?.[home]?.loads, 2);
  assert.equal(over.fronts.length, 0);
  assert.equal(supplyAt(over, home, 'Jovian')!.staged, 0);
  assert.equal(bring(over, 'late'), over);
  const lostToTime = step({ ...old, fronts: [{ ...old.fronts[0]!, ends: HOUR_NOW + 1, bar: 0.92 }] }, HOUR_NOW + 1);
  assert.equal(holderOf(lostToTime, home), 'Jovian');
  assert.ok(!lostToTime.posts?.[home]);
});

test('a quiet post serves only neighbouring offensives. It stays home when attacked', () => {
  const war = build(start());
  const goal = 'nacre/gannet-sound',
    away = 'parch/salt-ladder';
  const targets = warWith(
    ...[goal, away].map((region) => ({ region, attacker: 'Crimson', defender: 'Jovian' }) as const),
  );
  assert.equal(launch({ ...war, fronts: [...war.fronts, ...targets.fronts] }, goal).supply, undefined);
  const free = { ...war, fronts: targets.fronts };
  assert.equal(launch(free, goal).supply, home);
  assert.equal(launch(free, away).supply, undefined);
  assert.equal(launch(free, goal, 'Jovian').supply, undefined);
  assert.equal(causeOf(free, goal, 'conquest', ['Crimson', 'Jovian']), 'sides');
  assert.equal(supplyAt(free, 'aurum/gantry-nine', 'Jovian'), null);
  assert.equal(supplyAt(free, 'raum/hub', 'Dorset'), null);
});

test('stores waiting on the Lattice survive on the winning side only. Nothing is installed on lost ground', () => {
  const region = 'nacre/breakwater';
  const war = warWith({ region, attacker: null, defender: 'Lattice', bar: 0.9, ends: null });
  const first = bring(war, 'a', 'Dorset', { region });
  assert.equal(supplyAt(first, region, 'Dorset')!.loads, 1);
  assert.equal(supplyAt(first, region, null), null);
  const saved = bring(first, 'b', 'Dorset', { region });
  assert.equal(saved.posts?.[region]?.owner, 'Dorset');
  assert.equal(saved.posts?.[region]?.loads, 2);
  const invaded = build(warWith({ ...front, attacker: 'Lattice' }));
  const over = step({ ...invaded, fronts: [{ ...invaded.fronts[0]!, bar: 0.99, ends: HOUR_NOW + 1 }] }, HOUR_NOW + 1);
  assert.equal(holderOf(over, home), 'Lattice');
  assert.equal(over.posts?.[home], undefined);
});

test('when every other region belongs to the same side, even its outermost route uses ground a single hop away', () => {
  for (const region of REGIONS.filter(hasGround)) {
    const war = warWith({ ...front, region });
    const first = bring({ ...war, held: 'C'.repeat(REGIONS.length) }, 'a', 'Crimson', { region });
    const source = bring(first, 'b', 'Crimson', { region }).posts?.[region]?.source;
    assert.ok(source && hasGround(source) && beside(region).includes(source) && source !== region);
  }
});
