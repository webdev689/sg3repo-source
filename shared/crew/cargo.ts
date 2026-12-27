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
export function validStack(key: unknown, tier: unknown, count: unknown): key is ItemKey {
  return (
    typeof count === 'number' &&
    Number.isSafeInteger(count) &&
    count > 0 &&
    typeof key === 'string' &&
    (isPart(key)
      ? typeof tier === 'number' && Number.isInteger(tier) && tier >= 0 && tier < 5
      : Object.hasOwn(goods, key) && tier === 0)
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
/** A berth is a grid of stacks. One space per grade keeps every vessel reward deliverable. */
export const vessel = 'vessel';
export const gridSize = (hold: string) => (hold === vessel ? 64 : 12);
function validCell(crew: Roster, { hold, cell }: Address) {
  return (
    (hold === vessel ||
      crew.soldiers.some((person) => person.id === hold && person.status === 'active' && !person.loan)) &&
    Number.isInteger(cell) &&
    cell >= 0 &&
    cell < gridSize(hold)
  );
}
export function validateCargo(crew: Roster) {
  if (crew.cargo === undefined) return true;
  if (!Array.isArray(crew.cargo) || crew.cargo.length > 64 + 12 * crew.soldiers.length) return false;
  const cells = new Set<string>(),
    stacks = new Set<string>();
  for (const stack of crew.cargo) {
    if (!stack || !validCell(crew, stack) || !validStack(stack.item, stack.tier, stack.count)) return false;
    const key = stack.hold + '/' + stack.item + '/' + stack.tier,
      cell = stack.hold + '/' + stack.cell;
    if (cells.has(cell) || stacks.has(key)) return false;
    cells.add(cell);
    stacks.add(key);
  }
  return true;
}
const matching = (crew: Roster, item: ItemKey, tier: number, hold = vessel) =>
  crew.cargo?.find((entry) => entry.item === item && entry.tier === tier && entry.hold === hold);
export const countCargo = (crew: Roster, item: ItemKey, tier = 0) => matching(crew, item, tier)?.count ?? 0;
export function addCargo(crew: Roster, item: ItemKey, tier: number, count: number) {
  if (!validStack(item, tier, count)) throw Error('Invalid cargo.');
  const cargo = (crew.cargo ??= []),
    stack = matching(crew, item, tier);
  if (stack) {
    if (!Number.isSafeInteger(stack.count + count)) throw Error('Storage limit reached.');
    stack.count += count;
  } else {
    let cell = 0;
    while (cargo.some((entry) => entry.hold === vessel && entry.cell === cell)) cell++;
    if (cell >= gridSize(vessel)) throw Error('No free vessel space.');
    cargo.push({ item, tier, count, hold: vessel, cell });
  }
}
export function takeCargo(crew: Roster, item: ItemKey, tier: number, count: number) {
  const stack = matching(crew, item, tier);
  if (!stack || !validStack(item, tier, count) || stack.count < count)
    throw Error('Insufficient stock in vessel storage.');
  stack.count -= count;
  if (!stack.count) crew.cargo!.splice(crew.cargo!.indexOf(stack), 1);
}
export function moveCargo(crew: Roster, from: Address, to: Address, units?: number) {
  if (!validCell(crew, from) || !validCell(crew, to)) throw Error('Unavailable storage space.');
  const locate = ({ hold, cell }: Address) => crew.cargo?.find((entry) => entry.hold === hold && entry.cell === cell);
  const source = locate(from),
    target = locate(to);
  if (!source || source === target) throw Error('Select another space.');
  const moving = units ?? source.count;
  if (!Number.isSafeInteger(moving) || moving < 1 || moving > source.count)
    throw Error('Choose an available quantity.');
  if (moving < source.count) {
    if (from.hold === to.hold) throw Error('Move a partial stack to another pack or vessel storage.');
    const same = matching(crew, source.item, source.tier, to.hold);
    if (target && target !== same) throw Error('Choose a free space or a matching stack.');
    if (same) {
      if (!Number.isSafeInteger(same.count + moving)) throw Error('Storage limit reached.');
      same.count += moving;
    } else crew.cargo!.push({ ...to, item: source.item, tier: source.tier, count: moving });
    source.count -= moving;
    return;
  }
  if (from.hold !== to.hold) {
    const same = matching(crew, source.item, source.tier, to.hold);
    if (same) {
      if (target && target !== same) throw Error('Choose a free space or a matching stack.');
      if (!Number.isSafeInteger(same.count + source.count)) throw Error('Storage limit reached.');
      same.count += source.count;
      crew.cargo!.splice(crew.cargo!.indexOf(source), 1);
      return;
    }
    if (target && matching(crew, target.item, target.tier, from.hold))
      throw Error('Move to an empty space or the matching stack.');
  }
  if (target) Object.assign(target, from);
  Object.assign(source, to);
}
export function returnPacks(crew: Roster) {
  for (const stack of [...(crew.cargo ?? [])]) {
    if (validCell(crew, stack)) continue;
    crew.cargo!.splice(crew.cargo!.indexOf(stack), 1);
    addCargo(crew, stack.item, stack.tier, stack.count);
  }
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

export function yieldFor(tier: number): [Material, number][] {
  const returns: [Material, number][] = [['material', 2 + tier * 2]];
  if (tier >= 2) returns.push(['highGrade', tier - 1]);
  if (tier === 4) returns.push(['anomalous', 1]);
  return returns;
}
