import { fieldSkins, movingSkins } from '../armory.ts';
import { isMelee, meleeOf, type MeleeId } from './melee.ts';
import { isProtection, protectionInfo, protectionName, type Protection } from './protection.ts';
import type { Roster } from './recruitRoster.ts';

export const parts = ['grip', 'laser', 'dot', 'optic', 'scope', 'extended', 'light'] as const;
export const skins = [...fieldSkins, ...movingSkins] as const;
export const materials = ['material', 'highGrade', 'anomalous'] as const;
export type Part = (typeof parts)[number];
export type Skin = (typeof skins)[number];
export type Material = (typeof materials)[number];
// Alloy deposits use these eight positions. Keep new trade goods and scrap separate.
export const salvage = ['wire', 'coil', 'lens', 'regulator', 'archive', 'prism', 'relic', 'core'] as const;
export const trinkets = [
  'rationTin',
  'enamelMug',
  'playingCards',
  'workLamp',
  'harmonica',
  'fieldCompass',
  'pocketRadio',
  'wristwatch',
  'surveyCamera',
  'brassTelescope',
] as const;
export const scrap = [
  'bentPlate',
  'cableBundle',
  'crackedVisor',
  'deadBattery',
  'burntBoard',
  'seizedMotor',
  'brokenPump',
] as const;
export type Scrap = (typeof scrap)[number];
export const isScrap = (key: unknown): key is Scrap => scrap.some((item) => item === key);
const trade = [...salvage, ...trinkets] as const;
export const rewards = ['badge', 'crateCrimson', 'crateJovian', 'crateSaturnian', 'crateDorset'] as const;
export type Reward = (typeof rewards)[number];
export const isReward = (item: unknown): item is Reward => rewards.some((one) => one === item);
export type ItemKey = MeleeId | Protection | Reward | Part | Skin | Material | (typeof trade)[number] | Scrap;
export type Slot = 'under' | 'sight' | 'mag';
export const slots: Record<Slot, string> = { under: 'Underbarrel', sight: 'Sight', mag: 'Magazine' };
export const hardware = {
  grip: ['Grip', 'under', 'recoil', 10, 5],
  laser: ['Laser Sight', 'under', 'spread', 9, 4],
  dot: ['Red Dot', 'sight', 'spread', 4, 2],
  optic: ['Optic', 'sight', 'range', 6, 3],
  scope: ['Long Range', 'sight', 'range', 14, 4],
  extended: ['Extended Mag', 'mag', 'mag', 20, 8],
  light: ['Light Mag', 'mag', 'reload', 10, 5],
} as const;
const goods = {
  badge: ['Badge of Honor', 'Award to an enlisted recruit for 5 service XP.'],
  crateCrimson: ['Crimson crate', 'Open for Crimson supplies.'],
  crateJovian: ['Jovian crate', 'Open for Jovian supplies.'],
  crateSaturnian: ['Saturnian crate', 'Open for Saturnian supplies.'],
  crateDorset: ['Dorset crate', 'Open for Dorset supplies.'],
  material: ['Materials', 'Standard upgrades through weapon level 10. Reinforce armor and headgear to +5.'],
  highGrade: ['High Grade Materials', 'Weapon levels 11 to 20. Reinforce armor and headgear from +6 to +9.'],
  anomalous: ['Anomalous Material', 'Push a level 20 weapon toward +10 or finish armor and headgear at +10.'],
  dusk: ['Dusk', 'Violet graphite'],
  glacier: ['Glacier', 'Ice blue'],
  solar: ['Solar', 'Burnished amber'],
  nebula: ['Nebula', 'Animated · Rose starlight in drifting indigo'],
  faultline: ['Faultline', 'Animated · Embers run through blackened steel'],
  undertow: ['Riptide', 'Animated · Turquoise currents over deep blue'],
  rationTin: ['Ration tin', 'The pull tab is still sealed.', 1],
  enamelMug: ['Enamel mug', 'A name is scratched into the base.', 1],
  playingCards: ['Playing cards', 'Someone drew a replacement ace.', 1],
  workLamp: ['Work lamp', 'Still works on low power.', 2],
  harmonica: ['Harmonica', 'Two reeds are missing.', 2],
  fieldCompass: ['Field compass', 'The needle still swings freely.', 2],
  pocketRadio: ['Pocket radio', 'It picks up a few local channels.', 3],
  wristwatch: ['Wristwatch', 'It still keeps time.', 3],
  surveyCamera: ['Survey camera', 'The glass is clear under the dust.', 12],
  brassTelescope: ['Brass telescope', 'The draw tubes slide smoothly.', 35],
  bentPlate: ['Bent plate', 'Cut out the straight section for parts.'],
  cableBundle: ['Cable bundle', 'Strip the casing to recover the wire.'],
  crackedVisor: ['Cracked visor', 'The mounting frame is intact.'],
  deadBattery: ['Dead battery', 'The cells are spent. Keep the contacts.'],
  burntBoard: ['Burnt circuit board', 'A few components survived the fire.'],
  seizedMotor: ['Seized motor', 'The rotor is stuck. Salvage the coils.'],
  brokenPump: ['Broken pump', 'The casing, shaft and valves can be reused.'],
  wire: ['Wiring spool', 'Insulated field wire.', 5],
  coil: ['Copper winding', 'Intact generator coil.', 10],
  lens: ['Optical glass', 'Salvaged survey lens.', 15],
  regulator: ['Pump regulator', 'Reclaimed coolant valve.', 20],
  archive: ['Survey archive', 'A lost expedition’s route.', 30],
  prism: ['Signal prism', 'Deep Reach relay glass.', 45],
  relic: ['Sealed reliquary', 'Unbroken vault seal.', 70],
  core: ['Resonant core', 'Still humming.', 100],
} as const;
export function isPart(key: unknown): key is Part {
  return parts.some((item) => item === key);
}
export function isSkin(key: unknown): key is Skin {
  return skins.some((item) => item === key);
}
/** Whether the workshop uses it or a shop buys it, as against what a soldier carries to use. */
export const isGoods = (key: unknown): key is ItemKey =>
  isPart(key) || isMelee(key) || isProtection(key) || (typeof key === 'string' && Object.hasOwn(goods, key));
