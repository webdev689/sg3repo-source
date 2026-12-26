import assert from 'node:assert/strict';
import { test } from 'node:test';
import type { Foundry } from '../armory.ts';
import { addVote, available, type Council, openCouncils, orderedAttack, type Proposal } from './council.ts';
import { hasGround, planetOf, REGIONS } from './galaxy.ts';
import { draws, occupied, targetable } from './territory.ts';
import { begin, FACTIONS, holderOf, holdings, isContest, report, step, type War } from './war.ts';
import { HOUR_NOW, warWith } from './warForTests.ts';

const council = (war: War, faction: Foundry) => war.councils![faction];
const close = (war: War) => step(war, council(war, 'Dorset').ends);

function vote(war: War, faction: Foundry, index: number, count = 1) {
  const { choices, opened } = council(war, faction);
  for (let cast = 0; cast < count; cast++) {
    const next = addVote(war, faction, opened, choices[index]!.region);
    assert.notEqual(next, war);
    war = next;
  }
  return war;
}

test('the same UTC ballot survives reloads, opens after muster, and upgrades a legacy war in place', () => {
  const start = begin(HOUR_NOW + 17);
  const { councils, ...legacy } = start;
  assert.ok(councils);
  assert.deepEqual(step(legacy, start.hour), start);
  assert.equal(step(start, start.hour), start);
  const later = step(start, HOUR_NOW + 23);
  for (const faction of FACTIONS) {
    const round: Council = councils[faction];
    assert.equal(round.opened, HOUR_NOW);
    assert.equal(round.ends, HOUR_NOW + 24);
    assert.equal(council(later, faction), round);
    assert.equal(new Set(round.choices.map((choice) => choice.region)).size, 3);
    assert.equal(new Set(round.choices.map((choice) => choice.aim)).size, 3);
    assert.ok(round.choices.every((option) => option.votes === 0 && available(start, faction, option)));
    const tomorrow = council(close(later), faction);
    assert.equal(tomorrow.opened, round.ends);
    assert.notDeepEqual(tomorrow.choices, round.choices);
    assert.deepEqual(tomorrow.previous, { opened: HOUR_NOW, region: null, total: 0, votes: 0, status: 'abstained' });
  }
});

test('the map verifies the promised majority change, reach, defender, ground, refuge, rest, Axis and active fronts', () => {
  const war = warWith();
  const gate: Proposal = { region: 'rusk/brass-gate', defender: 'Crimson', aim: 'control', votes: 0 };
  const legal = (change: Partial<War>, option: Partial<Proposal> = {}) =>
    available({ ...war, ...change }, 'Dorset', { ...gate, ...option });
  assert.ok(legal({}));
  assert.ok(legal({}, { region: 'tern/long-sound', aim: 'contest' }));
  assert.ok(legal({}, { region: 'kestrel/high-kite', defender: 'Jovian', aim: 'breach' }));
  assert.ok(
    !legal({ held: occupied(war, 'rusk/last-bore', 'Jovian') }),
    'two out of six cannot take control in one win',
  );
  assert.ok(!legal({ held: occupied(war, gate.region, 'Jovian') }));
  assert.ok(!legal({ held: occupied(war, gate.region, 'Lattice') }));
  assert.ok(!legal({}, { region: 'aurum/crown-spar', defender: 'Jovian', aim: 'contest' }));
  assert.ok(!legal({}, { region: 'rusk/invented' }));
  assert.ok(!legal({ held: war.held.replaceAll('D', 'S') }));
  assert.ok(!legal({ axis: { planet: 'rusk', until: HOUR_NOW + 60, took: 0 } }));
  assert.ok(!legal({ rests: { [gate.region]: HOUR_NOW + 1 } }));
  assert.ok(legal({ rests: { [gate.region]: HOUR_NOW } }));
  assert.ok(!legal(warWith({ region: gate.region, attacker: 'Lattice', defender: 'Crimson' })));
  const other = REGIONS.filter(
    (region) => hasGround(region) && holderOf(war, region) === 'Crimson' && planetOf(region)!.id !== 'rusk',
  );
  let reduced = war;
  while (holdings(reduced).get('Crimson')! > 13)
    reduced = { ...reduced, held: occupied(reduced, other.pop()!, 'Jovian') };
  assert.ok(legal(reduced));
  // One of thirteen regions is already being defended. The Council cannot put a second at risk.
  for (const attacker of ['Lattice', 'Jovian'] as const) {
    const { fronts } = warWith({ region: other[0]!, attacker, defender: 'Crimson' });
    const threatened = { ...reduced, fronts };
    assert.ok(!legal(threatened));
    assert.ok(targetable(threatened, 'Dorset', gate.region), 'the ordinary war still uses actual holdings');
  }
  reduced = { ...reduced, held: occupied(reduced, other.pop()!, 'Jovian') };
  assert.ok(!legal(reduced));
  assert.ok(targetable(reduced, 'Dorset', gate.region), 'ordinary attacks remain possible at twelve');
  while (holdings(reduced).get('Crimson')! > 9)
    reduced = { ...reduced, held: occupied(reduced, other.pop()!, 'Jovian') };
  assert.ok(targetable(reduced, 'Dorset', gate.region));
  reduced = { ...reduced, held: occupied(reduced, other.pop()!, 'Jovian') };
  assert.ok(!targetable(reduced, 'Dorset', gate.region));
  const empty = { ...war, held: war.held.replace(/./g, 'L') };
  assert.equal(council(close(empty), 'Dorset').choices.length, 0);
});

