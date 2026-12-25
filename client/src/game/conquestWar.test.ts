import assert from 'node:assert/strict';
import { test } from 'node:test';
import { HOUR_NOW, warWith } from '../../../shared/war/warForTests.ts';
import { PLANETS } from '../../../shared/war/galaxy.ts';
import { barred, fightAt, fightsOf, groundBits, ours, standing, tidings } from './conquestWar.ts';

const contest = { region: 'rusk/last-bore', attacker: 'Crimson', defender: 'Dorset' } as const;
const landing = { region: 'juniper/loom-valley', attacker: 'Jovian', defender: 'Saturnian' } as const;
const descent = { region: 'nacre/east-pier', attacker: 'Lattice', defender: 'Crimson' } as const;
const retake = { region: 'nacre/breakwater', attacker: null, defender: 'Lattice', ends: null } as const;
const told = (pledge: 'Crimson' | 'Dorset' | null = 'Crimson') => ({
  war: warWith({ ...landing, ends: HOUR_NOW + 9 }, descent, retake, { ...contest, ends: HOUR_NOW + 40 }),
  hour: HOUR_NOW,
  pledge,
});

test('with no war told, nothing is known of any planet or region', () => {
  for (const theater of [null, undefined]) {
    assert.equal(standing(theater, 'rusk'), undefined);
    assert.equal(fightAt(theater, contest.region), undefined);
    assert.deepEqual(groundBits(theater, 'rusk'), { held: 0, attacked: 0 });
  }
  assert.equal(standing(told(), 'raum'), undefined, 'and Raum is safe from it');
});

test('a planet stands as its regions are held, whoever has the most of it first', () => {
  const juniper = standing(told(), 'juniper')!;
  assert.deepEqual([juniper.state, juniper.holder, juniper.shares], ['Dominated', 'Saturnian', [['Saturnian', 6]]]);
  const nacre = standing(told(), 'nacre')!;
  assert.deepEqual([nacre.state, nacre.holder], ['Contested', null]);
  assert.deepEqual(nacre.shares[0], ['Crimson', 2]);
  assert.equal(
    nacre.shares.reduce((sum, [, count]) => sum + count, 0),
    PLANETS.get('nacre')!.regions.length,
  );
  assert.deepEqual(
    nacre.fights.map(({ clash }) => clash),
    ['incursion', 'reclaim'],
  );
});

test('an attack comes from the attacker own land on the planet, or else from the planet beside it they hold most of', () => {
  const theater = told();
  assert.equal(fightAt(theater, contest.region)!.source, undefined, 'Crimson holds land on Rusk');
  const { source } = fightAt(theater, landing.region)!;
  assert.ok(source && PLANETS.get('juniper')!.borders.includes(source), 'Jovian holds none on Juniper');
  assert.equal(fightAt(theater, retake.region)!.source, undefined, 'and all four factions come from nowhere');
});

test('the Axis is told apart from what else the Lattice does', () => {
  const theater = told();
  const war = { ...theater.war, axis: { planet: 'nacre', until: HOUR_NOW + 60 } } as typeof theater.war;
  assert.equal(fightAt({ ...theater, war }, descent.region)!.clash, 'axis');
  assert.equal(standing({ ...theater, war }, 'nacre')!.axis, true);
  assert.equal(standing({ ...theater, war }, 'rusk')!.axis, false);
});

test('the player own fronts come first, then whichever closes soonest, and what never closes last', () => {
  const regions = (pledge: 'Crimson' | null) => fightsOf(told(pledge)).map(({ front }) => front.region);
  assert.deepEqual(regions('Crimson'), [contest.region, descent.region, landing.region, retake.region]);
  assert.deepEqual(regions(null), [landing.region, contest.region, descent.region, retake.region]);
  assert.equal(ours(fightAt(told(), landing.region)!, 'Crimson'), false);
});

test('a mission is flown only at a front, and at a contest only for one of its sides', () => {
  assert.equal(barred(told(), contest.region), undefined);
  assert.equal(barred(told('Dorset'), contest.region), undefined);
  assert.equal(barred(told(), landing.region), 'Jovian and Saturnian only');
  assert.equal(barred(told(null), landing.region), 'Join a faction first');
  assert.equal(barred(told(null), descent.region), undefined, 'anyone may stop the Lattice');
  assert.equal(barred(told(), 'rusk/brass-gate'), 'No fighting here');
});

test('the globe is told who holds each region and who attacks it, three bits a region', () => {
  const slot = (bits: number, region: string) =>
    Math.floor(bits / 8 ** PLANETS.get('nacre')!.regions.indexOf(region)) % 8;
  const { held, attacked } = groundBits(told(), 'nacre');
  assert.deepEqual([slot(held, retake.region), slot(attacked, retake.region)], [5, 6]);
  assert.deepEqual([slot(held, descent.region), slot(attacked, descent.region)], [1, 5]);
  assert.equal(slot(attacked, 'nacre/salt-orchard'), 0);
});

test('the deck hears of the Axis and of land the player faction won or lost, once', () => {
  const was = told().war;
  const since = { at: HOUR_NOW + 1 };
  const news = [
    { ...since, what: 'took', place: contest.region, by: 'Crimson', from: 'Dorset' },
    { ...since, what: 'held', place: descent.region, by: 'Crimson', from: 'Lattice' },
    { ...since, what: 'arrived', place: 'nacre', by: 'Lattice', from: null },
    { ...since, what: 'took', place: landing.region, by: 'Jovian', from: 'Saturnian' },
    { ...since, what: 'saved', place: retake.region, by: 'Jovian', from: 'Dorset' },
  ] as const;
  const theater = { ...told(), war: { ...was, news } };
  const heard = (pledge: 'Crimson' | 'Dorset' | null) => tidings(was, { ...theater, pledge }).map(({ place }) => place);
  assert.deepEqual(heard('Crimson'), [contest.region, 'nacre']);
  assert.deepEqual(heard(null), ['nacre']);
  assert.deepEqual(heard('Dorset'), [contest.region, 'nacre'], 'the newest two');
  const saved = { ...theater, war: { ...was, news: news.slice(4) }, pledge: 'Dorset' } as const;
  assert.deepEqual(tidings(was, saved), [news[4]], 'land of theirs that another saved is theirs no more');
  assert.deepEqual(tidings(theater.war, theater), []);
});
