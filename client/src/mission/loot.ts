import type { MissionLoot } from '../../../shared/loot.ts';

export { lootColor } from '../platform/loot.ts';
export type { FieldDrop, Receipt, MissionLoot } from '../../../shared/loot.ts';

/** Highest-value pickup this tick. The simulation owns pickup IDs, amounts and timestamps.
 * Re-reading a state, restoring a save or clearing the pack produces no sound. */
export function pickupCue(next: MissionLoot | undefined, previous: MissionLoot | undefined, t: number) {
  let rank = -1;
  if (!next?.receipts.length) return;
  for (let i = next.receipts.length - 1; i >= 0; i--) {
    const row = next.receipts[i]!;
    if (t - row.at > 1 / 60 + 1e-6) break;
    if (previous?.receipts.some((entry) => entry.id === row.id)) continue;
    rank = Math.max(
      rank,
      row.kind === 'credits' ? 0 : row.kind === 'alloy' || row.kind === 'shards' ? 1 : 2 + row.tier,
    );
  }
  if (rank >= 2) return 'supply';
  return rank >= 0 ? 'equip' : undefined;
}
