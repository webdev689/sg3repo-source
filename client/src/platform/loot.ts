// The same pictures and rarity ink are used in the live feed, the field HUD and the inventory.
import { isMovingSkin, type MovingSkin } from '../../../shared/armory.ts';
import { finishCan } from './finishCan.ts';
import { artAt } from './art.ts';
import { supplyTier } from './supplyGrades.ts';

import { isMelee, type MeleeId } from '../../../shared/crew/melee.ts';
import { meleeArt } from './meleeArt.ts';
import { issueIcon } from './issueArt.ts';
import { isProtection, type Protection } from '../../../shared/crew/protection.ts';
import { type ItemKey, type Reward, isReward, isPart } from '../../../shared/crew/cargo.ts';
import type { Throwable } from '../../../shared/crew/supplies.ts';
import type { LootLabel } from '../../../shared/loot.ts';
export type { CommandBank, DropKind, LootBalance, LootHaul, LootItem, LootKind } from '../../../shared/loot.ts';
export { lootName, lootTier } from '../../../shared/loot.ts';

/** Armory v13's weapon rarity colours, Common to Isotope. */
export const gradeInk = ['#d9e1e3', '#7fe6a9', '#80c2ff', '#ffd080', '#d9a3ff'] as const;

export { currencies } from '../../../shared/loot.ts';
const colors = ['#e1e7e4', '#92d69b', '#82c7ff', '#ffc174', '#e1a0ff'];
export function lootColor(item: LootLabel): string {
  if (item.kind === 'credits') return '#ffd085';
  if (item.kind === 'alloy') return '#aed3df';
  if (item.kind === 'shards') return '#90ebd7';
  if (item.kind === 'ammo') return '#ff9a3c';
  if (item.kind === 'weapon') return gradeInk[item.tier] ?? gradeInk[0];
  return colors[supplyTier(item.tier)]!;
}

/** What has a picture: what lies on the ground, what is thrown and the Repair Tool. */
export type ItemArt = LootLabel['kind'] | Throwable | 'repair';
/** Logical cell size in the HUD. The deployed sheet can be higher resolution. */
export const itemSide = 48;
// First cell in derive_items.py. Each graded supply uses three consecutive frames, one a grade.
const cells: Record<Exclude<ItemArt | ItemKey, Protection | MeleeId | Reward | MovingSkin>, number> = {
  credits: 0,
  alloy: 1,
  shards: 2,
  frag: 3,
  weapon: 4,
  medkit: 5,
  ammo: 8,
  repair: 11,
  inferno: 14,
  vortex: 17,
  material: 20,
  highGrade: 21,
  anomalous: 22,
  wire: 23,
  coil: 24,
  lens: 25,
  regulator: 26,
  archive: 27,
  prism: 28,
  relic: 29,
  core: 30,
  dusk: 31,
  glacier: 32,
  solar: 33,
  grip: 34,
  laser: 35,
  dot: 36,
  optic: 37,
  scope: 38,
  extended: 39,
  light: 40,
  rationTin: 41,
  enamelMug: 42,
  playingCards: 43,
  workLamp: 44,
  harmonica: 45,
  fieldCompass: 46,
  pocketRadio: 47,
  wristwatch: 48,
  surveyCamera: 49,
  brassTelescope: 50,
  bentPlate: 51,
  cableBundle: 52,
  crackedVisor: 53,
  deadBattery: 54,
  burntBoard: 55,
  seizedMotor: 56,
  brokenPump: 57,
};
const sheetWidth = 41 * itemSide;
const findsWidth = 17 * itemSide;
export const itemColumns = sheetWidth / itemSide;

/** Offset across both sheets. Only the first sheet is used in the HUD. */
export function itemCell(
  kind: Exclude<ItemArt | ItemKey, Protection | MeleeId | Reward | MovingSkin>,
  tier: number,
): number {
  return (
    itemSide * (cells[kind] + (cells[kind] >= cells.medkit && cells[kind] < cells.material ? supplyTier(tier) : 0))
  );
}

/** An item's picture, for a page. It is clipped to its own cell, as a wide slot shows more than the cell. */
export function lootIcon({ kind, tier }: { readonly kind: ItemArt | ItemKey; readonly tier: number }): string {
  if (isMelee(kind)) return meleeArt(kind, undefined, tier);
  if (isMovingSkin(kind)) return finishCan(kind);
  if (isProtection(kind) || isReward(kind)) return issueIcon(kind, gradeInk[tier] ?? gradeInk[0], tier);
  const offset = itemCell(kind, tier);
  const finds = offset >= sheetWidth;
  const left = finds ? offset - sheetWidth : offset;
  const width = finds ? findsWidth : sheetWidth;
  const sheet = artAt(finds ? 'mission/items/finds' : 'mission/items/icons');
  const clip = `inset(0 ${width - left - itemSide}px 0 ${left}px)`;
  // Loose parts and Frags use one picture across all grades. Keep the ticks outside the silhouette.
  const grade = gradeInk[kind === 'frag' ? supplyTier(tier) : tier] ?? gradeInk[0];
  const ticks =
    isPart(kind) || kind === 'frag'
      ? gradeInk
          .slice(0, gradeInk.indexOf(grade) + 1)
          .map((_ink, i) => `<rect x="${left + 2 + i * 5}" y="1" width="3.5" height="3" fill="${grade}"/>`)
          .join('')
      : '';
  return `<svg viewBox="${left} 0 ${itemSide} ${itemSide}" width="100%" height="100%" aria-hidden="true"><image href="${sheet}" width="${width}" height="${itemSide}" style="image-rendering:auto;clip-path:${clip}"/>${ticks}</svg>`;
}
