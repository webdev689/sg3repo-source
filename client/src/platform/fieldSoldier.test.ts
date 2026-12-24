import assert from 'node:assert/strict';
import { test } from 'node:test';
import type { FieldSoldier } from '../../../shared/fieldSoldier.ts';
import { fullHealth, patchable, serviceReadings } from './fieldSoldier.ts';
import { injury } from './portrait/portraitMood.ts';

const sturdy: FieldSoldier = {
  maxHp: 110,
  maxStamina: 95,
  bionicArm: false,
  low: false,
  damage: 30,
  healed: 12,
  downs: 0,
};
const run = (health: number, soldier: FieldSoldier = sturdy) => ({ p: { hp: health }, soldier });

test('health is judged against the soldier, and an older state has the hundred it always had', () => {
  assert.equal(fullHealth(run(1)), 110);
  assert.equal(fullHealth({}), 100);
  assert.deepEqual([patchable(run(110)), patchable(run(109)), patchable({ p: { hp: 100 } })], [false, true, false]);
  assert.equal(patchable(run(20, { ...sturdy, bionicArm: true })), false, 'no Medpatch works on metal');
  assert.deepEqual([injury(27.5, 110), injury(38, 110), injury(39, 110)], ['critical', 'wounded', null]);
  assert.deepEqual([injury(25), injury(34), injury(35)], ['critical', 'wounded', null]);
});

test('the pause card reads the deployment, and what Second Wind is about', () => {
  assert.deepEqual(serviceReadings(run(80)), {
    maxHp: 110,
    maxStamina: 95,
    lowHp: false,
    damage: 30,
    healed: 12,
    downs: 0,
  });
  assert.equal(serviceReadings({ p: { hp: 80 } }), undefined);
  const wind = (health: number, wait: number, left: number) =>
    serviceReadings(run(health, { ...sturdy, wind: { wait, left } }))?.wind;
  assert.equal(wind(30, 4.2, 20), 'Second Wind · Wait 5 s · 20 HP left');
  assert.equal(wind(30, 0, 12), 'Second Wind · Healing · 12 HP left');
  assert.equal(wind(50, 8, 12), 'Second Wind · At least half health · 12 HP left');
  assert.equal(wind(30, 0, 0), 'Second Wind · Spent · 0 HP left');
  assert.equal(wind(0, 8, 20), 'Second Wind · Down · 20 HP left');
});
