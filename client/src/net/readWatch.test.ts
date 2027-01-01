import assert from 'node:assert/strict';
import { test } from 'node:test';
import type { Contact, Watch } from '../../../shared/commanders.ts';
import { readWatch } from './readWatch.ts';

test('optional social details fail closed on malformed memories or agreements and support older watches', () => {
  const row: Contact = {
    id: 'p499',
    name: 'Quill',
    seed: 1,
    level: 2,
    pledge: 'Dorset',
    vessel: 'Iron Dawn',
    role: 'Medic',
    trait: 'Careful',
    union: 'Salt Company',
    task: 'On patrol',
    planet: 'Raum',
    online: true,
    sorties: 4,
    wins: 2,
    modules: 0,
    kit: 0,
    wing: 'Grey 14',
    listing: '',
    bond: 'friend',
    assigned: false,
    invited: false,
    shared: 1,
    memory: '',
    line: '',
    muted: false,
    auxiliary: false,
  };
  const watch: Watch = {
    now: 1,
    planet: 'Raum',
    court: [row],
    party: [],
    orbit: [],
    contacts: [row],
    fill: true,
    invites: true,
    radio: true,
    union: '',
    leader: true,
    note: '',
  };
  assert.equal(readWatch(watch), watch);
  row.mind = { mood: 'Steady', goal: 'Upgrade kit', nerve: 31, warmth: 61, loyalty: 48, reputation: 52 };
  row.connection = {
    trust: 70,
    respect: 66,
    resentment: 3,
    episodes: ['Last stand.'],
    promise: { difficulty: 'Grim', condition: 'cover', state: 'agreed' },
  };
  assert.equal(readWatch(watch), watch);
  const field = { style: 'Guard' as const, resolve: 0, caution: 100, rescue: 40, focus: 76, reason: 'Keep close.' };
  row.mind.field = field;
  row.mind.campaign = { leadership: 30, history: ['Reunited.'], neighbors: ['Quill'] };
  row.approach = field;
  assert.equal(readWatch(watch), watch);
  for (const bad of [
    { field: null },
    { field: { ...field, style: 'Blind' } },
    { field: { ...field, caution: 101 } },
    { campaign: { history: [{}] } },
    { campaign: { neighbors: Array(4).fill('x') } },
    null,
    { nerve: -1 },
    { friend: [] },
    { goal: 1 },
    { loyalty: 101 },
  ]) {
    assert.equal(readWatch({ ...watch, court: [{ ...row, mind: bad && { ...row.mind, ...bad } }] }), undefined);
  }
  for (const bad of [
    null,
    { respect: Infinity },
    { lastMission: -1 },
    { lesson: {} },
    { episodes: [1] },
    { episodes: Array(9).fill('x') },
    { promise: null },
    { promise: { difficulty: 'Extreme', condition: 'cover', state: 'agreed' } },
    { outcome: false },
  ]) {
    assert.equal(
      readWatch({ ...watch, contacts: [{ ...row, connection: bad && { ...row.connection, ...bad } }] }),
      undefined,
    );
  }
});

test('a plan is taken only from one of the party, for a mission there is', () => {
  const person = {
    ...{ id: 'p7', name: 'Pike', seed: 1, level: 2, pledge: 'Dorset', vessel: 'Iron Dawn', role: 'Medic' },
    ...{ trait: 'Careful', union: 'Salt Company', task: 'At the chart', planet: 'Raum', online: true, sorties: 4 },
    ...{ wins: 2, modules: 0, kit: 0, wing: 'Grey 14', listing: '', bond: 'none', assigned: true, invited: false },
    ...{ shared: 0, memory: '', line: '', muted: false, auxiliary: false },
  };
  const lead = { by: 'p7', at: 'kestrel/high-kite', kind: 'open', level: 1, made: 5, ready: false };
  const reads = (more: object) =>
    readWatch({
      ...{ now: 9, planet: 'Raum', union: '', note: '', court: [], orbit: [], party: [person], contacts: [person] },
      ...{ fill: false, invites: true, radio: true, leader: true, lead: { ...lead, ...more } },
    });
  assert.deepEqual(reads({})?.lead, lead);
  for (const bad of [
    { by: 'p8' },
    { at: 'nowhere/at-all' },
    { kind: 'raid' },
    { level: 9 },
    { made: -1 },
    { ready: 1 },
  ])
    assert.equal(reads(bad), undefined, JSON.stringify(bad));
});
