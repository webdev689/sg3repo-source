import assert from 'node:assert/strict';
import { test } from 'node:test';
import { lootColor, lootTier } from './loot.ts';
import {
  medpatchCounts,
  medpatchLimit,
  medpatchPercent,
  medpatchStacks,
  supplyTier,
  supplyTiers,
} from './supplyGrades.ts';

test('utility and throw grades share three names and colours, with separate Medpatch tuning', () => {
  assert.deepEqual(supplyTiers.map(lootTier), ['Common', 'Uncommon', 'Rare']);
  assert.deepEqual(
    supplyTiers.map((tier) => lootColor({ kind: 'medkit', tier })),
    ['#e1e7e4', '#92d69b', '#82c7ff'],
  );
  assert.deepEqual([0, 1, 2, 3, 4].map(supplyTier), [0, 1, 2, 2, 2]);
  assert.deepEqual([0, 1, 2, 3, 4].map(medpatchPercent), [25, 50, 75, 75, 75]);
  assert.equal(medpatchLimit, 3);
  assert.deepEqual([3, 4].map(lootTier), ['Legendary', 'Isotope']);
});

test('only the same grade stacks, a fourth patch starts another stack, and recovery preserves old balances', () => {
  const bins = Object.freeze([4, 2, 1, 2, 4]);
  assert.deepEqual(medpatchCounts(bins), [4, 2, 7]);
  assert.deepEqual(
    [...medpatchStacks(bins)].map((stack) => [stack.tier, stack.count, stack.index]),
    [
      [2, 3, 0],
      [2, 3, 1],
      [2, 1, 2],
      [1, 2, 0],
      [0, 3, 0],
      [0, 1, 1],
    ],
  );
  assert.deepEqual([...medpatchStacks([])], []);
  assert.deepEqual([...medpatchStacks([0, 3])], [{ tier: 1, count: 3, index: 0, copies: 1 }]);
});

test('no missing patches, empty slots or oversized stacks across partial, full and legacy balances', () => {
  for (const n of [0, 1, 2, 3, 4, 8, 9, 10, 179, 180, 181, 183, 184, 0xffffffff]) {
    const stacks = [...medpatchStacks([n, n, n, n, n])];
    assert.ok(stacks.length <= 3 * 61);
    assert.ok(stacks.every((stack) => stack.count > 0 && stack.count <= 3));
    assert.equal(
      stacks.reduce((sum, stack) => sum + stack.copies * stack.count, 0),
      n * 5,
    );
    assert.deepEqual(
      supplyTiers.map((t) => stacks.filter((stack) => stack.tier === t).reduce((sum, stack) => sum + stack.copies, 0)),
      [Math.ceil(n / 3), Math.ceil(n / 3), n],
    );
  }
});
