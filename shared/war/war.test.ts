import assert from 'node:assert/strict';
import { test } from 'node:test';
import { LIVE } from '../minds/live.ts';
import { hasGround, planetOf, REGIONS } from './galaxy.ts';
import {
  begin,
  control,
  FACTIONS,
  type Front,
  holderOf,
  holdings,
  INFLUENCE,
  isContest,
  report,
  type Result,
  shares,
  step,
  tide,
  type War,
  weight,
} from './war.ts';

const START = 480_000;
const fronts = {
  contest: isContest,
  incursion: (front: Front) => front.attacker === 'Lattice',
  reclaim: (front: Front) => front.attacker === null,
};
const find = (war: War, kind: keyof typeof fronts) => war.fronts.find(fronts[kind])!;
const still = (war: War, { region, opened }: Front) =>
  war.fronts.find((front) => front.region === region && front.opened === opened);

let told = 0;
const mission = (front: Front, pledges: Result['pledges'], more: Partial<Result> = {}): Result => ({
  ...{ id: `mission-${told++}`, region: front.region, opened: front.opened, level: 1, out: true, pledges },
  ...more,
});
/** Flies missions there until the front is settled. */
function carry(war: War, front: Front, pledges: Result['pledges']): War {
  for (let flown = 0; flown < 60 && still(war, front); flown++) war = report(war, mission(front, pledges)).war;
  assert.equal(still(war, front), undefined, 'the front was never settled');
  return war;
}

test('every faction is at war with another and the Lattice comes for land, from the first hour on', () => {
  let war = begin(START);
  for (let hour = 0; hour < 24 * 30; hour++) {
    for (const faction of FACTIONS) {
      const own = war.fronts.filter((front) => isContest(front) && [front.attacker, front.defender].includes(faction));
      assert.ok(own.length > 0, `${faction} has nobody to fight in hour ${hour}`);
    }
    assert.ok(war.fronts.filter((front) => !isContest(front)).length >= 2, `the Lattice is nowhere in hour ${hour}`);
    const places = war.fronts.map(({ region }) => region);
    assert.equal(new Set(places).size, places.length, 'two fronts share a region');
    assert.ok(places.every(hasGround), 'a front has no ground to land on');
    war = step(war, war.hour + 1);
  }
});

test('the war is the same however often it is looked at', () => {
  let hourly = begin(START);
  for (let hour = 1; hour <= 200; hour++) hourly = step(hourly, START + hour);
  assert.deepEqual(step(begin(START), START + 200), hourly);
  assert.deepEqual(JSON.parse(JSON.stringify(hourly)), hourly, 'it is kept as JSON');
  assert.equal(step(hourly, START + 150), hourly, 'it never goes back');
});

test('an attack is won by the side whose commanders fight for it, and the region is left alone after', () => {
  const war = begin(START),
    front = find(war, 'contest'),
    [attacker, defender] = [front.attacker, front.defender] as [(typeof FACTIONS)[number], (typeof FACTIONS)[number]];
  const taken = carry(war, front, [attacker]);
  assert.equal(holderOf(taken, front.region), attacker);
  assert.deepEqual(
    { ...taken.news[0], at: 0 },
    { at: 0, what: 'took', place: front.region, by: attacker, from: defender },
  );
  const kept = carry(war, front, [defender, defender]);
  assert.equal(holderOf(kept, front.region), defender);
  assert.equal(kept.news[0]?.what, 'held');
  for (let later = taken, hour = 0; hour < 30; hour++, later = step(later, later.hour + 1))
    assert.ok(!later.fronts.some(({ region }) => region === front.region), 'it is attacked again at once');
});

test('only the two factions at war fight over a region between them, and never side by side', () => {
  const war = begin(START),
    front = find(war, 'contest'),
    outsider = FACTIONS.find((faction) => faction !== front.attacker && faction !== front.defender)!;
  const sides = [front.attacker, front.defender] as Result['pledges'];
  for (const pledges of [[outsider], sides, [sides[0]!, outsider], []])
    assert.deepEqual(report(war, mission(front, pledges)), { war, moved: 0 }, pledges.join());
});

