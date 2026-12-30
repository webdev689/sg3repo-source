import { archetypesFor, type Archetype, type WeaponTuning, type ArmoryChoice } from '../armory.ts';
import { bonus, hardware, isPart, isSkin, parts, slots, validStack, type Slot, type Part, type Skin } from './cargo.ts';
import { perkPool, type MarketWeapon } from './marketWeapon.ts';
import { roll } from './recruitIdentity.ts';

export type Fittings = Partial<Record<Slot, { item: Part; tier: number }>>;
export interface Modifications {
  archetype?: Archetype;
  attachments?: Fittings;
  skin?: Skin;
  plus?: number;
  failures?: number;
}
export function compatible(variant: number, item: Part) {
  return item !== 'scope' || variant === 4 || variant === 5;
}

export function readMods(gun: Record<string, unknown>): Modifications | undefined {
  const { archetype, attachments, skin, plus, failures, type, level } = gun;
  const mods: Modifications = {};
  if (archetype !== undefined) {
    if (typeof type !== 'number' || !Number.isInteger(type) || type < 0 || type > 9) return;
    const chosen = archetypesFor(type).find((id) => id === archetype);
    if (!chosen) return;
    mods.archetype = chosen;
  }
  if (attachments !== undefined) {
    if (!attachments || typeof attachments !== 'object' || Array.isArray(attachments) || typeof type !== 'number')
      return;
    mods.attachments = {};
    for (const [key, value] of Object.entries(attachments as Record<string, unknown>)) {
      if (
        !Object.hasOwn(slots, key) ||
        !value ||
        typeof value !== 'object' ||
        !('item' in value) ||
        !('tier' in value) ||
        typeof value.tier !== 'number' ||
        !isPart(value.item) ||
        hardware[value.item][1] !== key ||
        !validStack(value.item, value.tier, 1) ||
        !compatible(type, value.item)
      )
        return;
      mods.attachments[key] = { item: value.item, tier: value.tier };
    }
  }
  if (skin !== undefined) {
    if (!isSkin(skin)) return;
    mods.skin = skin;
  }
  if (plus !== undefined) {
    if (level !== 20 || typeof plus !== 'number' || !Number.isInteger(plus) || plus < 0 || plus > 10) return;
    mods.plus = plus;
  }
  if (failures !== undefined) {
    if (
      level !== 20 ||
      (plus === 10 && failures !== 0) ||
      typeof failures !== 'number' ||
      !Number.isInteger(failures) ||
      failures < 0 ||
      failures > 4
    )
      return;
    mods.failures = failures;
  }
  return mods;
}
export function rollTraits(seed: string, faction: string, rarity: number) {
  if (!Number.isInteger(rarity) || rarity < 0 || rarity > 4) throw Error('Invalid weapon grade.');
  const pool = perkPool(faction, rarity),
    perks: string[] = [];
  while (perks.length < rarity) {
    const open = pool.perks.filter((one) => !perks.includes(one) && !(pool.single(one) && perks.some(pool.single)));
    perks.push(open[Math.floor(roll(seed, 'trait', perks.length) * open.length)]!);
  }
  return perks;
}

export function equipmentGrade(seed: number, tag: string) {
  const value = roll(seed, 'equipment', tag);
  return [0.55, 0.83, 0.96, 0.995, 1].findIndex((cap) => value < cap);
}

export function recruitKit(seed: number, variant: number, faction: string) {
  const pick = (tag: string) => roll(seed, 'equipment', tag);
  const grade = (tag: string) => equipmentGrade(seed, tag);
  const rarity = grade('frame');
  const attachments: Fittings = {};
  const count = [0.35, 0.65, 0.9, 1].findIndex((cap) => pick('load') < cap);
  const options = parts.filter((item) => compatible(variant, item)).sort((a, b) => pick(a) - pick(b));
  for (const item of options) {
    if (Object.keys(attachments).length >= count) break;
    const slot = hardware[item][1];
    attachments[slot] ??= { item, tier: grade('grade' + item) };
  }
  const archetype = archetypesFor(variant)[Math.floor(pick('rate') * 3)]!;
  return { rarity, perks: rollTraits('recruit' + seed, faction, rarity), archetype, attachments };
}

export function tuningOf(weapon: MarketWeapon): WeaponTuning {
  const tuning: WeaponTuning = {};
  for (const [key, value] of Object.entries(weapon.upgrades)) {
    tuning[key as keyof WeaponTuning] = value * (key === 'mag' || key === 'capacity' ? 5 : 4);
  }
  const damage = weapon.level - 1 + 3 * (weapon.plus ?? 0);
  if (damage) tuning.damage = (tuning.damage ?? 0) + damage;
  for (const { item, tier } of Object.values(weapon.attachments ?? {})) {
    const stat = hardware[item][2];
    tuning[stat] = (tuning[stat] ?? 0) + bonus(item, tier);
    if (item === 'extended') tuning.capacity = (tuning.capacity ?? 0) + 10 + 5 * tier;
  }
  return tuning;
}
export function mountsOf(parts?: Fittings): Pick<ArmoryChoice, 'sight' | 'under' | 'feed'> {
  const item = parts?.sight?.item;
  const sight = item === 'dot' ? 1 : item === 'optic' ? 2 : item === 'scope' ? 3 : 0;
  const under = parts?.under?.item,
    feed = parts?.mag?.item;
  return {
    sight,
    ...((under === 'grip' || under === 'laser') && { under }),
    ...((feed === 'extended' || feed === 'light') && { feed }),
  };
}
export function fittedGun(weapon: MarketWeapon): Omit<ArmoryChoice, 'foundry' | 'variant'> {
  const { archetype, skin } = weapon;
  return {
    ...mountsOf(weapon.attachments),
    ...(archetype && { archetype }),
    ...(skin && { skin }),
    // An empty tuning record still identifies an issued serial. Pre-workshop
    // saves have no attachments field and must not inherit a practice sight.
    tuning: tuningOf(weapon),
  };
}
