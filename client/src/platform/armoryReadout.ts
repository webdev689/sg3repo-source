// UI 09 reads the equipped Armory range at a single simulation tick. It never starts a
// timer, advances the range or awards a perk. Only the resulting rows cross threads.
import type { WeaponEffect } from './weaponEffects.ts';

/** The part of the loaded Armory's effects table needed to describe active modifiers.
 * Durations are in simulation milliseconds, and percentage modifiers are fractions. */
export interface EffectRules {
  readonly wellMs: number;
  readonly wellDamage: number;
  readonly wellTickMs: number;
  readonly cooldownMs: number;
  readonly chainMs: number;
  readonly chainKills: number;
  readonly coldMs: number;
  readonly coldDamage: number;
  readonly momentumMs: number;
  readonly momentumSpread: number;
  readonly momentumRecoil: number;
  readonly medicSpeed: number;
  readonly medicMs: number;
  readonly resonanceRecovery: number;
  readonly resonanceDuration: (rpm: number) => number;
  readonly pressureSpread: number;
  readonly pressureRecoil: number;
  readonly pressureDuration: (rpm: number) => number;
  readonly deadeyeSpread: number;
  readonly deadeyeMax: number;
  readonly withdrawalHeat: number;
  readonly withdrawalDamage: number;
  readonly desperationHp: number;
  readonly desperationSpeed: number;
  readonly reserveAmmo: number;
  readonly reserveDamage: number;
  readonly entrenchedRecoil: number;
  readonly executionerHp: number;
  readonly executionerDamage: number;
  readonly pierceDamage: number;
  readonly scavengerAmmo: number;
}

type Target = Readonly<{ hp: number; max: number; id: number; kind: string; distance: number; death: number | null }>;

/** The range owns the level gate in has() and the current target in top. */
export type Reading = Readonly<{
  f: string;
  blade: boolean;
  end: string;
  health: number;
  time: number;
  killed: number;
  has: (name: string) => boolean;
  hole: { readonly start: number } | null;
  readyHole: number;
  chain: readonly number[];
  stacks: number;
  medUntil: number;
  top: Target | undefined;
  res: number;
  resUntil: number;
  resId: number | null;
  precise: number;
  v: { readonly rpm: number; readonly capacity: number };
  pressure: number;
  frac: number;
  rate: number;
  ammo: number;
  crouch: boolean;
  formation: string;
  foes: readonly Target[];
  crimson: boolean;
}>;

