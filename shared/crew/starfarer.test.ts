import assert from 'node:assert/strict';
import { test } from 'node:test';
import { localCrew, selectedStarfarer, starfarerRecord } from './starfarer.ts';

// v18 Sol Court, roster seed 8. Keep only the fields the pause menu consumes.
const vale = {
  id: 'suqxpiw-1',
  owner: 'Mercer',
  name: 'Ivo Moss',
  call: 'Vale',
  job: 'Welder',
  home: 'Raum · Clinic',
  birthplace: 'Bastion Row, Raum',
  faction: 'Dorset',
  seed: 3936391573,
  personality: 'P3',
  handling: 'H5',
  skill: 'F2',
  habit: 'T1',
  conditioning: 'C2',
  bionics: [],
  points: 0,
  rank: 'Recruit',
  recoveryUntil: 0,
  status: 'active',
  weapon: 'g2',
  throwable: 'Frag',
  utility: 'Medical cartridge',
  pack: '',
  missions: 0,
  kills: 0,
  rescues: 0,
};
const peak = {
  ...vale,
  id: 's1cdx887-2',
  name: 'Lev Bell',
  call: 'Peak',
  job: 'Dockhand',
  home: 'Raum · Arrivals',
  birthplace: 'The Terraces, Raum',
  seed: 3008821655,
  handling: 'H2',
  skill: 'F5',
  habit: 'T2',
  weapon: 'g4',
};
const crew = {
  version: 1,
  commander: 'Mercer',
  faction: 'Dorset',
  soldiers: [peak, vale],
  squad: [vale.id, peak.id],
  guns: [vale, peak].map((entry) => ({ id: entry.weapon, owner: entry.owner, lost: false })),
};

test('A Starfarer has a birthplace of their own, separate from posting and former trade', () => {
  const person = starfarerRecord(vale, 'Mercer');
  assert.equal(person?.birthplace, 'Bastion Row, Raum');
  assert.equal(person?.personality, 'Perfectionist');
  assert.deepEqual(
    person?.traits.map((t) => t.name),
    ['Firm Grip', 'Bearer', 'Buddy System', 'Distance Runner'],
  );
  assert.equal(starfarerRecord({ ...vale, home: 'Raum · Arrivals' }, 'Mercer')?.birthplace, vale.birthplace);
  assert.equal(starfarerRecord({ ...vale, birthplace: undefined }, 'Mercer')?.birthplace, 'Unrecorded');
  assert.equal(starfarerRecord({ ...vale, birthplace: '   ' }, 'Mercer')?.birthplace, 'Unrecorded');
});
test('A Starfarer may lack any kind of trait, but not all of them', () => {
  const lone = starfarerRecord({ ...vale, handling: '', skill: '', conditioning: '' }, 'Mercer');
  assert.deepEqual(
    lone?.traits.map((trait) => trait.name),
    ['Buddy System'],
  );
  assert.equal(starfarerRecord({ ...vale, handling: '', skill: '', habit: '', conditioning: '' }, 'Mercer'), null);
  assert.equal(starfarerRecord({ ...vale, habit: undefined }, 'Mercer'), null);
});
test('Live Relay data wins over initial squad order and the local trait descriptions', () => {
  assert.equal(selectedStarfarer(crew, 'Mercer')?.name, vale.name);
  const updated = { id: 'H2', name: 'Patient', text: 'Updated field tuning.' };
  const now = starfarerRecord(peak, 'Mercer', [updated]);
  assert.equal(now?.call, 'Peak');
  assert.equal(now?.birthplace, peak.birthplace);
  assert.deepEqual(now?.traits[0], updated);
  assert.equal(selectedStarfarer({ ...crew, squad: [peak.id, vale.id] }, 'Mercer')?.name, peak.name);
});
test('Invalid crew and unavailable leads never silently substitute a reserve or a commander', () => {
  for (const patch of [
    { owner: 'Other' },
    { status: 'dead' },
    { rank: 'Sergeant' },
    { seed: -1 },
    { skill: 'P2' },
    { recoveryUntil: 55 },
    { weapon: 'missing' },
  ]) {
    assert.equal(selectedStarfarer({ ...crew, soldiers: [peak, { ...vale, ...patch }] }, 'Mercer', 20), null);
  }
  for (const patch of [
    { squad: [] },
    { squad: ['missing', peak.id] },
    { guns: [] },
    { soldiers: [vale, vale] },
    { commander: 'Other' },
  ]) {
    assert.equal(selectedStarfarer({ ...crew, ...patch }, 'Mercer'), null);
  }
});
test('Read the matching Sol Court desk without writing to storage', () => {
  const desk = (key: string) => (key === 'stargrim.studio14.recruits.v1.mercer' ? JSON.stringify(crew) : null);
  assert.equal(
    selectedStarfarer(
      localCrew(() => ({ getItem: desk }), ' Mercer '),
      ' Mercer ',
    )?.id,
    vale.id,
  );
  assert.equal(
    selectedStarfarer(
      localCrew(() => ({ getItem: desk }), 'Other'),
      'Other',
    ),
    null,
  );
  assert.equal(
    localCrew(() => ({ getItem: () => '{' }), 'Mercer'),
    null,
  );
  assert.equal(
    localCrew(() => {
      throw new Error('disabled');
    }, 'Mercer'),
    null,
  );
});

test('Debrief history, active effects, fitted limbs and drills keep separate lifetimes', () => {
  const result = starfarerRecord(
    {
      ...vale,
      points: 70,
      rank: 'Sergeant',
      drills: ['Movement'],
      injuries: { 'Shoulder wound': 2, 'Bionic fitting, left arm': 1 },
      bionics: ['left arm'],
      effects: [
        { id: 'E1', remaining: 0 },
        { id: 'B7', remaining: 1, limb: 'left arm' },
        { id: 'B2', remaining: 1, limb: 'left leg' },
      ],
    },
    'Mercer',
  );
  assert.equal(result?.traits.length, 4);
  assert.deepEqual(
    result?.drills.map((drill) => drill.name),
    ['Movement'],
  );
  assert.deepEqual(
    result?.effects.map(({ id, remaining }) => [id, remaining]),
    [['B7', 1]],
  );
  assert.deepEqual(
    result?.injuries.map(({ name, count }) => [name, count]),
    [
      ['Shoulder wound', 2],
      ['Bionic fitting, left arm', 1],
    ],
  );
  assert.equal(result?.effects[0]?.text, 'After a sprint, readying a firearm takes 8% longer.');
  assert.deepEqual(starfarerRecord(vale, 'Mercer')?.effects, []);
  assert.deepEqual(starfarerRecord(vale, 'Mercer')?.injuries, []);
  assert.equal(starfarerRecord({ ...vale, status: 'loan' }, 'Mercer')?.loan, true);
});