test('a mission counts once, on the front it was flown on, and for half with nobody left to get out', () => {
  const war = begin(START),
    front = find(war, 'incursion'),
    first = mission(front, ['Dorset']);
  const once = report(war, first);
  assert.ok(once.moved < 0, 'the Lattice is pushed back');
  assert.deepEqual(
    report(once.war, first),
    { war: once.war, moved: once.moved },
    'told twice, it is answered the same',
  );
  assert.equal(report(war, mission(front, ['Dorset'], { opened: front.opened - 1 })).moved, 0);
  assert.equal(report(war, mission(front, ['Dorset'], { region: 'raum/sol-court' })).moved, 0);
  const left = report(war, mission(front, ['Dorset'], { out: false }));
  assert.ok(Math.abs(left.moved * 2 - once.moved) < 1e-9, `${left.moved} is not half of ${once.moved}`);
});

test('a mission is worth the same however many fly it, and more the harder it is', () => {
  const sum = (tally: ReturnType<typeof shares>) => FACTIONS.reduce((all, faction) => all + tally[faction], 0);
  for (const [level, influence] of INFLUENCE.entries())
    for (const pledges of [['Crimson'], ['Crimson', 'Jovian', 'Jovian'], ['Dorset', 'Dorset', 'Dorset', 'Dorset']])
      assert.ok(Math.abs(sum(shares({ level, out: true, pledges: pledges as Result['pledges'] })) - influence) < 1e-9);
  assert.equal(shares({ level: 1, out: true, pledges: ['Crimson', 'Jovian', 'Jovian', 'Jovian'] }).Jovian, 75);
  assert.ok(INFLUENCE.every((influence, level) => influence > (INFLUENCE[level - 1] ?? 0)));
});

test('a region nobody defends falls to the Lattice in a day, and any faction may save it', () => {
  const war = begin(START),
    front = find(war, 'incursion');
  const lost = step(war, START + 26);
  assert.equal(still(lost, front), undefined);
  assert.equal(holderOf(lost, front.region), 'Lattice');
  const holder = front.defender as (typeof FACTIONS)[number],
    other = FACTIONS.find((faction) => faction !== holder)!;
  assert.equal(holderOf(carry(war, front, [other]), front.region), other, 'whoever saved it alone has it');
  assert.equal(
    holderOf(carry(war, front, [holder, other, other]), front.region),
    holder,
    'its holders did their share',
  );
  const news = (after: War) => after.news.map(({ what, by: whose, from }) => [what, whose, from])[0];
  assert.deepEqual(news(carry(war, front, [other])), ['saved', other, holder], 'its holders are told who has it now');
  assert.deepEqual(news(carry(war, front, [holder])), ['held', holder, 'Lattice']);
  // Commanders of no faction may, for those who have it.
  assert.deepEqual(news(carry(war, front, [])), ['held', holder, 'Lattice']);
  const contest = find(war, 'contest');
  assert.equal(report(war, mission(contest, [])).moved, 0);
});

test('a place half taken back that everybody leaves is given up on, unless it comes free by itself', () => {
  let war = begin(START);
  const front = find(war, 'reclaim');
  while (still(war, front)!.bar < 0.5) war = report(war, mission(front, ['Jovian'])).war;
  const free = step(war, START + 240);
  assert.equal(still(free, front), undefined);
  assert.ok(
    FACTIONS.some((faction) => faction === holderOf(free, front.region)),
    'the Lattice is spread thin',
  );
  const thin = { ...war, held: war.held.replace(/L/g, 'C') },
    late = START + 8 + 72;
  assert.ok(still(step(thin, late - 1), front));
  assert.equal(still(step(thin, late), front), undefined);
  assert.equal(holderOf(step(thin, late), front.region), front.defender === 'Lattice' ? 'Crimson' : null);
});

