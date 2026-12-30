import assert from 'node:assert/strict';
import { test } from 'node:test';
import type { FieldRecord } from '../crew/fieldSources.ts';
import { fieldRecord } from '../crew/starfarer.ts';
import { type Soldier, sayOf, toldOf, sameAssignment, sameField } from './rally.ts';

const field: FieldRecord = {
  ...{ handling: 'H2', skill: '', habit: 'T3', conditioning: 'C1' },
  ...{ drills: ['Rescue'], bionics: ['left arm'], effects: [{ id: 'B2', remaining: 1, limb: 'left arm' }] },
};
const soldier: Soldier = {
  ...{ name: 'Ada', call: 'Lark', faction: 'Jovian', seed: 7, points: 70, field },
  gun: { foundry: 'Jovian', variant: 2, sight: 0, perks: ['Momentum', 'Deadeye'] },
};

test('a page names those on its pads by their ids, four at most and nobody twice, or its word is refused whole', () => {
  const heard = (squad: unknown) => sayOf(JSON.stringify({ ready: true, squad, flight: null, down: null }))?.squad;
  for (const squad of [[], ['s1-1'], ['s1-1', 's2-2', 's3-3', 's4-4']]) assert.deepEqual(heard(squad), squad);
  for (const odd of [['s1-1', 's1-1'], ['a', 'b', 'c', 'd', 'e'], [soldier], [''], [7], 's1-1', undefined])
    assert.equal(heard(odd), undefined);
});

test('a page says where its commander is, at the pads where it says nothing known, and marks a point of the ground', () => {
  const heard = (more: object) => sayOf(JSON.stringify({ squad: [], ...more }))!;
  const places = ['console', 'vessel', 'city', 'pads', 'moon', undefined].map((place) => heard({ at: place }).at);
  assert.deepEqual(places, ['console', 'vessel', 'city', 'pads', 'pads', 'pads']);
  // A page from before the lock chose at the pads, and was locked in once it stood there.
  const locks = [{ at: 'pads' }, { at: 'vessel' }, { at: 'pads', locked: false }, { at: 'vessel', locked: true }];
  assert.deepEqual(
    locks.map((said) => heard(said).locked),
    [true, false, false, true],
  );
  assert.deepEqual(heard({ mark: { x: 4, z: -9.5, y: 2 } }).mark, { x: 4, z: -9.5 });
  for (const mark of [null, {}, { x: 'a', z: 1 }, { x: 1e9, z: 1 }]) assert.equal(heard({ mark }).mark, null);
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

test('a squadmate retains their drill, throwable, second weapon and protection totals on the briefing pads', () => {
  const loadout: FieldRecord = {
    ...field,
    handling: 'H7',
    protection: { hp: 26, stamina: -8 },
    secondary: { foundry: 'Jovian', variant: 8, sight: 0 },
    utility: 'repairTool',
    throwable: 'inferno',
    brought: 0,
  };
  assert.deepEqual(fieldRecord(toldOf({ ...soldier, field: loadout })), loadout);
});

test('an incoming hunt requires fresh consent but another report of the same conditions keeps the landing', () => {
  const named = (after: number, revision: number) =>
    ({
      at: 'nacre/east-pier',
      kind: 'open',
      day: 1,
      won: 1,
      level: 1,
      cause: { front: 3, sides: null, field: { region: 'held', ours: 'Crimson', after }, revision },
    }) as const;
  assert.equal(sameAssignment(named(0, 0), named(8, 1)), false);
  assert.equal(sameField(named(0, 0), named(8, 1)), false);
  assert.equal(sameAssignment(named(8, 1), named(8, 2)), true);
  assert.equal(sameField(named(8, 1), named(8, 2)), true);
});
