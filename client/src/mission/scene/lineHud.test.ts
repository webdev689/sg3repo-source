import assert from 'node:assert/strict';
import { test } from 'node:test';
import type { FieldFront, FieldSite } from '../../rules/operation.ts';
import { lineHint, linePin } from './lineHud.ts';
import { nearbyDuty } from './lineOrders.ts';

const rescue: FieldSite = {
  x: 50,
  z: 0,
  kind: 'rescue',
  id: 1,
  state: 'open',
  actor: 42,
  hull: null,
  left: 65,
  near: 2,
  alarm: true,
  progress: 0,
};
const front: FieldFront<unknown> = {
  region: 'held',
  ours: 'Crimson',
  t: 25,
  phase: 'quiet',
  friends: [],
  crews: [],
  radio: null,
  sites: [rescue],
  strike: null,
  use: null,
  saved: 0,
  lost: 0,
  after: 0,
  distress: { site: 1, left: 32 },
};
const p = { x: 0, z: 0 };

test('the one urgent call reaches the compass and drops with the actor, window or evacuation', () => {
  assert.equal(linePin({ p, front })?.distance, 50);
  const { distress, ...quiet } = front;
  assert.equal(distress?.left, 32);
  assert.equal(linePin({ p, front: quiet }), undefined);
  for (const state of ['held', 'lost'] as const)
    assert.equal(linePin({ p, front: { ...front, sites: [{ ...rescue, state, alarm: false }] } }), undefined);
  assert.equal(linePin({ p, front: { ...front, phase: 'evac' } }), undefined);
});

test('new orders identify the engineer while legacy rescue remains readable', () => {
  const use = { does: 'rescue', held: 1, seconds: 2 } as const;
  for (const key of ['Use', 'A', 'E']) {
    assert.deepEqual(lineHint({ ...front, use }, key), [key + '   Hold · Stabilize engineer', { progress: 0.5 }]);
    const { after, ...legacy } = front;
    assert.equal(after, 0);
    assert.equal(lineHint({ ...legacy, use }, key)?.[0], key + '   Hold · Stabilize soldier');
  }
});

test('a dropped flight recorder stays actionable without a corpse until the signal ends', () => {
  const report = { ...rescue, kind: 'intel' as const, actor: null, id: 3, recorder: true };
  const live = { ...front, sites: [report], use: { does: 'intel' as const, recorder: true, held: 0.4, seconds: 1 } };
  assert.equal(linePin({ p, front: live })?.letter, 'F');
  assert.deepEqual(lineHint(live, 'Use'), ['Use   Hold · Recover Fletcher data', { progress: 0.4 }]);
  for (const inactive of [
    { ...report, left: 0 },
    { ...report, state: 'held' as const },
  ]) {
    assert.equal(linePin({ p, front: { ...live, sites: [inactive] } }), undefined);
  }
});

test('recovered intel marks the next approach until expiry, below an active rescue on the compass', () => {
  const approach = { x: 0, z: -35, left: 12 };
  const report = { ...front, sites: [], approach };
  assert.deepEqual(linePin({ p, front: report }), { id: 0, focus: false, bearing: 0, distance: 35, threat: 'contact' });
  assert.equal(linePin({ p, front: { ...front, approach } })?.letter, '+');
  const local = { ...rescue, x: 8, id: 9, alarm: false };
  assert.equal(linePin({ p, front: { ...report, sites: [local] } })?.threat, 'contact');
  assert.equal(linePin({ p, front: { ...report, approach: { ...approach, left: 0 } } }), undefined);
  assert.equal(linePin({ p, front: { ...report, phase: 'evac' } }), undefined);
});

test('a sentry reports its current sector and a dead or missing soldier cannot keep a duty on the HUD', () => {
  const man = { id: 11, hp: 1, t: 2, x: 8, z: -2 };
  const duty = { id: man.id, order: 'sentry', to: [8, -2], bearing: -Math.PI / 2 } as const;
  const watch = { ...front, friends: [man], duties: [duty] };
  assert.deepEqual(nearbyDuty(watch, p), { label: 'SENTRY', activity: 'WATCH · W', contact: false });
  assert.deepEqual(nearbyDuty({ ...watch, duties: [{ ...duty, contact: true }] }, p), {
    label: 'SENTRY',
    activity: 'CONTACT · W',
    contact: true,
  });
  const displaced = { ...duty, to: [40, -10] as const, moving: false };
  assert.equal(nearbyDuty({ ...watch, duties: [displaced] }, p)?.activity, 'WATCH · W');
  assert.equal(nearbyDuty({ ...watch, duties: [{ ...duty, moving: true }] }, p)?.activity, 'MOVING · W');
  assert.equal(nearbyDuty({ ...watch, friends: [{ ...man, hp: 0 }] }, p), undefined);
  assert.equal(nearbyDuty({ ...watch, friends: [] }, p), undefined);
  assert.equal(nearbyDuty({ ...watch, duties: [{ ...duty, id: 33 }] }, p), undefined);
  assert.equal(nearbyDuty(front, p), undefined);
});
