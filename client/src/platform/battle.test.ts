import assert from 'node:assert/strict';
import { test } from 'node:test';
import { battles, battleVariant } from './battle.ts';

test('a shared seed rotates through all seven field orders, with an introductory classic battle', () => {
  const variants = new Set<number>();
  for (let seed = 0; seed < 1024; seed++) {
    const battle = battleVariant(seed, 2);
    assert.equal(battleVariant(seed, 0), 0);
    assert.equal(battleVariant(seed + 2 ** 32, 2), battle);
    variants.add(battle);
  }
  assert.equal(variants.size, battles.length);
  assert.equal(new Set(battles.map(({ key }) => key)).size, 7);
});
