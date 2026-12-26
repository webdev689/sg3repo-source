import assert from 'node:assert/strict';
import { test } from 'node:test';
import { body } from '../../../shared/rustForTests.ts';
import { lookOf, officer, wardrobeOf } from './wardrobe.ts';

const look = { face: 0, skin: 2, hair: 1, color: 1, beard: 1, headset: 2, outfit: 1 };

test('a commander has the outfit they start in, no hat, and what they bought', () => {
  const soldier = { save: 'breach', look, intro: {} };
  const officer = { save: 'orbit', look, intro: {} };
  assert.deepEqual(wardrobeOf(soldier), { outfit: [4], headset: [0] });
  assert.deepEqual(wardrobeOf(officer), { outfit: [0], headset: [0] });
  // A file from before the wreck's opening never met the ring.
  assert.deepEqual(wardrobeOf({ save: 'orbit', look }).outfit, [4]);
  assert.deepEqual(wardrobeOf({ ...officer, wardrobe: { headset: 0b0100, outfit: 0b10010 } }), {
    outfit: [0, 1, 4],
    headset: [0, 2],
  });
  assert.deepEqual(lookOf(soldier), { ...look, headset: 0, outfit: 4 });
  assert.deepEqual(lookOf(officer), { ...look, headset: 0, outfit: 0 });
  assert.deepEqual(lookOf({ ...officer, wardrobe: { headset: 0b0100, outfit: 0b10 } }), look);
});

test("the checkpoints a commander is an officer from are the rules'", () => {
  const theirs = [...body('steps.rs', 'officer').matchAll(/Step::(\w+)/g)].map(([, step]) => step!.toLowerCase());
  assert.deepEqual([...officer].sort(), theirs.sort());
});
