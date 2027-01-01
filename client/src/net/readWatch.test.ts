import assert from 'node:assert/strict';
import { test } from 'node:test';
import { PILOT_LIMIT, type Contact, type Watch } from '../../../shared/commanders.ts';
import { readWatch } from './readWatch.ts';

test('a watch is taken whole or not at all', () => {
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
  const contacts = Array.from({ length: PILOT_LIMIT }, (_unused, id) => ({ ...row, id: 'p' + id }));
  const full = { ...watch, contacts, orbit: [contacts[PILOT_LIMIT - 1]!] };
  assert.equal(readWatch(full), full);
  assert.equal(readWatch({ ...full, contacts: [...contacts, { ...row, id: 'p1500' }] }), undefined);
  row.agreed = true;
  assert.equal(readWatch(watch), watch);
  for (const bad of [
    { agreed: 'Grim' },
    { available: 1 },
    { shared: -1 },
    { line: null },
    { name: '' },
    { level: 0.5 },
  ])
    assert.equal(readWatch({ ...watch, contacts: [{ ...row, ...bad }] }), undefined, JSON.stringify(bad));
});

test('a plan is taken only from one of the party, for a mission there is', () => {
  const person = {
    ...{ id: 'p7', name: 'Pike', seed: 1, level: 2, pledge: 'Dorset', vessel: 'Iron Dawn', role: 'Medic' },
    ...{ trait: 'Careful', union: 'Salt Company', task: 'At the chart', planet: 'Raum', online: true, sorties: 4 },
    ...{ wins: 2, modules: 0, kit: 0, wing: 'Grey 14', listing: '', bond: 'none', assigned: true, invited: false },
    ...{ shared: 0, line: '', muted: false, auxiliary: false },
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
