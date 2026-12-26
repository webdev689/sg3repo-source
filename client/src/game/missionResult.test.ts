import assert from 'node:assert/strict';
import { test } from 'node:test';
import { openingRecruit } from '../../../shared/crew/recruitRoster.ts';
import { starfarerRecord } from '../../../shared/crew/starfarer.ts';
import { resultOf } from './missionResult.ts';
import { runAt } from './shellForTests.ts';

const crew = [0, 1, 2].map((n) =>
  starfarerRecord(openingRecruit('Quill', { seed: n + 1, points: 0, kills: 0 }), 'Quill')!,
);
const nest = (left: number) => ({ left });
type Over = Parameters<typeof resultOf>[0];

/** A Company's open mission that ended as `outcome`, on the second pad's page. */
const over = (outcome: 'out' | 'down' | null, more: object = {}) =>
  ({
    ...runAt('orbit'),
    kills: 7,
    members: crew,
    sent: { at: 'kestrel/high-kite', level: 3 },
    company: { seat: 1, names: ['Harrow', 'Quill'], owners: [0, 1, 0], level: 3 },
    squad: {
      ...{ me: 1, charges: 2, given: 4, out: true, fall: null },
      mates: [
        { slot: 0, kills: 3, out: true, fall: { hp: 40 } },
        { slot: 2, kills: 0, out: false, fall: null },
      ],
    },
    sortie: {
      ...{ outcome, t: 61, finds: [], exit: { phase: outcome === 'out' ? 'gone' : 'locked' } },
      jobs: [
        { task: 'machine', state: 'runs' },
        { task: 'nest', camp: 1, state: 'open' },
        { task: 'carry', state: 'done' },
      ],
      camps: [{ nests: [] }, { nests: [nest(0), nest(12), nest(40)] }],
    },
    ...more,
  }) as unknown as Over;

test('nothing is told of a mission before it is over', () => {
  assert.equal(resultOf(over(null)), null);
  assert.equal(resultOf(runAt('orbit')), null);
});

test('the results name the site, each job as it stood, and everyone by their pad with how they came home', () => {
  const told = resultOf(over('out'))!;
  assert.deepEqual([told.world, told.site, told.level, told.revives], ['Kestrel', 'High Kite', 3, [2, 4]]);
  assert.deepEqual('jobs' in told && told.jobs, [
    { task: 'machine', done: false, started: true },
    { task: 'nest', done: false, left: 2, nests: 3 },
    { task: 'carry', done: true },
  ]);
  assert.deepEqual(
    told.team.map(({ record, status, kills, you, of }) => [record?.id, status, kills, you, of]),
    [
      [crew[0]!.id, 'carried', 3, false, 'Harrow'],
      [crew[1]!.id, 'standing', 7, true, ''],
      [crew[2]!.id, 'left', 0, false, 'Harrow'],
    ],
  );
});

test('one alone with no crew is the soldier of their file, and walked out only where they got out standing', () => {
  const alone = (outcome: 'out' | 'down', health: number) => {
    const run = over(outcome, { company: undefined, squad: undefined, members: undefined });
    const told = resultOf({ ...run, p: { ...run.p, hp: health } })!;
    assert.deepEqual([told.shared, told.paid, told.revives], [undefined, undefined, null]);
    return told.team.map(({ record, status, kills, you }) => [record, status, kills, you]);
  };
  assert.deepEqual(alone('out', 40), [[null, 'standing', 7, true]]);
  assert.deepEqual(alone('down', 0), [[null, 'left', 7, true]]);
});

test('only our evacuees bank field supplies, while a lost pack and another commander never inflate the haul', () => {
  const run = over('out');
  const find = (id: string, count: number) => ({ id, kind: 'parts', count, x: 0, y: 0, tier: 0 }) as const;
  const returned = [
    [find('field-a', 11)],
    [find('field-scrap-g1', 8), { ...find('i1', 4), kind: 'medkit' as const }],
    [find('field-c', 30)],
  ];
  const passed = resultOf({ ...run, sortie: { ...run.sortie!, returned } })!;
  assert.deepEqual(passed.recovery, { parts: 8, medkit: 0, frag: 0, repairTool: 0, lost: 0 });
  const left = resultOf({ ...run, company: { ...run.company!, seat: 0 }, sortie: { ...run.sortie!, returned } })!;
  assert.deepEqual(left.recovery, { parts: 11, medkit: 0, frag: 0, repairTool: 0, lost: 1 });
});