export function validStack(key: unknown, tier: unknown, count: unknown): key is ItemKey {
  return (
    typeof count === 'number' &&
    Number.isSafeInteger(count) &&
    count > 0 &&
    isGoods(key) &&
    (!(isProtection(key) || isMelee(key)) || count === 1) &&
    (isPart(key) || isMelee(key) || isProtection(key)
      ? typeof tier === 'number' && Number.isInteger(tier) && tier >= 0 && tier < 5
      : tier === 0)
  );
}
export const itemName = (key: ItemKey): string =>
  isMelee(key)
    ? meleeOf(key).name
    : isProtection(key)
      ? protectionName(key)
      : isPart(key)
        ? hardware[key][0]
        : goods[key][0];
export function bonus(part: Part, tier: number) {
  const [, , , base, step] = hardware[part];
  return base + tier * step;
}
export function itemInfo(key: ItemKey, tier = 0, plus = 0): string {
  if (isMelee(key)) {
    const { quick, heavy } = meleeOf(key, tier);
    return (
      'Quick ' +
      quick.damage +
      ' · Heavy ' +
      heavy.damage +
      ' · ' +
      quick.reach +
      ' m · ' +
      quick.ms +
      ' ms · Fixed stats'
    );
  }
  if (isProtection(key)) return protectionInfo(key, tier, plus);
  if (!isPart(key)) return goods[key][1] + (isSkin(key) ? ' · One-use finish.' : '');
  const stat = hardware[key][2];
  const label = {
    recoil: '−% recoil',
    spread: '−% spread',
    range: '+% range',
    reload: '+% reload speed',
    mag: '+% magazine · +#% total ammo',
  }[stat];
  return (
    label.replace('%', bonus(key, tier) + '%').replace('#', String(10 + tier * 5)) +
    (key === 'scope' ? ' · Snipers only' : '')
  );
}
/** A place in the workshop's list of what a hold has. The grid itself is `storage.ts`'s. */
export interface Address {
  hold: string;
  cell: number;
}
export interface Stack extends Address {
  item: ItemKey;
  tier: number;
  count: number;
  /** Kept from every use of it. */
  locked?: boolean;
}
export type Cargo = Stack[];
export const vessel = 'vessel';
/** The cells the workshop shows of a hold: room for one of everything aboard, and for a Large pack. */
export const gridSize = (hold: string, occupied = 0) =>
  hold === vessel ? Math.max(64, Math.ceil(occupied / 8) * 8) : 42;
