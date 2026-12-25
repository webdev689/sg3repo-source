import type { Foundry } from '../armory.ts';

// A shop identifies a service at Sol Court. Its public name does not identify an ambient NPC.
export const marketNames = {
  convenience: 'Convenience Market',
  black: 'Black Market',
  armory: 'Armory',
  tailor: 'Tailor',
} as const;
export type MarketId = keyof typeof marketNames;

// The field slot and the Black Market supply describe the same throwable.
export const fieldFrag = { id: 'Frag', name: 'Frag grenade' } as const;

export interface MarketCollection {
  readonly pledge?: Foundry | null;
  /** Same grants as the Commander banner picker. Omit a list if ownership has not arrived. */
  readonly earned?: readonly number[];
  readonly outfits?: readonly number[];
}

export type MarketItem =
  | { readonly kind: 'throwable'; readonly id: typeof fieldFrag.id; readonly name: string }
  | { readonly kind: 'utility'; readonly id: 'medkit'; readonly tier: 1 | 2; readonly name: string }
  | { readonly kind: 'weapon'; readonly id: Foundry; readonly variant: number; readonly name: string }
  | { readonly kind: 'outfit' | 'glyph'; readonly id: number; readonly name: string; readonly owned?: boolean };

export interface MarketStock {
  readonly id: MarketId;
  readonly name: string;
  readonly items: readonly MarketItem[];
  /** Next change in UTC milliseconds, or null for the two permanent suppliers. */
  readonly resetsAt: number | null;
}

// Baked High Market stalls are ordered west north, west south, east north, east south.
// The stall decals, the resident's interaction and the stock inquiry use the same binding.
export const counters = ['black', 'convenience', 'armory', 'tailor'] as const satisfies readonly MarketId[];
const shops = new Map(counters.map((id, index) => ['vendor-' + index, id] as const));
export const marketFor = (personId: string) => shops.get(personId);

// A stock key identifies a frame, never a position in a daily list.
export function marketKey(item: MarketItem) {
  const which = item.kind === 'weapon' ? '/' + item.variant : item.kind === 'utility' ? '/' + item.tier : '';
  return item.kind + '/' + item.id + which;
}

/** What every soldier then goes down with. */
export function isSupply(item: MarketItem) {
  return item.kind === 'utility' || item.kind === 'throwable';
}

const prices = { weapon: 300, utility: 300, outfit: 75, glyph: 50, throwable: 300 };
export const priceOf = (item: MarketItem) => prices[item.kind] * (item.kind === 'utility' ? item.tier : 1);

/** What an item is paid for with: looks cost Shards. */
export const currencyOf = ({ kind }: MarketItem) => (kind === 'outfit' || kind === 'glyph' ? 'shards' : 'credits');
