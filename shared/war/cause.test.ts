import assert from 'node:assert/strict';
import { test } from 'node:test';
import { causeOf, kindsOf } from './cause.ts';
import { FIRST_HOLDERS, planetOf, PLANETS, REGIONS } from './galaxy.ts';
import { perksOf } from './perks.ts';
import { control, FACTIONS } from './war.ts';
import { HOUR_NOW, warWith } from './warForTests.ts';

const contest = { region: 'juniper/sower-fen', attacker: 'Dorset', defender: 'Jovian' } as const;

test('only a front has missions, and which kinds are up to whose front it is', () => {
  const war = warWith(
    contest,
    { region: 'tern/cold-harbor', attacker: 'Lattice', defender: 'Jovian' },
    { region: 'mire/hollow-reeds', attacker: null, defender: 'Lattice' },
  );
  assert.deepEqual(
    war.fronts.map((front) => kindsOf(front)),
    [['conquest'], ['hold', 'open', 'expedition'], ['open', 'hold', 'expedition']],
  );
  assert.equal(causeOf(war, 'cairn/stone-choir', 'open', ['Dorset']), 'quiet');
  assert.equal(causeOf(war, contest.region, 'expedition', ['Dorset']), 'quiet');
  assert.deepEqual(causeOf(war, 'tern/cold-harbor', 'expedition', ['Jovian', 'Crimson']), {
    front: HOUR_NOW,
    sides: null,
  });
  assert.equal(causeOf(war, contest.region, 'open', ['Dorset']), 'quiet', 'factions fight for command posts');
});

test('a front between factions is for all of one side, and one with the Lattice is for anyone', () => {
  const war = warWith(contest, { region: 'tern/cold-harbor', attacker: 'Lattice', defender: 'Jovian' });
  const asks = (pledges: Parameters<typeof causeOf>[3]) => causeOf(war, contest.region, 'conquest', pledges);
  const { holder } = control(war, 'juniper');
  const garrison = holder === 'Dorset' ? 'ours' : holder === 'Jovian' ? 'theirs' : null;
  assert.deepEqual(asks(['Dorset', 'Dorset']), {
    ...{ front: HOUR_NOW, sides: { ours: 'Dorset', theirs: 'Jovian', attacks: true, garrison } },
  });
  for (const pledges of [['Dorset', 'Jovian'], ['Crimson'], ['Dorset', null], [null], []] as const)
    assert.equal(asks(pledges), 'sides', JSON.stringify(pledges));
  assert.deepEqual(causeOf(war, 'tern/cold-harbor', 'hold', ['Dorset', 'Jovian', null]), {
    ...{ front: HOUR_NOW, sides: null, field: { region: 'contested', ours: 'Jovian' } },
  });
});

test('a faction’s planets give their squads one thing for each kind of land it controls', () => {
  const war = warWith();
  const controls = (faction: string) =>
    [...PLANETS.values()].filter(({ id }) => control(war, id).holder === faction).map(({ terrain }) => terrain);
  for (const faction of FACTIONS) {
    const kinds = new Set(controls(faction).filter((terrain) => terrain !== 'gas'));
    assert.deepEqual(new Set(perksOf(war, [faction])), kinds, faction);
  }
  assert.deepEqual(perksOf(war, [null]), []);
  const both = perksOf(war, ['Crimson', 'Jovian', 'Crimson']);
  assert.deepEqual(new Set(both), new Set([...perksOf(war, ['Crimson']), ...perksOf(war, ['Jovian'])]));
  assert.equal(new Set(both).size, both.length, 'no kind twice');
  // Half a planet is not enough: more than half of its regions are.
  assert.ok(REGIONS.every((region) => planetOf(region) && FIRST_HOLDERS.has(region)));
});

test('the same war decides the local army and strength for the field and the walls', () => {
  const region = 'tern/cold-harbor';
  const invasion = (bar: number) => warWith({ region, attacker: 'Lattice', defender: 'Saturnian', bar });
  const reclaim = (bar: number) => warWith({ region, attacker: null, defender: 'Lattice', bar });
  const order = (war: ReturnType<typeof warWith>) => {
    const ordered = causeOf(war, region, 'open', ['Jovian', 'Dorset']);
    assert.deepEqual(ordered, causeOf(war, region, 'hold', ['Jovian', 'Dorset']));
    assert.ok(typeof ordered !== 'string');
    return ordered.field;
  };
  assert.deepEqual(order(invasion(0.2)), { region: 'held', ours: 'Saturnian' });
  assert.deepEqual(order(invasion(0.5)), { region: 'contested', ours: 'Saturnian' });
  assert.deepEqual(order(invasion(0.9)), { region: 'lost', ours: 'Saturnian' });
  assert.deepEqual(order({ ...invasion(0.2), axis: { planet: 'tern', until: HOUR_NOW + 60, took: 0 } }), {
    region: 'axis',
    ours: 'Saturnian',
  });
  const since = (hours: number) => ({
    ...reclaim(0.2),
    news: [{ at: HOUR_NOW - hours, what: 'took', place: region, from: 'Crimson', by: 'Lattice' } as const],
  });
  assert.deepEqual(order(since(48)), { region: 'lost', ours: 'Crimson' });
  assert.deepEqual(order(since(49)), { region: 'overrun', ours: 'Jovian' });
  assert.deepEqual(order(reclaim(0.5)), { region: 'contested', ours: 'Jovian' });
  assert.deepEqual(order(reclaim(0.8)), { region: 'held', ours: 'Jovian' });
  const relief = reclaim(0.5);
  assert.deepEqual(
    order({ ...relief, fronts: relief.fronts.map((front) => ({ ...front, pushed: { ...front.pushed, Dorset: 12 } })) }),
    { region: 'contested', ours: 'Dorset' },
  );
});
