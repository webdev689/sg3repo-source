// Portable Studio uses one permanent roll per serial. The market projects that
// same copy without issuing gear, scoring a mission or touching the save.
import { lootTier } from '../loot.ts';
import type { MarketItem } from './market.ts';
import { portableFrame, standardRoll, type Roster } from './recruitRoster.ts';

/** The last level of a gun, and the experience each level asks. */
export const gunLevels = 20;
export const gunXp = 1000;
const stats = ['damage', 'rpm', 'range', 'reload', 'mag', 'capacity'] as const;
type Stat = (typeof stats)[number];
type Points = Partial<Record<Stat, number>>;

export interface MarketWeapon {
  source: 'issue' | 'owned';
  id: string;
  tier: number;
  rarity: string;
  level: number;
  cap: number;
  xp: number;
  /** Experience already earned beyond the currently available level. */
  banked?: number;
  perLevel: number;
  perks: readonly { name: string; text: string; level: number; active: boolean; remaining: number }[];
  upgrades: Points;
}

// Armory v13 R5 and Studio weapon-engine.ts share this exact pool. Saved rolls
// contain names only. Never let arbitrary save text stand in for a perk effect.
const universal = {
  Deadeye: 'Each consecutive weak-point hit tightens spread by 8%. Up to four stacks.',
  Desperation: 'Reload or vent 25% faster when below 35 health.',
  Scavenger: 'Recover 25% more ammunition from what enemies drop.',
  Entrenched: 'Crouch to reduce recoil buildup by 35%.',
  Executioner: 'Deal 15% more damage to enemies below 30% health.',
  Momentum: 'A direct kill tightens spread by 20% and reduces recoil buildup by 25% for 3 seconds.',
  'Last Reserve': 'Deal 10% more damage when below 20% of total capacity.',
  'Field Medic': 'Reviving a squadmate increases reload and vent speed by 25% for 6 seconds.',
};
const special = {
  Withdrawal: 'Gain 15% damage at 75% heat. The cold fire-rate penalty of 10% fades as heat rises to 75%.',
  'Cold Blooded': 'Gain 4% damage per direct kill, up to five stacks. Four seconds without a kill clears them.',
  'Red Planet':
    'Three direct kills in 4 seconds create a damaging gravity well. Bosses resist the pull. Cooldown of 15 seconds.',
};

/** The perks a gun of `foundry` and rarity `tier` may roll, and those of them it may have only one of. */
export const perkPool = (foundry: string, tier: number) => ({
  perks: [...Object.keys(universal), ...(foundry === 'Crimson' && tier >= 2 ? Object.keys(special) : [])],
  single: (perk: string) => Object.hasOwn(special, perk),
});

function integer(value: unknown, max: number): value is number {
  return typeof value === 'number' && Number.isInteger(value) && value >= 0 && value <= max;
}

function points(input: unknown) {
  if (!input || typeof input !== 'object' || Array.isArray(input)) return;
  let total = 0;
  const upgrades: Points = {};
  for (const [key, count] of Object.entries(input)) {
    const stat = stats.find((name) => name === key);
    if (!stat || !integer(count, 5)) return;
    total += count;
    if (total > 10) return;
    upgrades[stat] = count;
  }
  return upgrades;
}

/** A gun's own record, or none for one whose saved roll is not a real one. */
export function gunRecord(
  gun: Roster['guns'][number] | (ReturnType<typeof standardRoll> & { id: string; f: string }),
): MarketWeapon | undefined {
  const { id, level, xp, rarity: tier, perks: roll } = gun;
  const upgrades = points(gun.upgrades);
  if (
    !upgrades ||
    !integer(level, gunLevels) ||
    !level ||
    !integer(xp, Math.max(gunXp - 1, (gunLevels - level) * gunXp)) ||
    !integer(tier, 4)
  )
    return;
  if (!Array.isArray(roll) || roll.length !== tier || new Set(roll).size !== tier) return;
  const perks: MarketWeapon['perks'][number][] = [];
  let allowSpecial = gun.f === 'Crimson' && tier >= 2;
  for (const name of roll) {
    if (typeof name !== 'string') return;
    let text: string;
    if (Object.hasOwn(universal, name)) text = universal[name as keyof typeof universal];
    else if (allowSpecial && Object.hasOwn(special, name)) {
      text = special[name as keyof typeof special];
      allowSpecial = false;
    } else return;
    const unlock = (perks.length + 1) * 5;
    perks.push({
      name,
      text,
      level: unlock,
      active: level >= unlock,
      remaining: Math.max(0, (unlock - level) * gunXp - xp),
    });
  }
  return {
    source: id ? 'owned' : 'issue',
    id,
    level,
    cap: gunLevels,
    xp: Math.min(xp, gunXp),
    ...(xp > gunXp && { banked: xp - gunXp }),
    perLevel: gunXp,
    tier,
    rarity: lootTier(tier),
    perks,
    upgrades,
  };
}

export function weaponHolding(crew: Roster, item: Extract<MarketItem, { kind: 'weapon' }>) {
  const receipt = crew.market?.weapons.find((entry) => entry.foundry === item.id && entry.variant === item.variant);
  const copies = crew.guns.filter(
    (gun) =>
      !gun.lost &&
      !gun.loan &&
      !gun.loanTo &&
      gun.f === item.id &&
      gun.type === item.variant &&
      gun.owner === crew.commander,
  );
  const owned = Math.max(copies.length, Number(!!receipt));
  // A receipt pins the exact purchased copy. A missing or lost serial cannot
  // fall through to another gun. Without a receipt only a unique copy qualifies.
  const gun = receipt ? copies.find((copy) => copy.id === receipt.gun) : copies.length === 1 ? copies[0] : undefined;
  if (!portableFrame(crew, item.id, item.variant)) return { owned };
  const weapon = gun ? gunRecord(gun) : owned ? undefined : gunRecord({ id: '', f: item.id, ...standardRoll() });
  return { owned, ...(weapon && { weapon }) };
}

// Match studio/crew/weapons.ts statsFor. These are permanent upgrades only.
// Temporary field effects and the current carrier's handling do not apply here.
export function marketStats<T extends Record<Stat, number>>(base: T, weapon?: MarketWeapon): T {
  if (!weapon) return base;
  const result = { ...base };
  for (const stat of stats) {
    const count = weapon.upgrades[stat];
    if (!count) continue;
    if (stat === 'mag' || stat === 'capacity') result[stat] += Math.max(1, Math.round(base[stat] * 0.05)) * count;
    else if (stat === 'reload') result[stat] = base[stat] / (1 + 0.04 * count);
    else result[stat] = +(base[stat] * (1 + 0.04 * count)).toFixed(4);
  }
  return result;
}
