import assert from 'node:assert/strict';
import { test } from 'node:test';
import { archetypeName, archetypeOf, archetypesFor, isWeaponTuning, variantFor, weaponStats } from './armory.ts';

test('the fifteen archetypes preserve every original frame and expose three choices per family', () => {
  const families = [
    ['medium', 'high', 'burst'],
    ['high', 'medium', 'burst'],
    ['low', 'medium', 'burst'],
    ['low', 'medium', 'high'],
    ['low', 'high', 'burst'],
  ];
  const legacy = [780, 350, 240, 750, 60, 96, 78, 150, 100, 150];
  for (let variant = 0; variant < legacy.length; variant++) {
    assert.equal(variantFor(variant, archetypeOf(variant)), variant);
    assert.equal(weaponStats(variant).rpm, legacy[variant]);
    assert.deepEqual(archetypesFor(variant), families[variant >> 1]);
    for (const id of archetypesFor(variant)) {
      assert.ok(archetypeName(id));
      const key = variantFor(variant, id);
      assert.equal(key >> 1, variant >> 1);
      assert.deepEqual(weaponStats(variant, id), weaponStats(key, id));
    }
  }
  assert.throws(() => variantFor(7, 'burst'));
  assert.throws(() => weaponStats(3, 'low'));
  for (const invalid of [-1, 1.5, 10, NaN]) assert.throws(() => archetypesFor(invalid));
});

test('upgrades preserve fractional damage and speed and always produce whole ammunition', () => {
  const tuning = { damage: 25, range: 30, rpm: 10, reload: 20, mag: 24, capacity: 25, recoil: 20, spread: 15 };
  assert.deepEqual(weaponStats(7, 'high', tuning), {
    damage: 47.5,
    rpm: 250.8,
    range: 13,
    reload: 2 / 1.2,
    mag: 15,
    capacity: 188,
  });
  assert.ok(isWeaponTuning({}));
  const max = { damage: 70, rpm: 30, range: 50, reload: 60, mag: 80, capacity: 65, spread: 40, recoil: 40 };
  assert.ok(isWeaponTuning(max));
  for (const [key, limit] of Object.entries(max)) {
    assert.throws(() => weaponStats(0, 'high', { [key]: limit + 1 }));
    assert.throws(() => weaponStats(0, 'high', { [key]: -1 }));
  }
  for (const bad of [null, [], { damage: 1.2 }, { spread: '2' }, { unknown: 1 }]) assert.ok(!isWeaponTuning(bad));
});