test('a defender reduced to twelve ground regions is spared at publication, voting, close and dispatch', () => {
  const start = begin(HOUR_NOW);
  const faction = 'Saturnian';
  const { opened, choices } = council(start, faction);
  const { region, defender } = choices[0]!;
  const shrink = (war: War) => {
    const regions = REGIONS.filter(
      (one) => hasGround(one) && holderOf(war, one) === defender && planetOf(one)!.id !== planetOf(region)!.id,
    );
    while (holdings(war).get(defender)! > 12) war = { ...war, held: occupied(war, regions.pop()!, faction) };
    assert.ok(targetable(war, faction, region));
    return war;
  };
  const reduced = shrink(start);
  const { councils: prior, ...map } = reduced;
  assert.ok(prior);
  const fresh = openCouncils(map);
  for (const each of FACTIONS) assert.ok(council(fresh, each).choices.every((choice) => choice.defender !== defender));
  assert.equal(addVote(reduced, faction, opened, region), reduced);
  const voted = vote(start, faction, 0);
  const atClose = step({ ...shrink(voted), hour: opened + 24 }, opened + 24);
  assert.equal(council(atClose, faction).previous?.status, 'lapsed');
  const atDispatch = orderedAttack(shrink(close(voted)), faction, [region]);
  assert.equal(atDispatch.region, undefined);
  assert.equal(council(atDispatch.war, faction).previous?.status, 'lapsed');
});

test('one vote changes just one count, a stale, blocked or unoffered target changes nothing', () => {
  const start = begin(HOUR_NOW);
  const { opened, choices } = council(start, 'Dorset');
  const { region } = choices[0]!;
  const counted = vote(start, 'Dorset', 0);
  assert.equal(choices[0]!.votes, 0);
  assert.equal(council(counted, 'Dorset').choices[0]!.votes, 1);
  assert.deepEqual({ ...counted, councils: start.councils! }, start);
  assert.equal(council(counted, 'Crimson'), council(start, 'Crimson'));
  assert.equal(addVote(start, 'Dorset', opened - 24, region), start);
  assert.equal(addVote(start, 'Dorset', opened + 24, region), start);
  assert.equal(addVote(start, 'Dorset', opened, 'raum/sol-court'), start);
  const blocked = { ...start, rests: { [region]: HOUR_NOW + 36 } };
  assert.equal(addVote(blocked, 'Dorset', opened, region), blocked);
  const stale = { ...start, hour: opened + 24 };
  assert.equal(addVote(stale, 'Dorset', opened, region), stale);
});

test('one vote is enough, ties use the published order regardless of arrival, and newer orders take priority', () => {
  const start = begin(HOUR_NOW);
  const tie = vote(vote(start, 'Saturnian', 1), 'Saturnian', 0);
  assert.deepEqual(tie, vote(vote(start, 'Saturnian', 0), 'Saturnian', 1));
  const queued = close(tie);
  const verdict = council(queued, 'Saturnian').previous!;
  assert.equal(verdict.status, 'queued');
  assert.equal(verdict.region, council(start, 'Saturnian').choices[0]!.region);
  assert.equal(verdict.total, 2);
  assert.equal(verdict.votes, 1);
  const newer = close(vote(queued, 'Saturnian', 1));
  assert.equal(council(newer, 'Saturnian').previous?.opened, HOUR_NOW + 24);
  assert.equal(council(newer, 'Saturnian').previous?.total, 1);
});

