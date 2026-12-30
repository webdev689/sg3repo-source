import assert from 'node:assert/strict';
import { test } from 'node:test';
import { attireFrom, courtCut, options, style, withOutfits } from '../../../shared/crew/look.ts';
import { body, given } from '../../../shared/rustForTests.ts';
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

test('receipts survive a commander reload, with faction attires outside the rules’ outfit range', () => {
  const count = Number(/\("outfit", (\d+)\)/.exec(given('tables.rs', 'LOOK_OPTIONS'))?.[1]);
  assert.equal(count, options.outfit.length);
  assert.equal(count, attireFrom);
  const save = { save: 'orbit', intro: {}, look, wardrobe: { outfit: 1 << 1, headset: 1 << 2 } };
  for (const outfit of Object.values(courtCut)) {
    const before = { ...save, look: { ...look, outfit } };
    assert.equal(lookOf(before).outfit, 0);
    const after = JSON.parse(withOutfits(JSON.stringify(before), [outfit])) as typeof before;
    assert.deepEqual(wardrobeOf(after), { outfit: [0, 1, outfit], headset: [0, 2] });
    assert.deepEqual(lookOf(after), before.look);
    assert.equal(style(before.look).outfit, outfit);
  }
  assert.deepEqual(wardrobeOf({ ...save, wardrobe: { outfit: 1 << attireFrom, headset: 0 } }).outfit, [0]);
});

test('a legacy Envoy receipt opens the current garment once, and only with a receipt', () => {
  for (const outfit of [2, 3]) {
    const file = { save: 'orbit', intro: {}, look: { ...look, outfit } };
    assert.equal(lookOf(file).outfit, 0);
    for (const bits of [4, 8, 12]) {
      const saved = { ...file, wardrobe: { headset: 4, outfit: bits } };
      assert.deepEqual(wardrobeOf(saved), { outfit: [0, 2], headset: [0, 2] });
      assert.equal(lookOf(saved).outfit, 2);
    }
  }
});