test('what is won back from the Lattice goes to the faction that did the most for it', () => {
  const war = begin(START),
    front = find(war, 'reclaim');
  assert.equal(holderOf(carry(war, front, ['Jovian', 'Jovian', 'Dorset']), front.region), 'Jovian');
});

test('a faction outnumbered in the field moves its fronts further, and nobody is for a single mission', () => {
  let war = begin(START);
  assert.deepEqual(
    FACTIONS.map((faction) => weight(war, faction)),
    [1, 1, 1, 1],
  );
  for (let flown = 0; flown < 300; flown++) {
    const front = find(war, 'incursion') ?? find(war, 'reclaim');
    if (front) war = report(war, mission(front, ['Crimson'])).war;
    if (!front || flown % 8 === 0) war = step(war, war.hour + 1);
  }
  assert.equal(weight(war, 'Crimson'), 1);
  assert.ok(weight(war, 'Dorset') > 1.5 && weight(war, 'Dorset') <= 4, String(weight(war, 'Dorset')));
});

test('the larger of two factions is stretched thin, and a planet all of one faction’s is dug in', () => {
  const war = begin(START),
    front = find(war, 'contest');
  const all = (faction: string) => ({ ...war, held: war.held.replace(/./g, faction[0]!) });
  assert.ok(tide(all(front.defender!), front) > 0, 'its attackers are favoured');
  assert.ok(tide(all(front.attacker!), front) < 0, 'its defenders are favoured');
  const whole = all('Crimson');
  assert.deepEqual(control(whole, 'tern'), { state: 'Dominated', holder: 'Crimson' });
  assert.deepEqual(control(war, 'tern'), { state: 'Controlled', holder: 'Crimson' });
  assert.deepEqual(control(war, 'rusk'), { state: 'Contested', holder: null });
  assert.deepEqual(control({ held: war.held.replace(/./g, '-') }, 'rusk'), { state: 'Unclaimed', holder: null });
});

test('the Axis comes on a Friday evening for one planet, and goes when its regions are lost or saved', () => {
  let war = begin(START);
  while (!war.axis) war = step(war, war.hour + 1);
  const came = new Date(war.hour * 3_600_000);
  assert.deepEqual([came.getUTCDay(), came.getUTCHours()], [5, 18]);
  const { planet } = war.axis,
    there = () => war.fronts.filter((front) => fronts.incursion(front) && planetOf(front.region)!.id === planet);
  assert.equal(there().length, 3);
  assert.equal(war.news.find(({ what }) => what === 'arrived')?.place, planet);
  for (const front of there()) war = carry(war, front, ['Saturnian']);
  assert.equal(war.axis, null, 'the final mission lifts the exclusion immediately');
  assert.equal(war.news.find(({ what }) => what === 'repelled')?.at, war.hour);
  war = step(war, war.hour + 1);
  assert.equal(war.axis, null);
  assert.equal(war.news.find(({ what }) => what === 'repelled')?.place, planet);
  assert.equal(war.news.filter(({ what }) => what === 'repelled').length, 1);
});

test('the Axis comes every Friday however much the Lattice has, and is not driven off by losing to it', () => {
  let war = begin(START),
    came = 0,
    driven = 0;
  for (let hour = 1; hour <= 52 * 168; hour++) {
    war = step(war, START + hour);
    const now = war.news.filter(({ at: when }) => when === war.hour).map(({ what }) => what);
    came += Number(now.includes('arrived'));
    driven += Number(now.includes('repelled'));
    // The most the war itself means it to have, which is one region over a third.
    assert.ok(holdings(war).get('Lattice')! <= 0.34 * 164, `the Lattice has ${holdings(war).get('Lattice')}`);
  }
  assert.deepEqual([came, driven], [52, 0], 'nobody was there to drive it off');
});

