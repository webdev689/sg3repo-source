import assert from 'node:assert/strict';
import { test } from 'node:test';
import type { FieldFront, FieldSite } from '../../rules/operation.ts';
import { lineHint, linePin } from './lineHud.ts';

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