/** One display entry for each kind and grade, plus a separate one for locked goods. */
export const vesselEntries = 2 * (parts.length * 5 + skins.length + materials.length + trade.length + scrap.length);
/** The most of anything one place holds. */
export const STACK_MOST = 65535;

type Goods = Pick<Roster, 'goods'>;
const aboard = (crew: Goods, item: ItemKey, tier: number) =>
  (crew.goods ?? []).filter(
    (entry) => (entry.where ?? vessel) === vessel && entry.kind === item && entry.tier === tier,
  );
const loose = (crew: Goods, item: ItemKey, tier: number) => aboard(crew, item, tier).filter(({ locked }) => !locked);
const total = (stacks: readonly { count: number }[]) => stacks.reduce((sum, { count }) => sum + count, 0);
/** All there is of it aboard, locked or not, which is what storage has room for. */
export const countCargo = (crew: Goods, item: ItemKey, tier = 0) => total(aboard(crew, item, tier));
/** What of it can be spent, sold or traded: a lock keeps a stack from all three. */
export const spareCargo = (crew: Goods, item: ItemKey, tier = 0) => total(loose(crew, item, tier));
/** One without a place yet goes in the first space aboard (`storageOf`). It joins a stack as `locked` as it is. */
export function addCargo(crew: Roster, item: ItemKey, tier: number, count: number, locked = false) {
  if (!validStack(item, tier, count)) throw Error('Invalid cargo.');
  if (countCargo(crew, item, tier) + count > STACK_MOST) throw Error('Storage limit reached.');
  const stack =
    !isMelee(item) && !isProtection(item) && aboard(crew, item, tier).find((one) => !!one.locked === locked);
  if (stack) stack.count += count;
  else {
    crew.itemSerial = (crew.itemSerial ?? 0) + 1;
    const id = 'i' + crew.itemSerial.toString(36);
    (crew.goods ??= []).push({ id, kind: item, tier, count, ...(locked && { locked }) });
  }
}
export function takeCargo(crew: Roster, item: ItemKey, tier: number, count: number) {
  if (isMelee(item) || isProtection(item)) throw Error('Choose the individual piece by serial.');
  if (!validStack(item, tier, count) || countCargo(crew, item, tier) < count)
    throw Error('Not enough in vessel storage.');
  if (spareCargo(crew, item, tier) < count) throw Error(`Unlock your ${itemName(item)} in storage first.`);
  let left = count;
  for (const stack of loose(crew, item, tier)) {
    const taken = Math.min(left, stack.count);
    [stack.count, left] = [stack.count - taken, left - taken];
  }
  crew.goods = crew.goods!.filter((entry) => entry.count);
}
/** The Credits a faction vendor pays for one trade good. */
export function resale(key: ItemKey) {
  const item = trade.find((entry) => entry === key);
  return item && goods[item][2];
}

/** What a weapon breaks down to. */
export function yieldFor(tier: number): [Material, number][] {
  const returns: [Material, number][] = [['material', 1 + tier]];
  if (tier >= 2) returns.push(['highGrade', tier === 4 ? 2 : 1]);
  if (tier === 4) returns.push(['anomalous', 1]);
  return returns;
}
