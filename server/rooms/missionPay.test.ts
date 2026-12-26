import assert from 'node:assert/strict';
import { test } from 'node:test';
import { sortieOf } from '../../shared/crew/sortie.ts';
import type { Planned } from '../../shared/rooms/rally.ts';
import { payOf, type Result } from './missionPay.ts';

const planned: Planned = {
  at: 'kestrel/high-kite',
  kind: 'open',
  level: 2,
  drop: null,
  day: 20_000,
  won: 0,
  cause: null,
};
const fate = {
  status: 'standing',
  maxHp: 100,
  damage: 30,
  downs: 0,
  kills: 6,
  lastStand: false,
  cause: 'fire',
} as const;
/** Two commanders' soldiers on the four pads in turn. Both crews have somebody by the first's id. */
const team = ['s1-1', 's1-1', 's2-2', 's2-9'].map((id, pad) => ({
  seat: pad % 2,
  id,
  held: `g${pad}`,
  name: `Ivo ${pad}`,
  call: `Vale ${pad}`,
}));
const result: Result = {
  ...{ primary: true, won: true },
  cargo: team.map((_person, pad) => ({
    deployed: [],
    items: [
      { id: 'field-a' + pad, kind: 'alloy', count: 6, tier: 0, x: 0, y: 0 },
      { id: 'field-s' + pad, kind: 'shards', count: 5, tier: 0, x: 2, y: 0 },
      ...(pad === 1 ? [{ id: 'field-c1', kind: 'credits' as const, count: 15, tier: 0, x: 3, y: 0 }] : []),
    ],
  })),
  team: team.map((_none, pad) => ({ ...fate, rescued: pad ? [] : [1, 2] })),
};
const flown = { planned, team, result, ended: true };
const done = { id: 'm1', at: 1_766_600_000_000 };
const went = { alias: null, seed: 7, began: done.at - 60_000, until: done.at };
const pay = (change: object = {}, there = true, seat = 0) => {
  const { credits, alloy, shards, sortie } = payOf({ ...flown, ...change }, { seat, there, went }, done);
  assert.deepEqual(sortieOf(JSON.parse(JSON.stringify(sortie))), sortie, 'the accounts take it as it is said');
  return { paid: [credits, alloy, shards], sortie };
};

test('a mission pays by its difficulty and how it came out, and each what they were there for', () => {
  assert.deepEqual(pay().paid, [140, 12, 10]);
  assert.deepEqual(pay({ planned: { ...planned, level: 4 } }).paid, [320, 12, 10]);
  const lost = { result: { ...result, won: false } };
  assert.deepEqual(pay(lost).paid, [35, 0, 0], 'nobody came out: a quarter, and what they carried stays there');
  assert.deepEqual(pay({ result: { ...result, won: false, primary: false } }).paid, [0, 0, 0]);
  assert.deepEqual(pay({}, false).paid, [0, 0, 0], 'one who had left it long before');
  assert.deepEqual(pay({ ended: false }).paid, [0, 0, 0], 'everyone left it');
});

test('the Credits an enemy left are theirs who picked them up, once the squad is out', () => {
  const second = (change: object = {}, there = true) => pay(change, there, 1);
  assert.deepEqual(second().paid, [155, 12, 10]);
  assert.equal(second().sortie.credits, 155, 'and the debrief says the same');
  assert.deepEqual(second({ result: { ...result, won: false } }).paid, [35, 0, 0]);
  assert.deepEqual(second({}, false).paid, [0, 0, 0], 'one who had left it long before');
  assert.deepEqual(second({ ended: false }).paid, [0, 0, 0], 'everyone left it');
});

test('a carried soldier brings their own pack, never the one left behind', () => {
  const change = {
    result: { ...result, team: result.team.map((one, pad) => ({ ...one, status: pad === 0 ? 'left' : 'carried' })) },
  };
  const { sortie, paid } = pay(change);
  assert.deepEqual(paid, [140, 6, 5]);
  assert.deepEqual(
    sortie.cargo?.map((pack) => pack.items.length),
    [0, 2],
  );
  assert.equal(sortie.weapon, undefined);
  assert.deepEqual(
    pay({}, false).sortie.cargo?.map((pack) => pack.items.length),
    [0, 0],
  );
});

test('each commander is told what became of everyone, their own by the ids their crew has them under', () => {
  const [hers, theirs] = [pay().sortie, pay({}, true, 1).sortie];
  assert.deepEqual(
    hers.team.map(({ id }) => id),
    ['s1-1', 'other-1', 's2-2', 'other-3'],
  );
  assert.deepEqual(
    theirs.team.map(({ id }) => id),
    ['other-0', 's1-1', 'other-2', 's2-9'],
  );
  assert.deepEqual(
    [hers.team[0]!.rescued, theirs.team[0]!.rescued],
    [
      ['other-1', 's2-2'],
      ['s1-1', 'other-2'],
    ],
  );
  assert.deepEqual(
    [hers, theirs].map(({ team }) => team.map(({ gun }) => gun)),
    [
      ['g0', undefined, 'g2', undefined],
      [undefined, 'g1', undefined, 'g3'],
    ],
    'and the weapons their own went with, which no other crew is told',
  );
  const { id, at, place, objective, primary, credits } = hers;
  assert.deepEqual({ id, at }, done);
  assert.deepEqual([place, objective, primary, credits], ['High Kite, Kestrel', 'Operation', true, 140]);
  assert.equal(pay({ ended: false }).sortie.primary, false, 'a mission everyone left is none they won');
});

test('the room privately records the gun actually flown, even when crews have matching serials', () => {
  const equipped = ['g1', 'g1', 'g2', 'g3'];
  const sent = team.map((one, pad) => ({ ...one, held: equipped[pad]! }));
  for (const seat of [0, 1]) {
    const { sortie } = pay({ team: sent }, true, seat);
    assert.deepEqual(
      sortie.cargo!.map((pack) => pack.equipped),
      seat ? ['g1', 'g3'] : ['g1', 'g2'],
    );
  }
});
