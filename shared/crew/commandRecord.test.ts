import assert from 'node:assert/strict';
import { test } from 'node:test';
import { commandFunds, commandRecord } from './commandRecord.ts';
import { localCrew, selectedStarfarer } from './starfarer.ts';

// Sol Court seed 8. Keep the active lead and the fields of two closed reports that these views consume.
const vale = {
  id: 'suqxpiw-1',
  owner: 'Mercer',
  faction: 'Dorset',
  status: 'active',
  name: 'Ivo Moss',
  call: 'Vale',
  job: 'Welder',
  home: 'Raum · Clinic',
  seed: 3936391573,
  personality: 'P3',
  handling: 'H5',
  skill: 'F2',
  habit: 'T1',
  conditioning: 'C2',
  bionics: ['left arm'],
  points: 18,
  rank: 'Sergeant',
  missions: 9,
  kills: 217,
  rescues: 0,
  recoveryUntil: 0,
  weapon: 'gc',
};
const peak = { id: 's1cdx887-2', owner: 'Mercer', faction: 'Dorset', status: 'active' };
const loft = { ...peak, id: 'scln3v2-3' };
const last = {
  id: 'raum-relay-1797786000000',
  place: 'Raum relay',
  objective: 'Clear the route',
  primary: true,
  success: true,
  credits: 100,
  weaponReward: { salvage: 5 },
  results: [{ id: vale.id, call: 'Vale', status: 'standing', kills: 30, rescued: [] }],
};
const team = {
  ...last,
  id: 'raum-relay-1797764400000',
  results: [
    { id: vale.id, call: 'Vale', status: 'carried', kills: 16, rescued: [] },
    { id: peak.id, call: 'Peak', status: 'standing', kills: 25, rescued: [] },
    { id: loft.id, call: 'Loft', status: 'standing', kills: 19, rescued: [vale.id] },
  ],
};
const crew = {
  version: 1,
  commander: 'Mercer',
  faction: 'Dorset',
  berths: 8,
  credits: 1000,
  salvage: 45,
  soldiers: [vale, peak, loft],
  squad: [vale.id],
  guns: [{ id: 'gc', owner: 'Mercer', lost: false }],
  reports: [last, team],
};

test('Commander and Starfarer read the same local crew without mixing active service with closed reports', () => {
  const raw = JSON.stringify(crew);
  for (const prefix of ['stargrim.studio14.recruits.v1.', 'stargrim.recruits.v1.']) {
    const desk = () => ({ getItem: (name: string) => (name === prefix + 'mercer' ? raw : null) });
    assert.equal(selectedStarfarer(localCrew(desk, '  MERCER '), '  MERCER ')?.kills, 217);
    const record = commandRecord(localCrew(desk, ' Mercer '), ' Mercer ');
    assert.ok(record);
    assert.deepEqual([record.faction, record.credits, record.active, record.berths], ['Dorset', 1000, 3, 8]);
    assert.deepEqual([record.reports.length, record.wins, record.kills, record.rescues], [2, 2, 90, 1]);
    assert.deepEqual(record.reports[0], {
      place: 'Raum relay',
      objective: 'Clear the route',
      success: true,
      primary: true,
      credits: 100,
      results: [{ call: 'Vale', status: 'standing', kills: 30, rescues: 0 }],
    });
    assert.deepEqual(record.reports[1]?.results[2], { call: 'Loft', status: 'standing', kills: 19, rescues: 1 });
    assert.deepEqual(commandRecord({ ...crew, squad: [] }, 'Mercer'), record);
    assert.deepEqual(commandRecord({ ...crew, squad: [loft.id] }, 'Mercer'), record);
    assert.equal(commandRecord(localCrew(desk, 'Other'), 'Other'), null);
  }
  assert.equal(JSON.stringify(crew), raw);
});

test('closed reports outlive retirement and losses, while only active personnel occupy berths', () => {
  const soldiers = [
    { ...vale, status: 'retired' },
    { ...peak, status: 'dead' },
    { ...loft, status: 'loan' },
  ];
  const partial = {
    ...last,
    primary: true,
    success: false,
    credits: 25,
    results: [{ ...last.results[0], status: 'left' }],
  };
  const record = commandRecord({ ...crew, soldiers, squad: [], reports: [partial, team] }, 'Mercer');
  assert.ok(record);
  assert.deepEqual([record.active, record.wins, record.kills, record.rescues], [0, 1, 90, 1]);
  assert.equal(record.reports[0]?.credits, 25);
});

