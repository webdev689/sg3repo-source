import { addCargo, parts, skins, salvage, type ItemKey } from './cargo.ts';
import type { FindKind } from '../missionPay.ts';
import { roll } from './recruitIdentity.ts';
import type { Roster } from './recruitRoster.ts';
export interface Cache {
  readonly kind: FindKind;
  readonly seed: number;
}
export interface Parcel {
  item: ItemKey;
  tier: number;
  count: number;
}

export function validCaches(value: unknown): value is Cache[] {
  if (!Array.isArray(value) || value.length > 32) return false;
  const seen = new Set<number>();
  for (const cache of value as unknown[]) {
    if (!cache || typeof cache !== 'object' || !('seed' in cache) || !('kind' in cache)) return false;
    const { seed, kind } = cache;
    if (typeof seed !== 'number' || !Number.isInteger(seed) || seed < 0 || seed > 0xffffffff || seen.has(seed))
      return false;
    if (kind !== 'weapon' && kind !== 'alloy' && kind !== 'shards') return false;
    seen.add(seed);
  }
  return true;
}
/** An alloy cache contains trade goods and stock. A weapon case always holds a graded part.
 * The mission's seat and cache index are already in its seed. Never redraw on opening a menu. */
export function contents({ kind, seed }: Cache) {
  const parcels: Parcel[] = [];
  const pick = (label: string) => roll('field cargo', kind, seed, label);
  const add = (item: ItemKey, count = 1, tier = 0) => parcels.push({ item, tier, count });
  if (kind === 'alloy') {
    add('material', 2 + Math.floor(pick('stock') * 4));
    const which = Math.floor(Math.pow(pick('salvage'), 2) * salvage.length);
    add(salvage[which]!);
    if (pick('refined') < 0.26) add('highGrade');
  }
  if (kind === 'shards') {
    add('highGrade', 2);
    if (pick('anomaly') < 0.3) add('anomalous');
  }
  if (kind === 'weapon' || pick('fitting') < 0.24) {
    const grade = pick('grade');
    const tier = [0.43, 0.74, 0.92, 0.986, 1].findIndex((cap) => grade < cap);
    add(parts[Math.floor(pick('item') * parts.length)]!, 1, tier);
  }
  if (pick('skin') < 0.012) add(skins[Math.floor(pick('finish') * skins.length)]!);
  return parcels;
}
/** Preserve first-seen order. A grade is part of the stack identity, just as in vessel storage. */
export function recoveredStacks(caches: readonly Cache[]) {
  const stacks = new Map<string, Parcel>();
  for (const parcel of caches.flatMap(contents)) {
    const key = parcel.item + '/' + parcel.tier;
    const old = stacks.get(key);
    if (old) old.count += parcel.count;
    else stacks.set(key, parcel);
  }
  return [...stacks.values()];
}
export function unpack(crew: Roster, caches: readonly Cache[]) {
  if (!validCaches(caches)) throw Error('Invalid field manifest.');
  for (const { item, tier, count } of recoveredStacks(caches)) addCargo(crew, item, tier, count);
}
