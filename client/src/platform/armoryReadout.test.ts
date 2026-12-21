import assert from 'node:assert/strict';
import { test } from 'node:test';
import { weaponEffects, type EffectRules, type Reading } from './armoryReadout.ts';

// Deliberately different from the live tuning. A readout that caches a particular
// Armory release's timings or percentages must fail these checks.
const rules: EffectRules = {
  wellMs: 800,
  wellDamage: 16,
  wellTickMs: 100,
  cooldownMs: 4000,
  chainMs: 2500,
  chainKills: 4,
  coldMs: 1500,
  coldDamage: 0.08,
  momentumMs: 1000,
  momentumSpread: 0.12,
  momentumRecoil: 0.17,
  medicSpeed: 0.3,
  medicMs: 2000,
  resonanceRecovery: 0.22,
  resonanceDuration: (rpm) => rpm * 2,
  pressureSpread: 0.6,
  pressureRecoil: 0.4,
  pressureDuration: (rpm) => rpm * 3,
  deadeyeSpread: 0.06,
  deadeyeMax: 6,
  withdrawalHeat: 0.8,
  withdrawalDamage: 0.14,
  desperationHp: 41,
  desperationSpeed: 0.21,
  reserveAmmo: 0.1,
  reserveDamage: 0.06,
  entrenchedRecoil: 0.27,
  executionerHp: 0.25,
  executionerDamage: 0.11,
  pierceDamage: 0.35,
  scavengerAmmo: 0.18,
};
const target = { id: 2, kind: 'husk', hp: 24, max: 100, distance: 12, death: null };
function reading(perks: string[], change: Partial<Reading> = {}): Reading {
  return Object.freeze({
    f: 'Crimson',
    crimson: true,
    blade: false,
    end: '',
    health: 100,
    time: 600,
    killed: -Infinity,
    has: (name: string) => perks.includes(name),
    hole: null,
    readyHole: 0,
    chain: [],
    stacks: 0,
    medUntil: 0,
    top: target,
    res: 0,
    resUntil: 0,
    resId: null,
    precise: 0,
    v: { rpm: 500, capacity: 80 },
    pressure: 1,
    frac: 0,
    rate: 500,
    ammo: 80,
    crouch: false,
    formation: 'Pack',
    foes: [target],
    ...change,
  });
}

test('Red Planet reads separate deadlines for the well and cooldown without advancing a paused weapon', () => {
  const gun = reading(['Red Planet', 'Field Medic', 'Momentum', 'Deadeye'], {
    hole: { start: 200 },
    readyHole: 4200,
    killed: 200,
    medUntil: 1700,
    precise: 3,
  });
  const rows = weaponEffects(gun, rules);
  assert.deepEqual(weaponEffects(gun, rules), rows);
  assert.deepEqual(
    rows.map(({ icon, value, tag, ms: remaining }) => [icon, value, tag, remaining]),
    [
      ['well', '16 damage / 100 ms', 'Active', 400],
      ['cycle', 'Cooldown', 'Cooldown', 3600],
      ['fast', 'Spread −12% · Recoil −17%', 'Active', 600],
      ['medic', 'Vent speed +30%', 'Active', 1100],
      ['focus', 'Spread −18%', '×3', undefined],
    ],
  );
  assert.deepEqual(
    rows.map((row) => row.ratio),
    [0.5, 0.9, 0.6, 0.55, 0.5],
  );
  assert.equal(rows[1]?.cooldown, true);
  assert.equal(weaponEffects({ ...gun, time: 1000 }, rules)[0]?.icon, 'cycle');
  assert.equal(weaponEffects({ ...gun, time: 4200 }, rules)[0]?.tag, 'Ready');
  for (const change of [{ blade: true }, { health: 0 }, { end: 'done' }])
    assert.deepEqual(weaponEffects({ ...gun, ...change }, rules), []);
});

test('the first kill starts the chain clock and its last instant is inclusive', () => {
  const gun = reading(['Red Planet'], { chain: [0, 100], time: 2500 });
  assert.deepEqual(weaponEffects(gun, rules), [
    { name: 'Red Planet', icon: 'planet', tag: 'Chain', count: 2, value: 'Direct kills 2 / 4', ms: 0, ratio: 0 },
  ]);
  assert.equal(weaponEffects({ ...gun, time: 2501 }, rules)[0]?.tag, 'Ready');
});

test('stacks expire on range time, and heat reflects the effective firing rate', () => {
  const stacked = reading(['Cold Blooded'], { stacks: 3, killed: 100 });
  assert.deepEqual(weaponEffects(stacked, rules), [
    { name: 'Cold Blooded', icon: 'frost', value: 'Damage +24%', tag: '×3', ms: 1000, ratio: 2 / 3 },
  ]);
  assert.deepEqual(weaponEffects({ ...stacked, time: 1600 }, rules), []);
  const cold = reading(['Withdrawal'], { rate: 499, frac: 0.4 });
  assert.equal(weaponEffects(cold, rules)[0]?.value, 'Fire rate −<1%');
  assert.equal(weaponEffects({ ...cold, frac: 0.8 }, rules)[0]?.value, 'Damage +14%');
});

test('pressure recovers with fire rate, resonance stays on the live target', () => {
  const fluid = reading([], { f: 'Jovian', crimson: false, pressure: 0.25 });
  const [row] = weaponEffects(fluid, rules);
  assert.equal(row?.ms, 1125);
  assert.equal(row?.value, 'Spread −15% · Recoil −10%');
  assert.equal(weaponEffects({ ...fluid, pressure: 1 }, rules)[0]?.ms, undefined);
  const beam = reading([], { f: 'Saturnian', crimson: false, res: 2, resId: target.id, resUntil: 1100 });
  const [resonance] = weaponEffects(beam, rules);
  assert.equal(resonance?.value, '44% falloff recovered');
  assert.equal(resonance?.ratio, 0.5);
  for (const change of [{ time: 1100 }, { resId: 4 }, { top: undefined }, { top: { ...target, death: 599 } }])
    assert.deepEqual(weaponEffects({ ...beam, ...change }, rules), []);
});

test('a second hit requires a live foe behind an eligible target, with the other perk gates independent', () => {
  const behind = { ...target, id: 8, distance: 13 };
  const gun = reading(['Desperation', 'Last Reserve', 'Entrenched', 'Executioner', 'Scavenger'], {
    f: 'Dorset',
    crimson: false,
    formation: 'Line',
    foes: [target, behind],
    crouch: true,
    ammo: 7,
    health: 40,
  });
  assert.deepEqual(
    weaponEffects(gun, rules).map((row) => [row.icon, row.value]),
    [
      ['pulse', 'Reload speed +21%'],
      ['reserve', 'Damage +6%'],
      ['guard', 'Recoil −27%'],
      ['skull', 'Damage +11%'],
      ['pierce', 'Second hit 35%'],
      ['supply', 'Container ammo +18%'],
    ],
  );
  for (const change of [
    { foes: [target] },
    { foes: [target, { ...behind, distance: 9 }] },
    { top: { ...target, kind: 'boss' } },
    { formation: 'Pack' },
  ])
    assert.ok(!weaponEffects({ ...gun, ...change }, rules).some((row) => row.icon === 'pierce'));
  const [passive] = weaponEffects(
    { ...gun, health: 41, ammo: 8, top: { ...target, hp: 25 }, crouch: false, formation: 'Pack' },
    rules,
  );
  assert.equal(passive?.tag, 'Passive');
});
