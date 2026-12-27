import type { Roster } from './recruitRoster.ts';

export const parts = ['grip', 'laser', 'dot', 'optic', 'scope', 'extended', 'light'] as const;
export const skins = ['dusk', 'glacier', 'solar'] as const;
export const materials = ['material', 'highGrade', 'anomalous'] as const;
export type Part = (typeof parts)[number];
export type Skin = (typeof skins)[number];
export type Material = (typeof materials)[number];
export const salvage = ['wire', 'coil', 'lens', 'regulator', 'archive', 'prism', 'relic', 'core'] as const;
export type ItemKey = Part | Skin | Material | (typeof salvage)[number];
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
  material: ['Materials', 'Standard upgrades through level 10.'],
  highGrade: ['High Grade Materials', 'Advanced upgrades from level 11 through 20.'],
  anomalous: ['Anomalous Material', 'Push a level 20 weapon toward +10.'],
  dusk: ['Dusk', 'Violet graphite'],
  glacier: ['Glacier', 'Ice blue'],
  solar: ['Solar', 'Burnished amber'],
  wire: ['Wiring spool', 'Insulated field wire.', 24, 0],
  coil: ['Copper winding', 'Intact generator coil.', 45, 0],
  lens: ['Optical glass', 'Salvaged survey lens.', 65, 0],
  regulator: ['Pump regulator', 'Reclaimed coolant valve.', 105, 0],
  archive: ['Survey archive', 'A lost expedition’s route.', 140, 1],
  prism: ['Signal prism', 'Deep Reach relay glass.', 220, 2],
  relic: ['Sealed reliquary', 'Unbroken vault seal.', 320, 3],
  core: ['Resonant core', 'Still humming.', 500, 5],
} as const;
export function isPart(key: unknown): key is Part {
  return parts.some((item) => item === key);
}
export function isSkin(key: unknown): key is Skin {
  return skins.some((item) => item === key);
}
/** Whether the workshop uses it or a shop buys it, as against what a soldier carries to use. */
export const isGoods = (key: unknown): key is ItemKey =>
  isPart(key) || (typeof key === 'string' && Object.hasOwn(goods, key));
export function validStack(key: unknown, tier: unknown, count: unknown): key is ItemKey {
  return (
    typeof count === 'number' &&
    Number.isSafeInteger(count) &&
    count > 0 &&
    isGoods(key) &&
    (isPart(key) ? typeof tier === 'number' && Number.isInteger(tier) && tier >= 0 && tier < 5 : tier === 0)
  );
}
export const itemName = (key: ItemKey): string => (isPart(key) ? hardware[key][0] : goods[key][0]);
export function bonus(part: Part, tier: number) {
  const [, , , base, step] = hardware[part];
  return base + tier * step;
}
export function itemInfo(key: ItemKey, tier = 0): string {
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
}
export type Cargo = Stack[];
export const vessel = 'vessel';
/** The cells the workshop shows of a hold: room for one of everything aboard, and for a Large pack. */
export const gridSize = (hold: string) => (hold === vessel ? 64 : 42);
/** The most of anything one place holds. */
export const STACK_MOST = 65535;

const aboard = (crew: Pick<Roster, 'goods'>, item: ItemKey, tier: number) =>
  (crew.goods ?? []).filter(
    (entry) => (entry.where ?? vessel) === vessel && entry.kind === item && entry.tier === tier,
  );
export const countCargo = (crew: Pick<Roster, 'goods'>, item: ItemKey, tier = 0) =>
  aboard(crew, item, tier).reduce((sum, { count }) => sum + count, 0);
/** One without a place yet goes in the first space aboard (`storageOf`). */
export function addCargo(crew: Roster, item: ItemKey, tier: number, count: number) {
  if (!validStack(item, tier, count)) throw Error('Invalid cargo.');
  const [stack] = aboard(crew, item, tier);
  if ((stack?.count ?? 0) + count > STACK_MOST) throw Error('Storage limit reached.');
  if (stack) stack.count += count;
  else {
    crew.itemSerial = (crew.itemSerial ?? 0) + 1;
    (crew.goods ??= []).push({ id: 'i' + crew.itemSerial.toString(36), kind: item, tier, count });
  }
}
export function takeCargo(crew: Roster, item: ItemKey, tier: number, count: number) {
  if (!validStack(item, tier, count) || countCargo(crew, item, tier) < count)
    throw Error('Insufficient stock in vessel storage.');
  let left = count;
  for (const stack of aboard(crew, item, tier)) {
    const taken = Math.min(left, stack.count);
    [stack.count, left] = [stack.count - taken, left - taken];
  }
  crew.goods = crew.goods!.filter((entry) => entry.count);
}
export function resale(key: ItemKey) {
  const item = salvage.find((entry) => entry === key);
  if (!item) return;
  const [, , credits, shards] = goods[item];
  return { credits, shards };
}
export function sellable(crew: Roster) {
  return salvage.flatMap((item) => {
    const count = countCargo(crew, item),
      { credits, shards } = resale(item)!;
    return count ? [{ item, tier: 0, count, credits, shards }] : [];
  });
}

/** What a weapon breaks down to. */
export function yieldFor(tier: number): [Material, number][] {
  const returns: [Material, number][] = [['material', 2 + tier * 2]];
  if (tier >= 2) returns.push(['highGrade', tier - 1]);
  if (tier === 4) returns.push(['anomalous', 1]);
  return returns;
}
