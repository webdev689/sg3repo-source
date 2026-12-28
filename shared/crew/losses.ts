// What a mission cost the vessel. The desks aboard stay open while a pack is down, so a gun in it can be stripped or
// broken down there, and a stack moved or added to, before the mission is settled. What was left behind is lost all the
// same, and what was added since is not.
import { type CargoItem, salvage } from '../cargo.ts';
import { hardware, isPart, itemName, materials, validStack, vessel } from './cargo.ts';
import { type Parcel, stacked } from './fieldCargo.ts';
import { armory, type Roster } from './recruitRoster.ts';
import type { ReturnedPack } from './recovery.ts';
import { saveGrids, storageOf, stowStock, type Supply } from './storage.ts';
import { type Fittings, readMods } from './weaponKit.ts';

type Fitting = NonNullable<Fittings[keyof Fittings]>;
/** One thing as it went down: what its serial stood for then, whatever it is aboard by now. */
export interface Down extends Pick<CargoItem, 'id' | 'kind' | 'tier' | 'count'> {
  /** The fittings of a gun. */
  readonly parts?: readonly Fitting[];
}
/** What was lost of it, `of` as many as went down. */
export interface Lost extends Down {
  readonly of: number;
}
/** What became of it there: how many came back under its serial, and as how many of each material where it was broken
 *  down. */
export interface Fate extends Down {
  readonly back: number;
  readonly scraps: readonly number[];
}

export const partsOn = (item?: Pick<CargoItem, 'weapon'>): Fitting[] => Object.values(item?.weapon?.attachments ?? {});
export const hasPart = (parts: readonly Fitting[], { item, tier }: Fitting) =>
  parts.some((one) => one.item === item && one.tier === tier);
export const onePart = ({ item, tier }: Fitting): Parcel => ({ item, tier, count: 1 });

export const downOf = (items: readonly CargoItem[]): Down[] =>
  items.map((item) => {
    const { id, kind, tier, count } = item;
    const parts = partsOn(item);
    return { id, kind, tier, count, ...(parts.length && { parts }) };
  });

/** By serial, the fate of all that `packs` say went down. A soldier who was `left` there has the gun in hand there
 *  too. */
export function fatesOf(packs: readonly ReturnedPack[], left: ReadonlySet<string>) {
  const home = new Map(
    packs.flatMap(({ items }) => items.map(({ id, count, found = 0 }) => [id, count - found] as const)),
  );
  const fates = new Map<string, Fate>();
  for (const { id: who, equipped, down = [] } of packs)
    for (const one of down) {
      const back = one.id === equipped ? Number(!left.has(who)) : Math.min(one.count, home.get(one.id) ?? 0);
      const scraps = materials.map((_none, n) => home.get(`field-scrap${n}-${one.id}`) ?? 0);
      fates.set(one.id, { ...one, back, scraps });
    }
  return fates;
}

/** Puts something aboard, onto the stacks there and what they cannot hold into new ones. */
export function stow(crew: Roster, parcel: Parcel, locked = false) {
  const grids = storageOf(crew);
  const serial = stowStock(grids, vessel, parcel, locked, crew.itemSerial ?? 0);
  if (serial !== (crew.itemSerial ?? 0)) crew.itemSerial = serial;
  saveGrids(crew, grids);
}

/** Takes what is `owed` from what the vessel has of it, as far as it is there: loose in the hold first, then in the
 *  packs, then fitted to another gun, and last what is locked. What came back stays as it came. */
function collect(crew: Roster, owed: readonly Parcel[], fates: ReadonlyMap<string, Fate>) {
  const packed = ({ where = vessel }: Supply) => Number(where !== vessel);
  for (const { item, tier, count } of stacked(owed)) {
    let left = count;
    const stacks = (crew.goods ?? []).filter((stack) => stack.kind === item && stack.tier === tier);
    const take = (shut: boolean) => {
      for (const stack of stacks.sort((one, other) => packed(one) - packed(other))) {
        if (!!stack.locked !== shut) continue;
        const taken = Math.min(left, Math.max(0, stack.count - (fates.get(stack.id)?.back ?? 0)));
        [stack.count, left] = [stack.count - taken, left - taken];
      }
    };
    take(false);
    if (isPart(item)) {
      const slot = hardware[item][1];
      for (const gun of armory(crew)) {
        const parts = readMods(gun)?.attachments ?? {},
          part = parts[slot],
          fate = fates.get(gun.id);
        if (!left || !part || !hasPart([{ item, tier }], part)) continue;
        // One lost with its gun is gone already.
        if (fate && (!fate.back || hasPart(fate.parts ?? [], part))) continue;
        delete parts[slot];
        gun['attachments'] = parts;
        gun.history.unshift('Removed ' + itemName(item) + '.');
        left--;
      }
    }
    take(true);
  }
  crew.goods = (crew.goods ?? []).filter(({ count }) => count);
}

/** Takes from the vessel what did not come back of all in `fates`: what it lost. Those in the packs are out of them by
 *  now, and `was` has everything as it was aboard before. As much of it as other missions flown at the same time had
 *  `already` lost cannot be lost again. One that left as much of a stack as went down this time was flown before
 *  it. */
export function bearLosses(
  crew: Roster,
  fates: ReadonlyMap<string, Fate>,
  was: ReadonlyMap<string, CargoItem>,
  already: readonly Lost[],
): Lost[] {
  const lost: Lost[] = [];
  const owed: Parcel[] = [];
  for (const { id, kind, tier, count, back, scraps, ...went } of fates.values()) {
    if (back >= count) continue;
    const now = was.get(id);
    const had = already.filter((one) => one.id === id);
    const parts = (went.parts ?? []).filter((part) => !had.some((one) => hasPart(one.parts ?? [], part)));
    const gone = had.reduce((sum, one) => sum + (one.of - one.count < count ? one.count : 0), 0);
    const short = Math.max(0, count - Math.max(back, gone));
    if (short || parts.length) lost.push({ id, kind, tier, count: short, of: count, ...(parts.length && { parts }) });
    if (validStack(kind, tier, count)) {
      const rest = (now?.count ?? 0) - short;
      if (rest < 0) owed.push({ item: kind, tier, count: -rest });
      else if (!back) stow(crew, { item: kind, tier, count: rest }, now?.locked);
      continue;
    }
    const fitted = partsOn(now);
    for (const part of fitted) if (!hasPart(went.parts ?? [], part)) stow(crew, onePart(part));
    // Every breakdown leaves the first of the materials, and with it the parts.
    if (!scraps[0]) owed.push(...parts.filter((part) => !hasPart(fitted, part)).map(onePart));
    if (now || !short) continue;
    for (const [n, units] of salvage({ kind, tier, count: short }).entries())
      if (units > scraps[n]!) owed.push({ item: materials[n]!, tier: 0, count: units - scraps[n]! });
  }
  collect(crew, owed, fates);
  return lost;
}
