import { FOUNDRY_MODELS } from '../../../shared/armory.ts';
import type { CargoSlot } from '../../../shared/cargo.ts';
import { utilities } from '../../../shared/crew/supplies.ts';
import { isGoods } from '../../../shared/crew/cargo.ts';
import { isMelee } from '../../../shared/crew/melee.ts';
import { meleeArt } from '../platform/meleeArt.ts';
import { goodsName, itemFacts } from '../platform/itemFacts.ts';
import { lootIcon } from '../platform/loot.ts';
import { cargoIcon } from './cargoIcon.ts';
import { picture } from './fieldArmory.ts';
import { fittedArt } from './fittedArt.ts';
import { plainText as text } from './starfarerCard.ts';
import type { CargoPanel } from './cargoPanel.ts';

export const facts = (item: CargoSlot) =>
  itemFacts(item.kind === 'repairTool' ? utilities.repairTool : item.kind, item.tier);
export function cargoName({ foundry }: CargoPanel, item: CargoSlot) {
  if (item.kind === 'weapon') return (foundry && FOUNDRY_MODELS[foundry]?.[(item.variant ?? 0) >> 1]) || 'Weapon';
  if (isGoods(item.kind)) return goodsName(item.kind, item.count) + (item.plus ? ' +' + item.plus : '');
  return facts(item)?.name ?? item.kind;
}
export function artwork(data: CargoPanel, item: CargoSlot) {
  const { kind, tier } = item;
  if (isMelee(kind)) return meleeArt(kind, data.foundry, tier);
  if (kind === 'weapon') {
    const { book, foundry } = data;
    const name = cargoName(data, item);
    return book && foundry && picture(book, name, 0) !== 'none'
      ? fittedArt(book, foundry, item.variant ?? 0, item.weapon)
      : `<strong>${text(name)}</strong>`;
  }
  if (isGoods(kind)) return cargoIcon(kind, tier);
  return lootIcon({ kind: kind === 'repairTool' ? 'repair' : kind, tier });
}
