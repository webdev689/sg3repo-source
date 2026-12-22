import type { OpeningService } from './recruitRoster.ts';
import type { MarketId } from './market.ts';
import { FACTION_NAMES } from '../../../shared/armory.ts';

// The addresses and livery are the same on the avenue, at the desk and on the recruiting papers.
export const emblems = ['pause/faction-0', 'pause/faction-1', 'pause/faction-2', 'pause/faction-3'] as const;
export const districts = [
  { name: 'Cinder Ward', faction: FACTION_NAMES.Crimson, trim: '#ad4840', light: '#ffb066' },
  { name: 'Slip Exchange', faction: FACTION_NAMES.Jovian, trim: '#2c6198', light: '#95e8ff' },
  { name: 'The Terraces', faction: FACTION_NAMES.Saturnian, trim: '#317654', light: '#aff5ba' },
  { name: 'Bastion Row', faction: FACTION_NAMES.Dorset, trim: '#715490', light: '#e3c0ff' },
] as const;

export interface EnvoyMenu {
  readonly market?: { readonly id: MarketId; readonly outfits?: readonly ImageData[]; readonly worn?: number };
  readonly index: number;
  readonly commander: string;
  readonly survivor?: OpeningService;
  readonly name: string;
  readonly lines: readonly string[];
  readonly localCrew: boolean;
  readonly steady: boolean;
  readonly largeCaptions?: boolean;
}
export function envoyIndex(id: string) {
  return districts.findIndex((_ward, index) => id === 'envoy-' + index);
}
