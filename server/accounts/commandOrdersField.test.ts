import assert from 'node:assert/strict';
import { test } from 'node:test';
import type { PilotResult } from '../../shared/crew/commandPayment.ts';
import { deedsAt } from '../../shared/crew/missionDeeds.ts';
import type { Planned } from '../../shared/rooms/rally.ts';
import { After } from '../../shared/war/aftermath.ts';
import { fieldTasks, hasHunt } from './commandOrdersField.ts';

// Fixed charts at Cold Harbor. The sortie seed changes the squad's actions, never the order.
const plan = (kind: Planned['kind'], won: number): Planned => ({
  kind,
  won,
  at: 'tern/cold-harbor',
  day: 1,
  level: 2,
  drop: null,
  cause: { front: 1, sides: null, ...(kind === 'open' && { field: { region: 'held', ours: 'Crimson' } }) },
});
const scout: PilotResult['team'][number] = {
  status: 'standing',
  maxHp: 100,
  damage: 0,
  downs: 0,
  kills: 1,
  lastStand: false,
  rescued: [],
  cause: '',
};
const cleared: PilotResult = {
  team: [scout],
  primary: true,
  won: true,
  alloy: 0,
  shards: 0,
  cargo: [{ deployed: [], items: [] }],
};
function jobs(flight: Planned, seed: number, result = cleared) {
  const team = result.team.map((_one, seat) => ({ seat }));
  return deedsAt(flight, team, { ...result, ...fieldTasks(flight, seed, result) }, 0).jobs;
}

test('a marked kill needs the Hunt primary, including on a wipe after the kill', () => {
  const hunt = plan('open', 12);
  const shuttle = plan('open', 6);
  const marked: Planned = {
    ...shuttle,
    cause: { front: 1, sides: null, revision: 3, field: { region: 'held', ours: 'Crimson', after: After.intel } },
  };
  assert.equal(hasHunt(shuttle), false);
  assert.equal(hasHunt(hunt), true);
  assert.equal(hasHunt(marked), true);
  assert.equal(hasHunt({ ...marked, kind: 'hold' }), false);
  assert.equal(hasHunt({ ...marked, at: 'unknown' }), false);
  assert.deepEqual(jobs(hunt, 1, { ...cleared, team: [{ ...scout, kills: 0 }] }), []);
  assert.deepEqual(jobs(hunt, 1, { ...cleared, primary: false, won: false }), []);
  assert.deepEqual(jobs(marked, 1), ['target']);
  assert.deepEqual(jobs(hunt, 1, { ...cleared, team: [{ ...scout, status: 'left' }], won: false }), ['target']);
});

test('Last Shuttle can fall back after a missed rescue, stalled escort or death at the pad', () => {
  const shuttle = plan('open', 6);
  assert.deepEqual(jobs(shuttle, 3), ['engineers']);
  for (const seed of [8, 16, 2, 0]) assert.deepEqual(jobs(shuttle, seed), []);
  assert.deepEqual(jobs(shuttle, 3, { ...cleared, won: false }), []);
  assert.deepEqual(jobs(shuttle, 3, { ...cleared, primary: false }), []);
  assert.deepEqual(jobs(shuttle, 3, { ...cleared, team: [{ ...scout, status: 'carried' }] }), []);
  assert.deepEqual(
    jobs(plan('open', 2), 1, {
      ...cleared,
      team: [
        { ...scout, rescued: [1] },
        { ...scout, status: 'carried' },
      ],
    }),
    [],
  );
});

test('power routing, visiting the recorder and playing it after the copy are independent', () => {
  const contract = plan('expedition', 0);
  assert.deepEqual(jobs(contract, 9), []);
  assert.deepEqual(jobs(contract, 0), ['power']);
  assert.deepEqual(jobs(contract, 6), ['recorder']);
  assert.deepEqual(jobs(contract, 4), ['recorder', 'power']);
  assert.deepEqual(jobs(contract, 4, { ...cleared, won: false }), []);
  assert.deepEqual(jobs(contract, 4, { ...cleared, primary: false }), []);
  // This route skips a detour, but contract 2 ends at the box. A second hold is
  // still needed to play it after the main task at that station.
  assert.deepEqual(jobs(contract, 1), ['power']);
  assert.deepEqual(jobs(plan('expedition', 10), 1), ['recorder', 'power']);
  assert.deepEqual(jobs(plan('expedition', 10), 0), ['power']);
  // Cold needs isolation to reach the register. Send permits an unisolated return.
  assert.deepEqual(jobs(plan('expedition', 6), 9), ['power']);
  assert.deepEqual(jobs(plan('expedition', 2), 9), []);
  assert.deepEqual(jobs(plan('hold', 0), 4), []);
  assert.deepEqual(jobs(plan('conquest', 0), 4), []);
});
