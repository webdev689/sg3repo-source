import assert from 'node:assert/strict';
import { test } from 'node:test';
import type { FieldRecord } from '../crew/fieldSources.ts';
import { type Soldier, sayOf, toldOf } from './rally.ts';

const field: FieldRecord = {
  ...{ handling: 'H2', skill: '', habit: 'T3', conditioning: 'C1' },
  ...{ drills: ['Rescue'], bionics: ['left arm'], effects: [{ id: 'B2', remaining: 1, limb: 'left arm' }] },
};
const soldier: Soldier = {
  ...{ name: 'Ada', call: 'Lark', faction: 'Jovian', seed: 7, points: 14, field },
  gun: { foundry: 'Jovian', variant: 2, sight: 0, perks: ['Momentum', 'Deadeye'] },
};
const say = (change: object = {}) =>
  sayOf(JSON.stringify({ ready: true, squad: ['s1-1'], brought: [], flight: null, down: null, ...change }));

test('a room hears who a commander names for their pads, and whether the mission waits for them', () => {
  assert.deepEqual(say(), { ready: true, squad: ['s1-1'], brought: [], flight: null, down: null, paused: false });
  assert.equal(say({ paused: true })?.paused, true);
  assert.deepEqual(say({ squad: [] })?.squad, []);
  for (const squad of [undefined, 's1-1', [7], [''], ['s1-1', 's1-1'], [soldier], ['a', 'b', 'c', 'd', 'e']])
    assert.equal(say({ squad }), null, JSON.stringify(squad));
});

test('a room hears the four pieces a commander brings, and none that are not four', () => {
  const four = ['beam', 'supply', 'strike', 'boost'];
  assert.deepEqual(say({ brought: four })?.brought, four);
  for (const brought of [four.slice(1), [...four, 'gatling'], ['beam', 'beam', 'strike', 'boost'], 'beam', undefined])
    assert.equal(say({ brought }), null);
});

test('a soldier of the Company is told of with the words of what they have', () => {
  const told = toldOf(soldier);
  assert.deepEqual(
    [told.traits, told.drills, told.effects].map((rows) => rows.map(({ name }) => name)),
    [['Patient', 'Light Footed', 'Sturdy'], ['Rescue'], ['Adapted']],
  );
  assert.deepEqual([told.rank, told.bionics], ['Sergeant', ['left arm']]);
  assert.deepEqual(toldOf({ ...soldier, field: null }).traits, []);
});
