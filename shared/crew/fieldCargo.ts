import { fieldSkins } from '../armory.ts';
import { parts, salvage, type ItemKey } from './cargo.ts';
import { isMelee } from './melee.ts';
import type { FindKind } from '../missionPay.ts';
import { roll } from './recruitIdentity.ts';
export interface Cache {
  readonly kind: FindKind;
  readonly seed: number;
}
export interface Parcel {
  item: ItemKey;
  tier: number;
  count: number;
}

/** An alloy cache contains trade goods and stock. A weapon case always holds a graded part.
 * The mission's seat and cache index are already in its seed. It is rolled once, for the launch manifest
 * (`flightCargo.ts`). */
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
  if (pick('skin') < 0.012) add(fieldSkins[Math.floor(pick('finish') * fieldSkins.length)]!);
  return parcels;
}
/** Preserve first-seen order. A grade is part of the stack identity, just as in vessel storage. */
export function stacked(parcels: readonly Parcel[]): Parcel[] {
  const stacks = new Map<string, Parcel>();
  for (const parcel of parcels) {
    const key = isMelee(parcel.item) ? 'melee-' + stacks.size : parcel.item + '/' + parcel.tier;
    const old = stacks.get(key);
    if (old) old.count += parcel.count;
    else stacks.set(key, { ...parcel });
  }
  return [...stacks.values()];
}
