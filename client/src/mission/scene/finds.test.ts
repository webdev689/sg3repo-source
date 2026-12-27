import assert from 'node:assert/strict';
import { test } from 'node:test';
import { itemName } from '../../../../shared/crew/cargo.ts';
import { contents } from '../../../../shared/crew/fieldCargo.ts';
import { lootTier } from '../../../../shared/loot.ts';
import { takes } from './finds.ts';

test('the field prompt names the nearest untaken lot with the same part and grade as its receipt', () => {
  const p = { x: 0, z: 0 };
  const caseAt = { x: 1, z: 0, kind: 'weapon', count: 1, seed: 87, taken: null } as const;
  const stock = { ...caseAt, x: 1.8, kind: 'alloy', seed: 17 } as const;
  const part = contents(caseAt)[0]!;
  const line = takes(p, [stock, caseAt]);
  assert.ok(line.includes(lootTier(part.tier) + ' ' + itemName(part.item)));
  const next = takes(p, [stock, { ...caseAt, taken: 0 }]);
  assert.match(next, /Materials ×3 \+1/);
  assert.equal(takes(p, [{ ...stock, taken: 0 }]), '');
});
