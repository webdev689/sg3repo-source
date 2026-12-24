import type { OpeningService } from '../../../shared/crew/recruitRoster.ts';
import type { MarketId } from '../../../shared/crew/market.ts';
import { districts } from '../../../shared/crew/districts.ts';
import type { CommandBank } from '../../../shared/loot.ts';

export const emblems = ['pause/faction-0', 'pause/faction-1', 'pause/faction-2', 'pause/faction-3'] as const;

export interface EnvoyMenu {
  /** The vessel's own crew console, which `name` names the vessel of, with what its commander's missions banked. */
  readonly console?: { readonly bank?: CommandBank };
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
