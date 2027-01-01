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
  for (const bad of [null, { nerve: -1 }, { friend: [] }, { goal: 1 }, { loyalty: 101 }]) {
    assert.equal(readWatch({ ...watch, court: [{ ...row, mind: bad && { ...row.mind, ...bad } }] }), undefined);
  }
  for (const bad of [
    null,
    { respect: Infinity },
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