test('a co-op report preserves a team win and rescues across commander boundaries', () => {
  const results = [{ id: loft.id, call: 'Loft', status: 'carried', kills: 0, rescued: ['s4-b'] }];
  const record = commandRecord({ ...crew, reports: [{ ...last, results }] }, 'Mercer');
  assert.equal(record?.wins, 1);
  assert.equal(record?.rescues, 1);
});

test('Commander uses the secured bank and keeps weapon salvage out of all currency balances', () => {
  const linked = commandRecord(crew, 'Mercer');
  const bank = { credits: 125, alloy: 24 };
  assert.deepEqual(commandFunds(null, bank), { ...bank, shards: 0 });
  assert.deepEqual(commandFunds(linked, bank), { credits: 1000, alloy: 24, shards: 0 });
  assert.deepEqual(commandFunds(commandRecord({ ...crew, shards: 71 }, 'Mercer')), {
    ...{ credits: 1000, alloy: null, shards: 71 },
  });
  assert.equal(commandRecord({ ...crew, shards: -1 }, 'Mercer'), null);
  const large = { credits: 2 ** 32, alloy: Number.MAX_SAFE_INTEGER };
  assert.deepEqual(commandFunds(null, large), { ...large, shards: 0 });
  assert.equal(commandFunds(null, { ...large, alloy: 2 ** 53 }).alloy, null);
  assert.deepEqual(commandFunds(null), { credits: null, alloy: null, shards: null });
  assert.deepEqual(commandFunds(null, { credits: -5, alloy: 0.5 }), { credits: null, alloy: null, shards: 0 });
});

test('a crew may have no weapon salvage or zero closed operations', () => {
  const record = commandRecord(
    {
      ...crew,
      salvage: undefined,
      reports: [
        { ...last, weaponReward: undefined },
        { ...team, weaponReward: { salvage: 0 } },
      ],
    },
    'Mercer',
  );
  assert.ok(record);
  assert.ok(!('salvage' in record) && record.reports.every((entry) => !('salvage' in entry)));
  const empty = {
    ...crew,
    faction: null,
    soldiers: [],
    squad: [],
    guns: [],
    reports: [],
    credits: 400,
    salvage: undefined,
  };
  assert.deepEqual(commandRecord(empty, 'Mercer'), {
    faction: null,
    credits: 400,
    shards: 0,
    active: 0,
    berths: 8,
    reports: [],
    missions: 0,
    wins: 0,
    kills: 0,
    rescues: 0,
  });
});

test('foreign, ambiguous or malformed records cannot become commander totals', () => {
  assert.equal(commandRecord(crew, 'Other'), null);
  for (const patch of [
    { version: 2 },
    { commander: 'Other' },
    { faction: 'Crimson' },
    { soldiers: [vale, vale] },
    { reports: undefined },
    { soldiers: [vale, peak, { ...loft, owner: 'Other' }] },
    { credits: -1 },
    { berths: 7 },
    { salvage: 1.3 },
    { reports: [last, last] },
    { reports: [{ ...last, results: [] }] },
  ])
    assert.equal(commandRecord({ ...crew, ...patch }, 'Mercer'), null);
  for (const edit of [
    { practice: true },
    { abandoned: true },
    { cancelled: true },
    { success: undefined },
    { place: ' ' },
    { primary: false },
    { results: [...last.results, ...last.results] },
    { weaponReward: { salvage: -1 } },
  ])
    assert.equal(commandRecord({ ...crew, reports: [{ ...last, ...edit }] }, 'Mercer'), null);
  for (const edit of [
    { id: 'foreign' },
    { call: '\u202eVale' },
    { kills: -1 },
    { rescued: [vale.id] },
    { rescued: [peak.id, peak.id] },
    { status: 'running' },
  ])
    assert.equal(
      commandRecord({ ...crew, reports: [{ ...last, results: [{ ...last.results[0], ...edit }] }] }, 'Mercer'),
      null,
    );
  // What `localCrew` answers for a desk it cannot read.
  assert.equal(commandRecord(null, 'Mercer'), null);
});
