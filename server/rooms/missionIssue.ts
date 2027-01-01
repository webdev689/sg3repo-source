// The account's frozen deployment stays in the room. Rally, replay and spectator packets
// can serialize the Soldier without also serializing private serials or gun names.
import type { CargoGrid } from '../../shared/cargo.ts';
import type { Mustered } from '../../shared/crew/muster.ts';
import type { ReturnedPack } from '../../shared/crew/recovery.ts';
import type { Supplies } from '../../shared/crew/supplies.ts';
import type { Soldier } from '../../shared/rooms/rally.ts';

export interface Issue {
  readonly issued: Mustered;
  readonly supplies: Supplies;
}

const issued = new WeakMap<Soldier, Issue>();
export const issueFor = (soldier: Soldier) => issued.get(soldier);
export const assignIssue = (soldier: Soldier, issue: Issue) => issued.set(soldier, issue);

// The rules distinguish deployed gear from new field-* finds. Substitutes are local
// to a single pack, never cross a pad and are discarded before settling the receipt.
const alias = (index: number) => 'aboard-' + index;
export function flownPack({ width, height, items }: CargoGrid): CargoGrid {
  return {
    width,
    height,
    items: items.map(({ weapon, ...slot }, index) => {
      const id = alias(index);
      if (!weapon) return { ...slot, id };
      const copy = { ...weapon, id };
      delete copy.nickname;
      return { ...slot, id, weapon: copy };
    }),
  };
}

export function returnedPack(keys: readonly string[], pack: Pick<ReturnedPack, 'items' | 'deployed'>) {
  const serials = new Map(keys.map((id, index) => [alias(index), id]));
  return {
    deployed: pack.deployed.map((id) => serials.get(id) ?? id),
    items: pack.items.map((item) => {
      const id = serials.get(item.id);
      return id ? { ...item, id, ...(item.weapon && { weapon: { ...item.weapon, id } }) } : item;
    }),
  };
}
