import assert from 'node:assert/strict';
import { test } from 'node:test';
import { recovered } from './recovery.ts';

test('Medpatch slots have unique stable IDs, health values and distinct carried or secured quantities', () => {
  const stock = { credits: 0, alloy: 0, plate: [], medkit: Object.freeze([4, 1, 1, 1, 2]) };
  for (const secured of [false, true]) {
    const slots = recovered(stock, secured);
    assert.deepEqual(
      slots.map(({ id, count }) => [id, count]),
      [
        ['Lootmedkit2', '3'],
        ['Lootmedkit2-1', '1'],
        ['Lootmedkit1', '1'],
        ['Lootmedkit0', '3'],
        ['Lootmedkit0-1', '1'],
      ],
    );
    for (const [i, item] of slots.entries()) {
      assert.ok(item.detail.includes(secured ? 'Secured' : 'Carried'));
      assert.ok(item.detail.includes([75, 75, 50, 25, 25][i] + '% max HP'));
      assert.doesNotMatch(item.name, /Isotope|Legendary/);
      assert.equal(item.action, undefined);
    }
  }
  assert.deepEqual(stock.medkit, [4, 1, 1, 1, 2]);
});

test('inspection counts the actual stock for split and grouped stacks, including old grades', () => {
  const stock = { credits: 0, alloy: 0, plate: [], medkit: [4, 0, 1, 180, 3] };
  const slots = recovered(stock, false);
  assert.deepEqual(
    slots.map(({ inspection }) => [inspection?.tier, inspection?.count, inspection?.facts.stats[0]?.value]),
    [
      [2, 183, '75%'],
      [2, 1, '75%'],
      [0, 3, '25%'],
      [0, 1, '25%'],
    ],
  );
  assert.ok(recovered(stock, true).every(({ inspection }) => !inspection));
});
