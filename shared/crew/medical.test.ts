import assert from 'node:assert/strict';
import { test } from 'node:test';
import { sent } from './crewForTests.ts';
import {
  advanceEffects,
  diagnose,
  type Effect,
  effectFor,
  limbs,
  poolOf,
  risks,
  type Seen,
  TICKETS,
} from './medical.ts';

const one = { id: 's1-1', call: 'Vale', name: 'Ivo Moss' };
const range = (length: number) => Array.from({ length }, (_none, index) => index);

test('the risks are the Game Design’s: its own example, the cap, and those who did not walk out', () => {
  assert.deepEqual(risks(sent(one, { damage: 100, downs: 1 })), { death: 0, limb: 0, injury: 35 });
  assert.equal(risks(sent(one, { damage: 55, maxHp: 110 })).injury, 10, 'of the health they went down with');
  assert.equal(risks(sent(one, { damage: 400 })).injury, 75);
  assert.deepEqual(risks(sent(one, { status: 'carried' })), { death: 10, limb: 10, injury: 81 });
  assert.deepEqual(risks(sent(one, { status: 'left' })), { death: 50, limb: 25, injury: 37.5 });
});

test('forty thousand of each come out as often as the risks say', () => {
  const sites = new Set<string>();
  for (const status of ['carried', 'left', 'standing'] as const) {
    const who = sent(one, { status, damage: 100, downs: 1 });
    const { death, limb, injury } = risks(who);
    const seen = { fit: 0, injured: 0, bionic: 0, repair: 0, dead: 0 };
    for (const mission of range(40_000)) {
      const found = diagnose(who, [], `${status}-${mission}`, 0);
      seen[found.outcome]++;
      if (found.limb) sites.add(found.limb);
    }
    const near = (count: number, all: number, want: number) =>
      assert.ok(Math.abs((100 * count) / all - want) < 1, `${status}: ${count} of ${all} for ${want}`);
    near(seen.dead, 40_000, death);
    near(seen.injured, 40_000, injury);
    near(seen.bionic, 40_000 - seen.dead, limb);
    assert.equal(seen.repair, 0);
    if (status !== 'standing') assert.equal(seen.fit, 0, 'no one left or carried is unscathed');
  }
  assert.equal(sites.size, limbs.length);
});

test('an injury is named for what did it and where', () => {
  const name = (cause: string, site = '') =>
    range(200)
      .map((mission) => diagnose(sent(one, { damage: 400, cause, site }), [], String(mission), 0))
      .find(({ outcome }) => outcome === 'injured')!.injury;
  assert.deepEqual(
    [name(''), name('bullet', 'knee'), name('Plasma'), name('fire'), name('claw'), name('bullet', 'chest')],
    ['Temporary injury', 'Fractured leg', 'Burn', 'Burn', 'Deep cut', 'Broken ribs'],
  );
  assert.deepEqual(
    [name('bullet', 'head'), name('bullet', 'shoulder'), name('bullet')],
    ['Concussion', 'Shoulder wound', 'Temporary injury'],
  );
});

test('the limb that was hit is the one lost, and a bionic one is mended', () => {
  const lose = (bionics: string[], how = {}) =>
    range(400)
      .map((mission) => diagnose(sent(one, { status: 'left', ...how }), bionics, String(mission), 0))
      .find(({ limb }) => limb)!;
  assert.deepEqual(lose([], { site: 'Left arm' }), {
    ...{ outcome: 'bionic', limb: 'left arm', injury: 'Bionic fitting, left arm' },
  });
  assert.deepEqual(lose(['right leg'], { limb: 'right leg' }), {
    ...{ outcome: 'repair', limb: 'right leg', injury: 'Bionic repair, right leg' },
  });
});

