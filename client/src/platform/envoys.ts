import type { OpeningService } from '../../../shared/crew/recruitRoster.ts';
import type { MarketId, MarketItem } from '../../../shared/crew/market.ts';
import { districts } from '../../../shared/crew/districts.ts';
import type { LootBalance } from '../../../shared/loot.ts';

export const emblems = ['pause/faction-0', 'pause/faction-1', 'pause/faction-2', 'pause/faction-3'] as const;

// The accounts or local book have already applied the sale. This only drives
// the clerk animation and keeps the shelf clock with the active desk.
export interface MarketSignal {
  readonly kind: 'envoy';
  readonly action: 'stock';
  readonly id: MarketId;
  readonly ahead: number;
  readonly prepared?: MarketItem['kind'];
}

export interface EnvoyMenu {
  /** The vessel's own crew console, which `name` names the vessel of, with what its commander's missions banked. */
  readonly console?: { readonly bank?: LootBalance; readonly reviewLoadout?: boolean };
  /** First Watch starts Trade & requests on the daily jobs during this visit. */
  readonly reviewRequests?: boolean;
  readonly market?: { readonly id: MarketId; readonly outfits?: readonly ImageData[]; readonly worn?: number };
  readonly index: number;
  readonly commander: string;
  readonly survivor?: OpeningService;
  readonly name: string;
  readonly lines: readonly string[];
  /** Whether this browser keeps the crew, as for one who plays alone; else the accounts do. */
  readonly localCrew: boolean;
  readonly steady: boolean;
  readonly largeCaptions?: boolean;
}
export function envoyIndex(id: string) {
  return districts.findIndex((_ward, index) => id === 'envoy-' + index);
}
