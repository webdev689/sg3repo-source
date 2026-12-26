// The same pictures and rarity ink are used in the live feed, the field HUD and the inventory.
import { artAt } from './art.ts';
import { supplyTier } from './supplyGrades.ts';

import type { LootLabel } from '../../../shared/loot.ts';
export type { CommandBank, DropKind, LootBalance, LootHaul, LootItem, LootKind } from '../../../shared/loot.ts';
export { lootName, lootTier } from '../../../shared/loot.ts';

/** Armory v13's weapon rarity colours, Common to Isotope. */
export const gradeInk = ['#d9e1e3', '#7fe6a9', '#80c2ff', '#ffd080', '#d9a3ff'] as const;

export const currencies = ['credits', 'alloy', 'shards'] as const;
const colors = ['#e1e7e4', '#92d69b', '#82c7ff', '#ffc174', '#e1a0ff'];
export function lootColor(item: LootLabel): string {
  if (item.kind === 'credits') return '#ffd085';
  if (item.kind === 'alloy') return '#aed3df';
  if (item.kind === 'shards') return '#90ebd7';
  if (item.kind === 'ammo') return '#ff9a3c';
  if (item.kind === 'weapon') return gradeInk[item.tier] ?? gradeInk[0];
  return colors[supplyTier(item.tier)]!;
}

/** What has a picture: what lies on the ground, the frag and the Repair Tool. */
export type ItemArt = LootLabel['kind'] | 'frag' | 'repair';
/** How many pixels wide and high a cell of the items' sheet is. */
export const itemSide = 48;
// Each item's first cell, as `tools/stargrim/derive_items.py` lays the sheet. The last three have one a grade.
const cells: Record<ItemArt, number> = {
  ...{ credits: 0, alloy: 1, shards: 2, frag: 3, weapon: 4 },
  ...{ medkit: 5, ammo: 8, repair: 11 },
};
const sheetWidth = 14 * itemSide;

/** Where an item's picture starts on the sheet, in pixels from its left. */
export function itemCell(kind: ItemArt, tier: number): number {
  return itemSide * (cells[kind] + (cells[kind] < cells.medkit ? 0 : supplyTier(tier)));
}

/** An item's picture, for a page. It is clipped to its own cell, as a wide slot shows more than the cell. */
export function lootIcon({ kind, tier }: { readonly kind: ItemArt; readonly tier: number }): string {
  const left = itemCell(kind, tier);
  const clip = `inset(0 ${sheetWidth - left - itemSide}px 0 ${left}px)`;
  return `<svg viewBox="${left} 0 ${itemSide} ${itemSide}" aria-hidden="true"><image href="${artAt('mission/items/icons')}" width="${sheetWidth}" height="${itemSide}" style="image-rendering:auto;clip-path:${clip}"/></svg>`;
}

/** A stack of weapon Parts, shared between storage and the mission results. */
export const partsIcon =
  '<svg viewBox="0 0 40 40" aria-hidden="true"><path fill="#92bbc5" d="m6 20 8-14h15l6 13-7 14H13zm9 0 3 6h6l3-6-3-6h-6z" fill-rule="evenodd"/><path fill="#f2d198" d="M14 6h15l-5 8h-6L6 20z"/><path fill="#557583" d="m13 33 5-7h6l11-7-7 14z"/></svg>';
