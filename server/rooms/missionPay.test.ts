import assert from 'node:assert/strict';
import { test } from 'node:test';
import { realClock } from '../../shared/rooms/clock.ts';
import type { Fought } from '../accounts/ballots.ts';
import { sortieOf } from '../../shared/crew/sortie.ts';
import type { Planned } from '../../shared/rooms/rally.ts';
import { countFor, payOf, type Result } from './missionPay.ts';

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
  ...{ primary: true, won: true, credits: [0, 15], alloy: 12, shards: 10, weapons: [0] },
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
  assert.deepEqual(pay(lost).paid, [35, 0, 10], 'nobody came out: a quarter, and what they carried stays there');
  assert.deepEqual(pay({ result: { ...result, won: false, primary: false } }).paid, [0, 0, 10]);
  assert.deepEqual(pay({}, false).paid, [0, 0, 10], 'one who had left it long before');
  assert.deepEqual(pay({ ended: false }).paid, [0, 0, 10], 'everyone left it');
});

test('the Credits an enemy left are theirs who picked them up, once the squad is out', () => {
  const second = (change: object = {}, there = true) => pay(change, there, 1);
  assert.deepEqual(second().paid, [155, 12, 10]);
  assert.equal(second().sortie.credits, 155, 'and the debrief says the same');
  assert.deepEqual(second({ result: { ...result, won: false } }).paid, [35, 0, 10]);
  assert.deepEqual(second({}, false).paid, [0, 0, 10], 'one who had left it long before');
  assert.deepEqual(second({ ended: false }).paid, [0, 0, 10], 'everyone left it');
});

test('a weapon is theirs who opened the case, were there and won, once one of their own brings it out', () => {
  const weapon = (...how: Parameters<typeof pay>) => pay(...how).sortie.weapon;
  assert.equal(weapon(), 2, 'at the difficulty it was flown at');
  assert.equal(weapon({}, true, 1), undefined, 'the other never opened it');
  assert.equal(weapon({}, false), undefined, 'one who had left it long before');
  assert.equal(weapon({ ended: false }), undefined, 'everyone left it');
  assert.equal(weapon({ result: { ...result, won: false } }), undefined);
  const lost = (...pads: number[]) => ({
    result: { ...result, team: result.team.map((one, pad) => (pads.includes(pad) ? { ...one, status: 'left' } : one)) },
  });
  assert.equal(weapon(lost(0)), 2, 'their squadmate brought it');
  assert.equal(weapon(lost(0, 2)), undefined, 'none of theirs came back');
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

test('the room issues only the extracted seat’s caches and only trains their own fired serials', () => {
  const first = [
    { kind: 'alloy', seed: 9 },
    { kind: 'weapon', seed: 17 },
  ] as const;
  const second = [{ kind: 'alloy', seed: 10 }] as const;
  const flownWithLoot = {
    ...result,
    caches: [first, second],
    team: result.team.map((member, pad) => ({ ...member, shots: pad * 10 + 1 })),
  };
  const hers = pay({ result: flownWithLoot }).sortie;
  const theirs = pay({ result: flownWithLoot }, true, 1).sortie;
  assert.deepEqual(hers.caches, first);
  assert.deepEqual(theirs.caches, second);
  assert.deepEqual(
    hers.team.map(({ shots }) => shots),
    [1, 0, 21, 0],
  );
  assert.deepEqual(
    theirs.team.map(({ shots }) => shots),
    [0, 11, 0, 31],
  );
  for (const unpaid of [
    pay({ result: flownWithLoot, ended: false }).sortie,
    pay({ result: flownWithLoot }, false).sortie,
  ]) {
    assert.equal(unpaid.caches, undefined);
    assert.ok(unpaid.team.every(({ shots }) => shots === 0));
  }
  assert.equal(pay({ result: { ...flownWithLoot, won: false } }).sortie.caches, undefined);
  const fallen = flownWithLoot.team.map((one, pad) => (pad % 2 ? one : { ...one, status: 'left' }));
  assert.equal(pay({ result: { ...flownWithLoot, team: fallen } }).sortie.caches, undefined);
  fallen[2] = { ...fallen[2]!, status: 'carried' };
  assert.deepEqual(pay({ result: { ...flownWithLoot, team: fallen } }).sortie.caches, first);
  const unarmed = team.map((one) => ({ ...one, held: null }));
  assert.ok(pay({ result: flownWithLoot, team: unarmed }).sortie.team.every(({ shots }) => shots === 0));
});

test('missing or malformed relay evidence cannot award a mark or count a missed run', async () => {
  const fleet = {
    hour: 10,
    job: 'raid',
    faction: 'Jovian',
    region: planned.at,
    front: 8,
    ends: 16,
    ours: 0,
    theirs: 0,
  } as const;
  const sides = { ours: 'Jovian', theirs: 'Crimson', attacks: true, garrison: null, fleet } as const;
  const mission = { ...planned, kind: 'conquest', cause: { front: 8, sides } } as const;
  const start = { planned: mission, number: 1, seed: 1, manifest: '{}', ground: '', soldiers: [], names: [] };
  const reports: Fought[] = [];
  const count = (flight: Fought) => {
    reports.push(flight);
    return Promise.resolve({ moved: 0.1, bar: 0.6 });
  };
  for (const flags of [undefined, -1, 4.5, 36, 0, 4]) {
    const receipt = await countFor(
      { count },
      (millis, fire) => realClock.after(millis, fire),
      start,
      { id: String(flags), pledges: ['Jovian'], voters: [] },
      { ...result, ...(flags !== undefined && { heldPosts: flags }) },
    );
    assert.equal(receipt?.moved, 0.1);
  }
  assert.deepEqual(
    reports.map(({ fleet }) => fleet),
    [undefined, undefined, undefined, undefined, { hour: 10, secured: false }, { hour: 10, secured: true }],
  );
});
