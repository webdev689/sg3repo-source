// Shared with pickups, the market, the workbench and the extraction report.
import type { ItemKey } from '../../../shared/crew/cargo.ts';
import { lootIcon } from '../platform/loot.ts';

export function cargoIcon(item: ItemKey, tier: number) {
  return lootIcon({ kind: item, tier });
}