test('while the Axis is over a planet no other attack is there, and it is gone after its three days', () => {
  let war = begin(START),
    came = 0;
  // Busy enough for the Lattice to have up to three attacks open at once.
  for (let hour = 1; hour <= 26 * 168; hour++) {
    const before = war.axis;
    war = step(war, START + hour);
    const { axis } = war;
    if (axis) {
      if (axis.planet !== before?.planet || axis.until !== before.until) came++;
      const there = war.fronts.filter(({ region }) => planetOf(region)!.id === axis.planet).filter(fronts.incursion);
      assert.ok(
        there.length <= 3 && there.every(({ opened }) => opened === axis.until - 72),
        `hour ${hour}: ${axis.planet}`,
      );
      assert.ok(war.hour < axis.until, `hour ${hour}: over ${axis.planet} with no time left`);
    }
    for (let flown = 0; flown < 12; flown++) {
      const front = war.fronts[(hour * 7 + flown * 5) % war.fronts.length]!;
      const holder = front.attacker && front.attacker !== 'Lattice' ? front.attacker : FACTIONS[(hour + flown) % 4]!;
      war = report(war, mission(front, [holder])).war;
    }
  }
  assert.equal(came, 26);
});

test('the Axis comes to a planet the Lattice leaves alone, and to an attacked one only where all are', () => {
  let war = begin(START);
  while (war.hour % 168 !== 41) war = step(war, war.hour + 1);
  const places = new Map(REGIONS.filter(hasGround).map((region) => [planetOf(region)!.id, region]));
  const raids = [...places.values()].map((region) => ({ ...find(war, 'incursion'), region, ends: null }));
  const comesTo = (fronts: Front[]) => step({ ...war, rests: {}, fronts }, war.hour + 1).axis?.planet;
  assert.ok(comesTo(raids), 'it stays away');
  for (const planet of ['tern', 'rusk'])
    assert.equal(comesTo(raids.filter(({ region }) => planetOf(region)!.id !== planet)), planet);
});

test('a year nobody plays leaves every faction its land and the Lattice at bay', () => {
  let war = begin(START);
  for (let day = 1; day <= 365; day++) {
    war = step(war, START + day * 24);
    const held = holdings(war);
    for (const faction of FACTIONS) assert.ok(held.get(faction)! >= 12, `${faction} has ${held.get(faction)}`);
    assert.ok(held.get('Lattice')! <= 164 * 0.4, `the Lattice has ${held.get('Lattice')}`);
  }
});

test('where the Lattice does well it comes for more often, no more in all, and only once it is let', (context) => {
  context.after(() => {
    LIVE.lattice = false;
  });
  const liked = new Set(REGIONS.filter((_region, index) => index % 2));
  const favours = Object.fromEntries(REGIONS.map((region) => [region, liked.has(region) ? 2 : 0.5]));
  const play = (war: War) => {
    const opened = new Set<string>();
    for (let hour = 0; hour < 24 * 60; hour++) {
      for (const front of war.fronts.filter(fronts.incursion))
        if (planetOf(front.region)!.id !== war.axis?.planet) opened.add(front.region + ' ' + front.opened);
      war = step(war, war.hour + 1);
    }
    return { war, opened: [...opened].map((one) => one.split(' ')[0]!) };
  };
  const wars = Array.from({ length: 12 }, (_war, index) => begin(START + index * 1009));
  const plain = wars.map(play);
  for (const [index, war] of wars.slice(0, 2).entries()) {
    const { favours: kept, ...rest } = play({ ...war, favours }).war;
    assert.deepEqual([rest, kept], [plain[index]!.war, favours], 'to the bit');
  }
  LIVE.lattice = true;
  assert.deepEqual(play(wars[0]!), plain[0], 'nor does it do anything where it has learned nothing');
  const led = wars.map((war) => play({ ...war, favours }));
  const all = (games: typeof plain) => games.flatMap(({ opened }) => opened);
  const share = (games: typeof plain) => all(games).filter((region) => liked.has(region)).length / all(games).length;
  assert.ok(share(led) > share(plain) + 0.1, [share(led), share(plain)].join());
  assert.ok(Math.abs(all(led).length / all(plain).length - 1) < 0.15, [all(led).length, all(plain).length].join());
});
