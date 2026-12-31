// Bids are calculated on real loose serials in the vessel, including gear returned from the field.
// A partial stack, a different grade or a different serial must get a new quote.
import { FOUNDRY_MODELS } from '../armory.ts';
import type { CargoGrid, CargoSlot } from '../cargo.ts';
import { addCurrency } from '../loot.ts';
import { isGoods, isPart, itemName, materials, resale } from './cargo.ts';
import { priceOf, weaponPrice, type MarketItem } from './market.ts';
import { isProtection } from './protection.ts';
import { isMelee } from './melee.ts';
import type { Roster } from './recruitRoster.ts';
import { removeGun, stow } from './storage.ts';

type Sale = Extract<MarketItem, { kind: 'sale' }>;
function bid(crew: Roster, slot: CargoSlot): Sale | undefined {
  const { kind: id, tier, count, id: serial, plus } = slot;
  if (slot.locked) return;
  const lot = { kind: 'sale' as const, serial, tier, count };
  // No free issue or unverified weapon ever generates Credits.
  if (id === 'weapon') {
    const gun = crew.guns.find((one) => one.id === serial);
    if (!slot.weapon || !gun || gun.standard || !crew.faction || slot.variant === undefined) return;
    const name = FOUNDRY_MODELS[crew.faction][slot.variant >> 1]!;
    return { ...lot, id, name, credits: Math.floor(weaponPrice(tier) / 5) };
  }
  if (!isGoods(id)) return;
  const name = itemName(id);
  const base = { ...lot, id, name };
  // Use the same per-unit salvage prices and a conservative fraction of retail for gear.
  // Shard finishes, service items and dismantling scrap never exchange for currency.
  const value = resale(id);
  if (value) return { ...base, credits: value };
  const material = materials.find((one) => one === id);
  if (material) return { ...base, credits: Math.floor(priceOf({ kind: 'material', id: material, name }) / 5) };
  if (isPart(id)) return { ...base, credits: Math.floor(priceOf({ kind: 'part', id, name, tier }) / 4) };
  const retail = isMelee(id)
    ? priceOf({ kind: 'melee', id, name, tier })
    : isProtection(id)
      ? priceOf({ kind: 'protection', id, name, tier })
      : undefined;
  if (retail === undefined) return;
  return { ...base, credits: Math.floor(retail / 4) + (plus ?? 0) * 5, ...(plus && { plus }) };
}

export function bids(crew: Roster, grid: CargoGrid) {
  return grid.items.flatMap((slot) => bid(crew, slot) ?? []);
}

export function sell(crew: Roster, grid: CargoGrid, serial: string, quantity?: number) {
  const slot = grid.items.find((entry) => entry.id === serial);
  const item = slot && bid(crew, slot);
  if (!slot || !item) throw Error('That item is no longer available.');
  const count = quantity ?? item.count;
  if (!Number.isSafeInteger(count) || count < 1 || count > item.count) throw Error('Choose a quantity in this stack.');
  const payment = addCurrency(crew.credits, item.credits * count);
  if (item.id === 'weapon') {
    removeGun(crew, slot.id);
    for (const part of Object.values(slot.weapon!.attachments ?? {})) stow(crew, { ...part, count: 1 });
  } else if (count < item.count) {
    const stack = crew.goods!.find((one) => one.id === serial)!;
    stack.count -= count;
  } else {
    crew.goods = crew.goods!.filter((one) => one.id !== slot.id);
  }
  crew.credits = payment;
}