test('an order waits through an empty day, takes only a regular turn and cannot change the front’s strength', () => {
  const start = begin(HOUR_NOW);
  const supported = vote(start, 'Saturnian', 0);
  const region = council(start, 'Saturnian').choices[0]!.region;
  const queued = close(supported);
  assert.deepEqual(queued.fronts, close(start).fronts);
  const launched = close(queued);
  assert.deepEqual(council(launched, 'Saturnian').previous, {
    opened: HOUR_NOW,
    region,
    votes: 1,
    total: 1,
    status: 'launched',
  });
  const front = launched.fronts.find((each) => each.region === region)!;
  assert.equal(front.attacker, 'Saturnian');
  assert.equal(front.opened, HOUR_NOW + 48);
  assert.equal(front.ends, front.opened + 48);
  assert.equal(front.bar, 0.38, 'the dominated planet is dug in as usual');
  assert.equal(launched.fronts.filter(isContest).length, 2);
  assert.deepEqual(launched.recent, start.recent);
  assert.deepEqual(front.pushed, start.recent);
  assert.equal(council(launched, 'Saturnian').reserve, undefined);
  assert.equal(council(close(launched), 'Saturnian').previous?.status, 'abstained');
  assert.equal(council(step(vote(start, 'Jovian', 0), HOUR_NOW + 72), 'Jovian').previous?.status, 'lapsed');
});

/** Two ballots closed while Saturnian commanders waited. The campaign crosses its busy threshold at midnight. */
function twoBallots(start: number) {
  let war = begin(start);
  for (let day = 0; day < 2; day++) {
    for (const index of [0, 1, 2]) war = vote(war, 'Saturnian', index);
    war = step(war, start + (day === 0 ? 24 : 47));
  }
  return { ...war, recent: { ...war.recent, Crimson: 100_000 } };
}

test('only an additional attack can spend the older order, and the reserve expires at its original deadline', () => {
  const war = twoBallots(HOUR_NOW);
  const after = close(war);
  const { previous, reserve } = council(after, 'Saturnian');
  assert.equal(previous?.opened, HOUR_NOW + 24);
  assert.equal(previous?.status, 'launched');
  assert.equal(reserve?.opened, HOUR_NOW);
  assert.equal(reserve?.status, 'queued');
  const fronts = after.fronts.filter((front) => front.attacker === 'Saturnian');
  assert.deepEqual(
    fronts.map((front) => front.region),
    [previous.region],
  );
  const expired = close(after);
  assert.equal(council(expired, 'Saturnian').reserve, undefined);
  assert.equal(council(expired, 'Saturnian').previous?.status, 'abstained');
  assert.deepEqual(step(war, HOUR_NOW + 72), expired);
});

test('two simultaneous regular turns use different ballots, newest first and each at most once', () => {
  const start = HOUR_NOW + 96;
  const before = twoBallots(start);
  const after = close(before);
  const { previous, reserve } = council(after, 'Saturnian');
  assert.equal(previous?.opened, start + 24);
  assert.equal(reserve?.opened, start);
  assert.equal(previous?.status, 'launched');
  assert.equal(reserve?.status, 'launched');
  const attacks = after.fronts.filter((front) => front.attacker === 'Saturnian');
  assert.deepEqual(
    attacks.map((front) => front.region),
    [previous.region, reserve.region],
  );
  assert.ok(attacks.every((front) => front.opened === start + 48));
  assert.equal(after.fronts.filter(isContest).length, 6);
  assert.deepEqual(
    orderedAttack(
      after,
      'Saturnian',
      attacks.map((front) => front.region),
    ),
    { war: after },
  );
  assert.deepEqual(step(before, start + 72), close(after));
});

test('at close and on the actual turn, invalid leaders yield to backed alternatives only', () => {
  const start = begin(HOUR_NOW);
  const faction = 'Saturnian';
  const [leader, second] = council(start, faction).choices;
  const voted = vote(vote(start, faction, 0, 3), faction, 1);
  const block = (war: War) => ({ ...war, rests: { ...war.rests, [leader!.region]: HOUR_NOW + 50 } });
  const early = close(block(voted));
  assert.equal(council(early, faction).previous?.region, second!.region);
  assert.equal(council(early, faction).previous?.total, 4);
  const late = close(block(close(voted)));
  assert.deepEqual(council(late, faction).previous, {
    opened: HOUR_NOW,
    region: second!.region,
    votes: 1,
    total: 4,
    status: 'launched',
  });
  const none = close(block(vote(start, faction, 0)));
  assert.equal(council(none, faction).previous?.status, 'lapsed');
  assert.deepEqual(none.fronts, close(block(start)).fronts);
});

