import { test } from 'node:test';
import assert from 'node:assert/strict';
import { crewOf, now } from './crewForTests.ts';
import { mustered } from './muster.ts';
import { reportedRoster } from './recruitSave.ts';
import { weaponStats } from '../armory.ts';
import { dressedLook } from '../union/uniform.ts';
import { fieldLook } from './portrait.ts';
import { guns } from '../union/catalog.ts';
test('Reforged primaries survive crew reads with their actual serial, power and fittings. A dress order is personal.', () => {
  const crew = crewOf(2).crew();
  const before = mustered(crew, now)!;
  const id = crew.soldiers[0]!.serial;
  const sigil = { base: 1, mark: 2, tint: 3 };
  const frames = new Set(),
    skins = new Set();
  for (const item of guns) {
    crew.unionKit = { sigil, equipped: [item], dress: { [id]: { outfit: true, headgear: 1 } } };
    const saved = reportedRoster(JSON.stringify(crew));
    assert.ok(saved);
    const fitted = mustered(saved, now)!;
    assert.deepEqual(
      fitted.crew.map((row) => row.held),
      before.crew.map((row) => row.held),
    );
    assert.deepEqual(
      fitted.crew.map((row) => row.down),
      before.crew.map((row) => row.down),
    );
    const { person, gun } = fitted.crew.find((row) => row.person.id === crew.soldiers[0]!.id)!;
    assert.deepEqual(person.uniform, { outfit: true, headgear: 1, sigil });
    assert.equal(dressedLook(fieldLook(person.seed, person.faction), person.uniform).headset, 1);
    assert.equal(fitted.crew.filter((entry) => entry.person.uniform).length, 1);
    assert.ok(gun?.skin);
    frames.add(gun.variant);
    skins.add(gun.skin);
    const base = weaponStats(gun.variant),
      power = weaponStats(gun.variant, gun.archetype, gun.tuning);
    if (item === 'surge') {
      assert.ok(power.rpm > base.rpm);
      assert.ok(power.reload < base.reload);
    }
    if (item === 'veil') {
      assert.ok(power.range > base.range);
      assert.equal(gun.tuning?.spread, 15);
    }
    if (item === 'shatter') assert.ok(power.damage > base.damage);
  }
  assert.equal(frames.size, 3);
  assert.equal(skins.size, 3);
  delete crew.unionKit;
  assert.deepEqual(mustered(crew, now), before);
});
