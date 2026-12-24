import assert from 'node:assert/strict';
import { test } from 'node:test';
import type { ArmoryState } from '../../../shared/armory.ts';
import { gunRecord } from '../../../shared/crew/marketWeapon.ts';
import { effectRules as rules, fieldEffects } from './fieldEffects.ts';

/** What a player reads of the perk `name`. */
function words(name: string) {
  const roll = ['Red Planet', 'Cold Blooded', 'Withdrawal'].includes(name) ? [name, 'Deadeye'] : [name, 'Scavenger'];
  const perks = name === 'Scavenger' ? ['Scavenger', 'Deadeye'] : roll;
  const gun = { id: 'g', f: 'Crimson', level: 20, xp: 0, rarity: 2, perks, upgrades: {} };
  return gunRecord(gun as never)!.perks[0]!.text;
}
const share = (value: number) => `${Math.round(value * 100)}%`;

test('every number of a buff is the one its perk is sold with', () => {
  const says = (name: string, ...parts: string[]) => {
    for (const part of parts) assert.ok(words(name).includes(part), `${name}: ${part}`);
  };
  says('Deadeye', share(rules.deadeyeSpread), 'four stacks');
  assert.equal(rules.deadeyeMax, 4);
  says('Desperation', share(rules.desperationSpeed), `below ${rules.desperationHp} health`);
  says('Scavenger', share(rules.scavengerAmmo));
  says('Entrenched', share(rules.entrenchedRecoil));
  says('Executioner', share(rules.executionerDamage), `below ${share(rules.executionerHp)}`);
  says('Momentum', share(rules.momentumSpread), share(rules.momentumRecoil), `${rules.momentumMs / 1000} seconds`);
  says('Last Reserve', share(rules.reserveDamage), `below ${share(rules.reserveAmmo)}`);
  says('Field Medic', share(rules.medicSpeed), `${rules.medicMs / 1000} seconds`);
  says('Withdrawal', share(rules.withdrawalDamage), share(rules.withdrawalHeat));
  says('Cold Blooded', share(rules.coldDamage), 'Four seconds');
  assert.equal(rules.coldMs, 4000);
  says('Red Planet', `in ${rules.chainMs / 1000} seconds`, `${rules.cooldownMs / 1000} seconds`);
});

const armory: ArmoryState = {
  foundry: 'Crimson',
  variant: 0,
  sight: 0,
  weapon: 'Claret',
  mag: 24,
  interval: 0.1,
  reload: 1.5,
  commit: 1.5,
  rounds: 24,
  loadedRounds: 24,
  reserve: 192,
  heat: 0,
  pressure: 1,
  damage: 10,
  rpm: 600,
  range: 18,
  capacity: 192,
  shot: -1,
};
const field = {
  t: 20,
  dead: false,
  gun: 'Crimson',
  armory,
  p: { x: 0, z: 0, yaw: 0, hp: 100, motion: { low: false } },
  host: [] as { id: number; kind: string; hp: number; full: number; x: number; z: number; t: number }[],
};
const foe = { id: 4, kind: 'husk', hp: 1, full: 5, x: 0.2, z: -8, t: 3 };

test('a buff shows only while its perk is awake, in hand and at work', () => {
  const edge = { precise: 0, stacks: 2, killed: 1, chain: [1], ready: 0, medic: 0, rate: 1 };
  const armed = { ...field, armory: { ...armory, perks: ['Cold Blooded', 'Executioner'], edge } };
  const names = (run: Parameters<typeof fieldEffects>[0]) => fieldEffects(run)?.effects.map((effect) => effect.name);
  assert.deepEqual(names(field), []);
  assert.deepEqual(names(armed), ['Cold Blooded']);
  assert.deepEqual(names({ ...armed, host: [foe] }), ['Cold Blooded', 'Executioner']);
  // Out of the line of the gun, behind it or dead, nobody is there to finish off.
  for (const change of [{ x: 3 }, { z: 8 }, { hp: 0 }, { t: -1 }])
    assert.deepEqual(names({ ...armed, host: [{ ...foe, ...change }] }), ['Cold Blooded']);
  assert.deepEqual(names({ ...armed, dead: true }), []);
  assert.equal(names({ ...armed, gun: 'Gatling' }), undefined);
  const [cold] = fieldEffects(armed)!.effects;
  assert.deepEqual([cold!.value, cold!.tag, cold!.ms], ['Damage +8%', '×2', 3000]);
});

test('the well and its rest are read off the rules’ own clocks', () => {
  const edge = { precise: 0, stacks: 0, killed: 0.5, chain: [], ready: 14.5, medic: 0, rate: 1 };
  const run = { ...field, armory: { ...armory, perks: ['Red Planet'], edge }, well: { born: 19.5 } };
  const rows = fieldEffects(run)!.effects.map(({ name, ms }) => [name, Math.round(ms ?? -1)]);
  assert.deepEqual(rows, [
    ['Gravity well', 1500],
    ['Red Planet', 14500],
  ]);
});