test('simultaneous councils cannot gang up on a full defender or seize another faction’s turn', () => {
  let war = begin(HOUR_NOW);
  for (const faction of FACTIONS) for (const index of [0, 1, 2]) war = vote(war, faction, index);
  war = step(war, HOUR_NOW + 48);
  for (const faction of FACTIONS) {
    const fights = war.fronts.filter((front) => isContest(front) && [front.attacker, front.defender].includes(faction));
    assert.equal(fights.length, 1);
    const previous = council(war, faction).previous!;
    if (previous.status === 'launched') {
      assert.equal(fights[0]!.attacker, faction);
      assert.equal(fights[0]!.region, previous.region);
    } else assert.equal(previous.status, 'queued');
  }
});

test('catch-up crosses the same elections as hourly reads and never launches a forgotten order', () => {
  const start = begin(HOUR_NOW);
  const voted = vote(start, 'Saturnian', 0);
  let hourly = voted;
  for (let hour = 1; hour <= 120; hour++) hourly = step(hourly, HOUR_NOW + hour);
  assert.deepEqual(step(voted, HOUR_NOW + 120), hourly);
  assert.deepEqual(JSON.parse(JSON.stringify(hourly)), hourly);
  assert.deepEqual(step(voted, HOUR_NOW + 24 * 100), step(start, HOUR_NOW + 24 * 100));
});

test('one supporter and thousands get identical combat, fronts, influence and odds', () => {
  const start = begin(HOUR_NOW);
  const few = close(close(vote(start, 'Saturnian', 0)));
  const many = close(close(vote(start, 'Saturnian', 0, 5000)));
  assert.equal(council(many, 'Saturnian').previous?.total, 5000);
  assert.deepEqual({ ...many, councils: few.councils! }, few);
});

test('through quiet, busy and uneven campaigns, new orders share normal slots and most choices stay legal', () => {
  for (const missions of [0, 1, 4, 16, 60]) {
    let war = begin(HOUR_NOW);
    let listed = 0,
      legal = 0,
      launches = 0,
      sequence = 0;
    const draw = draws(123456);
    for (let hour = 0; hour < 24 * 14; hour++) {
      if (hour % 24 === 0)
        for (const faction of FACTIONS) {
          const ballot = council(war, faction);
          for (const [index, option] of ballot.choices.entries()) {
            assert.ok(available(war, faction, option));
            war = vote(war, faction, index, 3 - index);
          }
        }
      for (let won = 0; won < missions; won++) {
        const faction = missions === 16 && draw() < 0.75 ? 'Crimson' : FACTIONS[Math.floor(draw() * 4)]!;
        const choices = war.fronts.filter(
          (front) => !isContest(front) || [front.attacker, front.defender].includes(faction),
        );
        const front = choices[Math.floor(draw() * choices.length)];
        if (!front) continue;
        war = report(war, {
          region: front.region,
          opened: front.opened,
          id: String(sequence++),
          level: Math.floor(5 * draw()),
          out: draw() < 0.82,
          pledges: [faction],
        }).war;
      }
      if (hour % 24 === 23)
        for (const faction of FACTIONS)
          for (const option of council(war, faction).choices) {
            listed++;
            if (available(war, faction, option)) legal++;
          }
      war = step(war, war.hour + 1);
      assert.equal(new Set(war.fronts.map((front) => front.region)).size, war.fronts.length);
      for (const faction of FACTIONS) {
        const order = council(war, faction).previous;
        if (order?.status !== 'launched') continue;
        const front = war.fronts.find((front) => front.region === order.region && front.opened === war.hour);
        if (!front) continue;
        launches++;
        assert.equal(front.attacker, faction);
        assert.ok(holdings(war).get(front.defender)! > 12);
        assert.notEqual(war.axis?.planet, planetOf(front.region)!.id);
      }
    }
    assert.ok(launches > 0, `no turnout had an effect with ${missions} wins per hour`);
    assert.ok(legal > listed * 0.75, `only ${legal} of ${listed} options still legal with ${missions} wins per hour`);
  }
});
