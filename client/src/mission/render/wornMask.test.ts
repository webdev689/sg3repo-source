import assert from 'node:assert/strict';
import { test } from 'node:test';
import { MASK, wornMask } from './wornMask.ts';
import { WORN, wornAs } from './wornShader.ts';

test('the mask is the same each time, and holds grain, soil, cuts and cracks', () => {
  const mask = wornMask();
  assert.equal(mask.length, MASK * MASK * 4);
  assert.deepEqual(wornMask(), mask);
  for (const channel of [0, 1, 2, 3]) {
    const values = new Set(mask.filter((_value, i) => i % 4 === channel));
    assert.ok(values.size > 1, `channel ${channel}: ${values.size} values`);
  }
});

test('a clean vehicle that nobody can crash is not worn, and a called one tells its four sides', () => {
  assert.equal(wornAs(undefined, WORN.panther, WORN.hull), undefined);
  assert.deepEqual(wornAs({ sides: [0.1, 0.2, 0.3, 0.4], dirt: 0.5 }, WORN.meerkat, WORN.turret), [
    ...[0.1, 0.2, 0.3, 0.4, 0.5],
    WORN.meerkat,
    WORN.turret,
  ]);
});
