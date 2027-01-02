import assert from 'node:assert/strict';
import { test } from 'node:test';
import { openingRecruit } from '../../../shared/crew/recruitRoster.ts';
import { starfarerRecord } from '../../../shared/crew/starfarer.ts';
import { creditsFor } from '../../../shared/missionPay.ts';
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
        { task: 'machine', state: 'running' },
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

test('a squad that falls after finishing its work is credited for it both on the screen and in its pay', () => {
  for (const phase of ['locked', 'ready', 'arriving', 'closing'] as const) {
    const ended = { outcome: 'down', t: 285, finds: [], exit: { phase } },
      army = { strength: 12, full: 90 },
      primary = phase !== 'locked';
    for (const mission of [
      { hold: { ...ended, core: { hp: 23, full: 100 } } },
      { conquest: { ...ended, posts: [], armies: [army, army] } },
    ]) {
      const result = resultOf(over('down', { sortie: undefined, squad: undefined, ...mission }))!;
      assert.equal(result.primary, primary);
      assert.equal(result.paid?.credits, creditsFor(result.level, { primary, won: false }));
    }
  }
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

test('an AI commander’s starfarer comes home under their own name, credited to the commander who sent them', () => {
  const credit = (company: object) =>
    resultOf(over('out', { company: { seat: 0, level: 3, ...company } }))!.team.map(({ call, of }) => [call, of]);
  const pilot = { id: 'p42', name: 'Ash' };
  const expected = [
    [crew[0]!.call, ''],
    [crew[1]!.call, 'Ash'],
    [crew[2]!.call, ''],
  ];
  const airRoster = [null, pilot, null];
  assert.deepEqual(credit({ names: ['Harrow'], owners: [0, 0, 0], relief: [1], airRoster }), expected);
  assert.deepEqual(credit({ names: ['Harrow', 'Ash'], owners: [0, 1, 0], relief: [1], airRoster }), expected);
  const borrowed = { names: ['Harrow', 'Quill'], owners: [0, 1, 0], relief: [1], airRoster };
  assert.deepEqual(credit(borrowed), expected, 'a player at their controls does not become their commander');
});

test('the debrief identifies the owner by seat even after Last Stand or a relief loan', () => {
  const company = {
    seat: 1,
    level: 0,
    owners: [0, 1, 2],
    names: ['Ash', 'Quill', 'Ash'],
    tags: ['AURA', 'DAWN', 'FIRE'],
  };
  const owners = (more: object) =>
    resultOf(over('out', { company: { ...company, ...more } }))!.team.map((each) => each.of);
  assert.deepEqual(owners({}), ['Ash [AURA]', '', 'Ash [FIRE]']);
  const airRoster = [null, null, { id: 'p42', name: 'Vale', tag: 'MOON' }];
  const report = resultOf(over('out', { company: { ...company, relief: [2], airRoster } }))!;
  assert.deepEqual(
    report.team.map((member) => member.pilot),
    [undefined, undefined, 'p42'],
  );
  assert.deepEqual(owners({ relief: [2], airRoster }), ['Ash [AURA]', '', 'Vale [MOON]']);
  assert.deepEqual(owners({ tags: ['bad', 'DAWN', ''] }), ['Ash', '', 'Ash']);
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

test('in Last Stand another crew’s soldier can extract the player, but only their own crew brings home a weapon', () => {
  const run = over('out'),
    finds = [
      { x: 1, z: 0, taken: 8, kind: 'alloy', count: 2 },
      { x: 2, z: 0, taken: 11, kind: 'shards', count: 10 },
      { x: 3, z: 0, taken: 15, kind: 'weapon', count: 1 },
    ] as const;
  const jobs = run.sortie!.jobs.filter(({ state }) => state === 'done');
  const result = (rescued: boolean) =>
    resultOf({
      ...run,
      sortie: {
        ...run.sortie!,
        jobs,
        finds,
        ...{ credits: 17, alloy: 2, shards: 10 },
        returned: [[], [{ id: 'field-w0', kind: 'weapon' as const, x: 0, y: 0, count: 1, tier: 0 }], []],
      },
      squad: {
        ...run.squad!,
        me: 2,
        charges: 0,
        mates: run.squad!.mates.map((mate, slot) => ({
          ...mate,
          slot,
          out: slot === 1 && rescued,
          fall: { state: 'down', age: 1, by: null } as const,
        })),
      },
    })!;
  const escaped = result(false);
  assert.deepEqual(
    escaped.team.map(({ you, status, of }) => [you, status, of]),
    [
      [false, 'left', 'Harrow'],
      [false, 'left', ''],
      [true, 'standing', 'Harrow'],
    ],
  );
  assert.deepEqual(escaped.paid, { credits: 200, alloy: 2, shards: 10, weapon: 0 }, 'the squad’s haul is everyone’s');
  assert.equal(result(true).team[1]!.status, 'carried');
  assert.deepEqual(result(true).paid, { ...escaped.paid, weapon: 1 });
});

const none = { medkit: 0, frag: 0, inferno: 0, vortex: 0, repairTool: 0 };

test('only our evacuees bank field supplies, while a lost pack and another commander never inflate the haul', () => {
  const run = over('out');
  const find = (id: string, count: number) => ({ id, kind: 'material', count, x: 0, y: 0, tier: 0 }) as const;
  const returned = [
    [find('field-a', 11)],
    [find('field-scrap0-g1', 8), { ...find('i1', 4), kind: 'medkit' as const }],
    [find('field-c', 30)],
  ];
  const passed = resultOf({ ...run, sortie: { ...run.sortie!, returned } })!;
  assert.deepEqual(passed.recovery, {
    ...{ ...none, goods: [{ item: 'material', tier: 0, count: 8 }] },
    lost: 0,
  });
  const left = resultOf({ ...run, company: { ...run.company!, seat: 0 }, sortie: { ...run.sortie!, returned } })!;
  assert.deepEqual(left.recovery, {
    ...{ ...none, goods: [{ item: 'material', tier: 0, count: 11 }] },
    lost: 1,
  });
});

test('the garrison debrief keeps the field decisions without changing primary objectives, pay or personal credit', () => {
  const expected = resultOf(over('out'))!;
  const line = {
    ours: 'Crimson',
    sites: [
      { kind: 'post', state: 'held', progress: 1, actor: 12 },
      { kind: 'escort', state: 'moving', x: 3, z: 8 },
      { kind: 'recover', state: 'lost' },
    ],
  };
  const { field, ...rest } = resultOf(over('out', { front: line }))!;
  assert.deepEqual(rest, expected);
  assert.deepEqual(field, {
    ours: 'Crimson',
    sites: [
      { kind: 'post', state: 'held' },
      { kind: 'escort', state: 'moving' },
      { kind: 'recover', state: 'lost' },
    ],
  });
});

test('the contract debrief keeps the unfinished order when the recorder is already accessible', () => {
  const contract = { kind: 6, action: 22, survivor: true, power: 2, depth: 0 };
  const expedition = {
    outcome: 'down',
    t: 245,
    finds: [],
    exit: { phase: 'locked' },
    contract,
    powered: true,
    recovered: true,
    opened: false,
    shortcut: false,
  };
  const told = resultOf(over('down', { sortie: undefined, expedition }))!;
  assert.equal(told.primary, false);
  assert.deepEqual('expedition' in told && told.expedition.contract, contract);
});

test('the report records the marked kill and the actual recovery task after losing a crew', () => {
  for (const [order, title, index] of [
    [2, 'Recover the log', 0],
    [6, 'Recover the names', 0],
    [7, 'Kill the marked creature', 2],
  ] as const) {
    const sortie = over('down').sortie!;
    const jobs = sortie.jobs.map((job, i) =>
      i === index ? { task: 'station', state: 'done', fallback: order !== 7 } : job,
    );
    const report = resultOf(over('down', { sortie: { ...sortie, order, jobs } }))!;
    assert.equal('jobs' in report && report.order, order);
    assert.deepEqual('jobs' in report && report.jobs[index], { task: 'order', title, done: true });
    assert.equal(report.primary, false);
  }
});

test('a relief seat has no projected personal rewards or cargo even when the Company extracts', () => {
  const run = over('out');
  const result = resultOf({ ...run, company: { ...run.company!, borrowed: true } })!;
  assert.ok(result.shared && result.borrowed);
  assert.equal(result.paid, undefined);
  assert.equal(result.recovery, undefined);
});

test('a solo commander directing an AI in Last Stand does not claim the AI pack or count its losses', () => {
  const run = over('out');
  const item = (id: string) => ({ id, kind: 'weapon' as const, x: 0, y: 0, count: 1, tier: 0 });
  const result = resultOf({
    ...run,
    company: { seat: 0, owners: [0, 0, 0], names: ['Harrow'], relief: [1, 2], level: 3 },
    sortie: { ...run.sortie!, returned: [[item('field-w0')], [item('field-w1')], [item('field-w2')]] },
  })!;
  assert.equal(result.paid?.weapon, 1);
  assert.equal(result.recovery?.lost, 0);
});
