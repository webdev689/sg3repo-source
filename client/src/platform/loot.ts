// The same cut-metal silhouettes and rarity ink are used in the live feed and the inventory.
import { artAt } from './art.ts';
import { supplyTier } from './supplyGrades.ts';

export type { LootBalance, LootHaul } from '../../../shared/loot.ts';

import type { LootBalance, LootKind } from '../../../shared/loot.ts';
export type { LootKind, LootItem } from '../../../shared/loot.ts';

export type CommandBank = Pick<LootBalance, 'credits' | 'alloy' | 'shards'>;
export const currencies = ['credits', 'alloy', 'shards'] as const;
const names = { credits: 'Credits', alloy: 'Alloy', shards: 'Shards', medkit: 'Medpatch' };
const colors = ['#e1e7e4', '#92d69b', '#82c7ff', '#ffc174', '#e1a0ff'];
const tiers = ['Common', 'Uncommon', 'Rare', 'Legendary', 'Isotope'];
// Shards share the wallet artwork. They have no physical pickup kind.
type Label = { kind: LootKind | 'shards'; tier: number };
export const lootName = (item: Label): string => names[item.kind];
export const lootTier = (tier: number): string => tiers[tier] ?? tiers[0]!;
export function lootColor(item: Label): string {
  if (item.kind === 'credits') return '#ffd085';
  if (item.kind === 'alloy') return '#aed3df';
  if (item.kind === 'shards') return '#90ebd7';
  return colors[supplyTier(item.tier)]!;
}

// A 24-unit die with a dark inner bevel, enamel face and light-catching edge.
// All paths are constants. No profile or network text enters the SVG.
export const lootDies: Record<Label['kind'], readonly string[]> = {
  credits: [
    'M1 7 7 1H17L23 7V17L17 23H7L1 17Z',
    'M2 8 8 2H16L22 8V16L16 22H8L2 16ZM4 9V15L9 20H15L20 15V9L15 4H9Z M10 5H12V7H17V10H10V14H17V17H12V19H10V17L7 14V10L10 7Z',
    'M2 8 8 2H16L18 4H9L4 9V14L2 12Z M10 7H17V8H10Z',
  ],
  alloy: [
    'M1 12 6 9 8 5 14 2 21 5 22 10 20 12 23 14V18L14 23 1 17Z',
    'M2 13 7 10 12 12 7 15Z M3 15 7 17V19L2 17V15Z M9 16 15 12V15L9 19Z M8 6 14 3 20 5 14 9Z M8 7 13 10V13L7 9Z M15 10 20 7 21 10 15 13Z M11 19 16 16V14L19 13 22 15 14 20Z M15 21 22 17 22 18 15 22Z',
    'M8 6 14 3 20 5 14 8Z M2 13 7 10 11 12 7 14Z M16 16 19 14 21 15 16 18Z',
  ],
  shards: [
    'M2 11 6 4 11 6 14 0 21 3 22 11 12 24 8 21Z',
    'M4 11 7 6 10 8 8 17Z M10 17 12 8 16 6 13 20 11 21Z M13 6 15 2 19 4Z M18 6 20 5 20 11 15 17Z',
    'M4 11 7 6 7 11Z M10 17 12 8 14 7 11 18Z M13 6 15 2 19 4Z M18 6 20 5 19 8Z',
  ],
  medkit: [
    'M3 2H21L23 4V20L21 22H3L1 20V4Z',
    'M3 4H21V6H3Z M3 8H5V17H3Z M19 8H21V17H19Z M3 19H21V20H3Z M10 7H14V11H17V14H14V17H10V14H7V11H10Z',
    'M3 4H21V5H3Z M10 7H14V11H17V12H7V11H10Z',
  ],
};

export function lootIcon(item: Label): string {
  if (item.kind === 'medkit') {
    const left = 96 * supplyTier(item.tier);
    return `<svg viewBox="${left} 0 96 96" overflow="hidden" aria-hidden="true"><image href="${artAt('mission/utility/medpatch-icon')}" width="288" height="96" style="image-rendering:pixelated"/></svg>`;
  }
  const paths = lootDies[item.kind];
  return `<svg viewBox="0 0 24 24" fill-rule="evenodd" aria-hidden="true"><path fill="#131d26" d="${paths[0]}"/><path fill="${lootColor(item)}" d="${paths[1]}"/><path fill="#fff" opacity=".46" d="${paths[2]}"/></svg>`;
}
