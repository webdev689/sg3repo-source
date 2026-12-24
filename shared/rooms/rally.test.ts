import assert from 'node:assert/strict';
import { test } from 'node:test';
import type { FieldRecord } from '../crew/fieldSources.ts';
import { openingRecruit } from '../crew/recruitRoster.ts';
import { fieldRecord, starfarerRecord } from '../crew/starfarer.ts';
import { type Soldier, sayOf, toldOf } from './rally.ts';

const field: FieldRecord = {
  ...{ handling: 'H2', skill: '', habit: 'T3', conditioning: 'C1' },
  ...{ drills: ['Rescue'], bionics: ['left arm'], effects: [{ id: 'B2', remaining: 1, limb: 'left arm' }] },
};
const soldier: Soldier = {
  ...{ name: 'Ada', call: 'Lark', faction: 'Jovian', seed: 7, points: 14, field },
  gun: { foundry: 'Jovian', variant: 2, sight: 0, perks: ['Momentum', 'Deadeye'] },
};
const say = (one: object) =>
  sayOf(JSON.stringify({ ready: true, squad: [{ ...soldier, ...one }], brought: [], flight: null, down: null }));
const heard = (change: object) => say({ field: { ...field, ...change } })?.squad[0]?.field;

test('a room hears who a soldier is and what their gun does, as their crew has them', () => {
  assert.deepEqual(say({})?.squad, [soldier]);
  assert.equal(say({ field: null })?.squad[0]?.field, null);
  const recruit = starfarerRecord(openingRecruit('Mariner', { seed: 9, points: 0 }), 'Mariner')!;
  assert.deepEqual(say({ field: fieldRecord(recruit) })?.squad[0]?.field, fieldRecord(recruit));
});

test('a page’s word that no Starfarer could be is refused whole', () => {
  assert.equal(heard({ handling: 'C1' }), undefined, 'a trait of another kind');
  assert.equal(heard({ conditioning: 'C9' }), undefined);
  assert.equal(heard({ drills: ['Rescue', 'Movement'] }), undefined, 'more drills than the rank opens');
  assert.equal(heard({ bionics: ['left arm', 'left arm'] }), undefined);
  assert.equal(heard({ bionics: ['tail'] }), undefined);
  assert.equal(heard({ effects: [1, 2, 3].map((n) => ({ id: `B${n}`, remaining: 1 })) }), undefined);
  assert.equal(heard({ effects: [{ id: 'B1' }] }), undefined);
  assert.equal(say({ gun: { ...soldier.gun, perks: ['Momentum', 'Momentum'] } }), null);
  assert.equal(say({ gun: { ...soldier.gun, perks: 'Momentum' } }), null);
  assert.equal(say({ field: undefined }), null, 'a page of an older build');
});

test('a room hears the four pieces a commander brings, and none that are not four', () => {
  const four = ['beam', 'supply', 'strike', 'boost'].map((id) => ({ id, rank: 1 }));
  const bring = (brought: unknown) =>
    sayOf(JSON.stringify({ ready: true, squad: [], brought, flight: null, down: null }));
  assert.deepEqual(bring(four)?.brought, four);
  for (const odd of [
    four.slice(1),
    [...four, four[0]],
    [...four.slice(1), { id: 'beam', rank: -1 }],
    'beam',
    undefined,
  ])
    assert.equal(bring(odd), null);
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
