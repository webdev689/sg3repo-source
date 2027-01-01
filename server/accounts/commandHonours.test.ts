import assert from 'node:assert/strict';
import { test } from 'node:test';
import { REGIONS } from '../../shared/war/galaxy.ts';
import { payOf } from '../rooms/missionPay.ts';
import { nextTask, validHonours } from './commandHonours.ts';
import { identity, startWatch } from './commandPopulation.ts';
import { applyReceipt, returnedPay } from './commandReturns.ts';
import { pilotSpoils } from './commandSpoils.ts';
import { prepare, project, settle } from './commandVessel.ts';
import { HOUR } from './limits.ts';

const hour = 504000;
const now = hour * HOUR;

test('only a matched relief seat earns its tasks and the durable vessel cursor counts the receipt once', () => {
  const row = startWatch()[0]!;
  const { person, held, secondaryHeld, down, pack } = prepare(row, identity(0), now)!.issued;
  const team = [
    { seat: 0, id: 'ada', held: null, name: 'Citizen', call: 'Shale' },
    {
      seat: -3,
      relief: 'p0',
      cargoKeys: [],
      id: person.id,
      name: person.name,
      call: person.call,
      held,
      ...(secondaryHeld && { secondaryHeld }),
      ...(down && { down }),
    },
  ];
  const fate = {
    status: 'standing',
    maxHp: 100,
    damage: 0,
    downs: 0,
    kills: 9,
    lastStand: false,
    cause: '',
    rescued: [],
  } as const;
  const result = {
    primary: true,
    won: true,
    targetKilled: true,
    alloy: 0,
    shards: 0,
    team: [fate, { ...fate, kills: 2, rescued: [0] }],
    cargo: [
      { items: [], deployed: [] },
      { items: pack!.items, deployed: pack!.items.map((item) => item.id) },
    ],
  };
  const planned = { at: REGIONS[0]!, kind: 'open', level: 2, day: 21000, won: 0, drop: null, cause: null } as const;
  const receipt = { id: 'title-visit', at: now + 5000 };
  const went = { alias: 'Ada', seed: 0, began: now, until: receipt.at };
  const paid = payOf({ planned, team, result, ended: true }, { seat: 0, there: true, went }, receipt);
  const issue = paid.reliefPay![0]!;
  const payment = returnedPay('p0', 1, paid.sortie, [issue], paid.deeds)!;
  assert.deepEqual(payment.deeds?.jobs, ['target']);
  assert.equal(payment.deeds?.kills, 2);
  assert.equal(paid.deeds?.kills, 9);
  assert.equal(payment.deeds?.rescues, 1);
  for (const changes of [
    { kills: 9 },
    { jobs: ['power'] },
    { level: 4 },
    { region: REGIONS[1] },
    { home: false },
    { won: false },
  ]) {
    const bad = returnedPay('p0', 1, paid.sortie, [{ ...issue, deeds: { ...issue.deeds, ...changes } }], paid.deeds);
    assert.ok(bad);
    assert.equal(bad.deeds, undefined);
  }
  assert.equal(returnedPay('p0', 1, paid.sortie, [issue])?.deeds, undefined);
  const manifest = {
    seq: 1,
    pilot: 'p0',
    receipt: receipt.id,
    at: receipt.at,
    won: 1,
    result: JSON.stringify({ payment }),
  };
  assert.ok(applyReceipt(row, manifest));
  assert.ok(applyReceipt(row, manifest));
  const saved = row.hold!.titles!;
  assert.equal(saved.tasks['targets'], 1);
  assert.equal(saved.tasks['rescues'], 1);
  assert.equal(saved.tasks['operations'], 1);
  assert.equal(saved.tasks['everyone'], 1);
  assert.ok(validHonours(JSON.parse(JSON.stringify(saved))));
  assert.equal(validHonours({ ...saved, tasks: { operations: -1 } }), false);
  assert.equal(validHonours({ ...saved, tasks: { 'operation-regions': ['bad'] } }), false);
});

test('a watch victory earns only supported tasks, finishes an actual title and selects another goal', () => {
  const row = startWatch()[0]!;
  row.xp = 500000;
  const issued = prepare(row, identity(0), now)!.issued;
  assert.equal(row.honours?.[0], 0);
  assert.equal(row.hold!.titles, undefined);
  const region = REGIONS[0]!;
  row.hold!.titles = {
    earned: [],
    tasks: {
      'grim-operations': 49,
      'grim-defenses': 50,
      'grim-expeditions': 50,
      'grim-conquests': 50,
      'grim-regions': REGIONS.slice(0, 25),
    },
  };
  row.honours = [0, 24, 'grim-operations', 0, 50];
  project(row);
  assert.deepEqual(row.honours, [0, 24, 'grim-operations', 49, 50]);
  assert.equal(nextTask(row)?.when?.level?.[0], '4');
  const payment = pilotSpoils([issued], { hour, order: 'Operation', region, level: 4, won: true })[0]!;
  assert.deepEqual(payment.deeds.jobs, []);
  assert.ok(settle(row, payment));
  assert.ok(!settle(row, payment));
  const saved = row.hold!.titles;
  assert.ok(validHonours(saved));
  assert.deepEqual(saved.earned, [24]);
  assert.equal(saved.tasks['grim-operations'], 50);
  assert.equal(saved.tasks['targets'], undefined);
  assert.equal(saved.tasks['engineers'], undefined);
  assert.equal(row.honours[0], 24);
  assert.notEqual(row.honours[1], 24);
  assert.ok(nextTask(row));
  delete row.hold;
  assert.doesNotMatch(JSON.stringify(row), /grim-regions/);
});