const pct = (value: number) => (value > 0 && value < 0.005 ? '<1%' : Math.round(value * 100) + '%');
const speed = (value: number, gun: Reading) => (gun.crimson ? 'Vent' : 'Reload') + ' speed +' + pct(value);
export function weaponEffects(gun: Reading, rules: EffectRules): WeaponEffect[] {
  const rows: WeaponEffect[] = [];
  if (!gun || gun.blade || gun.end || gun.health <= 0) return rows;
  const now = gun.time;
  const add = (name: string, icon: WeaponEffect['icon'], value: string, tag = 'Active') => {
    const row: WeaponEffect = { name, icon, value, tag };
    rows.push(row);
    return row;
  };
  const timed = (row: WeaponEffect, end: number, duration: number) => {
    row.ms = Math.max(0, end - now);
    row.ratio = Math.max(0, Math.min(1, row.ms / duration));
  };
  // The well can still be dealing damage while its separate cooldown runs.
  if (gun.has('Red Planet')) {
    const firstKill = gun.chain[0];
    if (gun.hole && now < gun.hole.start + rules.wellMs)
      timed(
        add('Gravity well', 'well', rules.wellDamage + ' damage / ' + rules.wellTickMs + ' ms'),
        gun.hole.start + rules.wellMs,
        rules.wellMs,
      );
    if (gun.readyHole > now) {
      const row = add('Red Planet', 'cycle', 'Cooldown', 'Cooldown');
      timed(row, gun.readyHole, rules.cooldownMs);
      row.cooldown = true;
    } else if (firstKill !== undefined && firstKill + rules.chainMs >= now) {
      const row = add('Red Planet', 'planet', 'Direct kills ' + gun.chain.length + ' / ' + rules.chainKills, 'Chain');
      row.count = gun.chain.length;
      timed(row, firstKill + rules.chainMs, rules.chainMs);
    } else add('Red Planet', 'planet', rules.chainKills + ' kills in ' + rules.chainMs / 1000 + 's', 'Ready');
  }
  if (gun.has('Cold Blooded') && gun.stacks && now < gun.killed + rules.coldMs) {
    const row = add('Cold Blooded', 'frost', 'Damage +' + pct(gun.stacks * rules.coldDamage), '×' + gun.stacks);
    timed(row, gun.killed + rules.coldMs, rules.coldMs);
  }
  if (gun.has('Momentum') && now < gun.killed + rules.momentumMs)
    timed(
      add('Momentum', 'fast', 'Spread −' + pct(rules.momentumSpread) + ' · Recoil −' + pct(rules.momentumRecoil)),
      gun.killed + rules.momentumMs,
      rules.momentumMs,
    );
  if (gun.has('Field Medic') && gun.medUntil > now)
    timed(add('Field Medic', 'medic', speed(rules.medicSpeed, gun)), gun.medUntil, rules.medicMs);
  const target = gun.top;
  const alive = target?.death === null && target.hp > 0;
  if (gun.f === 'Saturnian' && gun.res > 0 && gun.resUntil > now && alive && gun.resId === target.id) {
    timed(
      add('Resonance', 'wave', pct(rules.resonanceRecovery * gun.res) + ' falloff recovered', '×' + gun.res),
      gun.resUntil,
      rules.resonanceDuration(gun.v.rpm),
    );
  }
  if (gun.f === 'Jovian') {
    const pressure = gun.pressure;
    const row = add(
      'Hydraulic pressure',
      'pressure',
      !pressure
        ? 'Rebuilding pressure'
        : 'Spread −' + pct(pressure * rules.pressureSpread) + ' · Recoil −' + pct(pressure * rules.pressureRecoil),
      pressure < 1 ? 'Charging' : 'Full',
    );
    if (pressure < 1) row.ms = (1 - pressure) * rules.pressureDuration(gun.v.rpm);
    row.ratio = pressure;
  }
  if (gun.has('Deadeye') && gun.precise) {
    add('Deadeye', 'focus', 'Spread −' + pct(gun.precise * rules.deadeyeSpread), '×' + gun.precise).ratio =
      gun.precise / rules.deadeyeMax;
  }
  if (gun.has('Withdrawal')) {
    if (gun.frac >= rules.withdrawalHeat) add('Withdrawal', 'heat', 'Damage +' + pct(rules.withdrawalDamage), 'Hot');
    else
      add('Withdrawal', 'heat', 'Fire rate −' + pct(1 - gun.rate / gun.v.rpm), 'Cold').ratio =
        gun.frac / rules.withdrawalHeat;
  }
  if (gun.has('Desperation') && gun.health < rules.desperationHp)
    add('Desperation', 'pulse', speed(rules.desperationSpeed, gun));
  if (gun.has('Last Reserve') && gun.ammo > 0 && gun.ammo < gun.v.capacity * rules.reserveAmmo)
    add('Last Reserve', 'reserve', 'Damage +' + pct(rules.reserveDamage));
  if (gun.has('Entrenched') && gun.crouch)
    add('Entrenched', 'guard', 'Recoil −' + pct(rules.entrenchedRecoil), 'Crouched');
  if (gun.has('Executioner') && alive && target.hp < target.max * rules.executionerHp)
    add('Executioner', 'skull', 'Damage +' + pct(rules.executionerDamage), 'Target');
  if (
    gun.f === 'Dorset' &&
    alive &&
    !['boss', 'elite'].includes(target.kind) &&
    (gun.formation === 'Line' || gun.hole) &&
    gun.foes.some((other) => other !== target && other.death === null && other.distance >= target.distance)
  )
    add('Penetration', 'pierce', 'Second hit ' + pct(rules.pierceDamage), 'Lined up');
  if (gun.has('Scavenger')) add('Scavenger', 'supply', 'Container ammo +' + pct(rules.scavengerAmmo), 'Passive');
  return rows;
}
