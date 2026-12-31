// Utilities and throwables share the first three loot colours. Stack limits and effects belong to each item.
import { medpatchLimit } from '../../../shared/cargo.ts';
import type { SupplyTier } from '../../../shared/crew/supplies.ts';
export type { SupplyTier };
/** Armory v13's weapon rarity colours, Common to Isotope. */
export const gradeInk = ['#d9e1e3', '#7fe6a9', '#80c2ff', '#ffd080', '#d9a3ff'] as const;

export const supplyTiers = [0, 1, 2] as const;

export function supplyTier(tier: number): SupplyTier {
  if (tier === 3 || tier === 4) return 2;
  return supplyTiers[tier] ?? 0;
}

export { medpatchLimit };
const percentages = [25, 50, 75] as const;

/** Percentage of maximum HP. Only the room can confirm or apply a heal. */
export function medpatchPercent(tier: number): number {
  return percentages[supplyTier(tier)];
}

/** The saved five-bin balance stays unchanged. Former Legendary and Isotope supplies share the Rare stack. */
export function medpatchCounts(bins: readonly number[]): [number, number, number] {
  const counts: [number, number, number] = [0, 0, 0];
  for (let i = 0; i < Math.min(bins.length, 5); i++) {
    const value = bins[i];
    if (value !== undefined && Number.isSafeInteger(value) && value > 0) counts[supplyTier(i)] += value;
  }
  return counts;
}

export function* medpatchStacks(bins: readonly number[]) {
  const counts = medpatchCounts(bins);
  for (const tier of [2, 1, 0] as const) {
    const total = counts[tier];
    const full = Math.floor(total / medpatchLimit);
    const rest = total % medpatchLimit;
    // An old balance can hold u32::MAX in every bin. Bound the menu by grouping identical full stacks.
    const copies = full > 60 ? full : 1;
    for (let index = 0; index < full; index += copies) {
      yield { tier, count: medpatchLimit, index, copies };
    }
    if (rest) yield { tier, count: rest, index: full, copies: 1 };
  }
}