test('every ticket of every pool gives the effect it was approved for', () => {
  const drawn = (pool: Parameters<typeof effectFor>[0]) => {
    const counts: Record<string, number> = {};
    for (const ticket of range(TICKETS)) {
      const effect = effectFor(pool, ticket, 'relay');
      const key = effect ? `${effect.id}/${effect.remaining}` : 'none';
      counts[key] = (counts[key] ?? 0) + 1;
    }
    return counts;
  };
  assert.deepEqual(drawn('B'), {
    ...{ 'B1/4': 35, 'B2/3': 60, 'B3/3': 25, 'B3/4': 35, 'B4/3': 40, 'B5/4': 30, 'B6/5': 40, 'B7/1': 65 },
    ...{ 'B7/2': 75, 'B8/2': 25, none: 370 },
  });
  assert.deepEqual(drawn('E1'), { 'E1/2': 15, 'E1/4': 40, 'E1/5': 35, none: 710 });
  assert.deepEqual(drawn('E2'), { 'E2/1': 35, 'E2/2': 35, none: 730 });
  assert.deepEqual(drawn('E3'), { 'E3/1': 35, 'E3/2': 35, none: 730 });
  assert.deepEqual(drawn('E4'), { 'E4/3': 90, 'E4/5': 70, none: 640 });
  assert.deepEqual(drawn('E5'), { 'E5/1': 20, 'E5/2': 25, 'E5/3': 40, none: 715 });
  assert.deepEqual(drawn('E6'), { 'E6/2': 20, 'E6/3': 35, 'E6/4': 45, none: 700 });
  assert.deepEqual(drawn('E7'), { 'E7/1': 120, none: 680 });
  assert.equal(effectFor('B', 0, 'relay', 'left arm')!.limb, 'left arm');
});

test('the first thing that happened to someone is the only one that may stay with them', () => {
  const seen = (how: Partial<Seen> = {}): Seen => ({
    ...{ status: 'standing', downs: 0, rescued: [], lastStand: false, outcome: 'fit', ...how },
  });
  const hurt = seen({ status: 'carried', outcome: 'injured' });
  const dead = seen({ status: 'left', outcome: 'dead' });
  const hero = seen({ rescued: ['s2-2'], lastStand: true });
  const last = seen({ lastStand: true });
  assert.equal(poolOf(dead, [dead, hero], true), null);
  assert.equal(poolOf(seen({ outcome: 'repair' }), [dead], true), 'B');
  assert.deepEqual(
    [hurt, seen({ status: 'left', outcome: 'injured' }), seen({ outcome: 'injured' })].map((each) =>
      poolOf(each, [each, dead], false),
    ),
    ['E1', 'E2', 'E3'],
  );
  assert.equal(poolOf(hero, [hero, dead], true), 'E4');
  assert.equal(poolOf(hero, [hero, hurt], true), 'E5');
  assert.equal(poolOf(last, [last, hurt], true), 'E6');
  assert.equal(poolOf(last, [last], true), 'E7', 'no one stood alone who went alone');
  assert.equal(poolOf(last, [last], false), null);
  assert.equal(poolOf(seen(), [seen(), seen({ downs: 1 })], true), null);
});

test('one short effect and one long one are held at a time, each a deployment shorter after every mission', () => {
  const made = (id: string, duration: number): Effect => ({ id, duration, remaining: duration, mission: 'relay' });
  const both = advanceEffects([made('E1', 4)], made('B7', 2));
  assert.deepEqual(
    both.map(({ id, remaining }) => [id, remaining]),
    [
      ['E1', 3],
      ['B7', 2],
    ],
  );
  const worn = advanceEffects(advanceEffects(both));
  assert.deepEqual(
    worn.map(({ id, remaining }) => [id, remaining]),
    [['E1', 1]],
  );
  assert.deepEqual(
    advanceEffects(worn, made('E5', 1)).map(({ id }) => id),
    ['E5'],
    'at its last deployment it goes',
  );
  assert.deepEqual(
    advanceEffects([{ ...made('E1', 4), remaining: 2 }], made('E5', 1)).map(({ id }) => id),
    ['E1', 'E5'],
    'a long one stays long however little of it is left',
  );
  assert.deepEqual(
    advanceEffects([made('E1', 5)], made('B6', 5)).map(({ id }) => id),
    ['B6'],
  );
  assert.deepEqual(
    advanceEffects(advanceEffects([], made('E1', 2)), made('E1', 4)).map(({ id }) => id),
    ['E1'],
  );
});
