import type { ItemKey, Part, Skin, Material } from './cargo.ts';
import { FACTION_NAMES, type Archetype, type Foundry } from '../armory.ts';
import type { Protection } from './protection.ts';
import type { MeleeId } from './melee.ts';
import { factions } from './portrait.ts';
import { type Drone, type Grenade, isDrone, type SupplyTier } from './supplies.ts';

// A shop identifies a service at Sol Court. Its public name does not identify an ambient NPC.
export const marketNames = {
  atelier: 'Shard Atelier',
  ...FACTION_NAMES,
} as const;
export type MarketId = keyof typeof marketNames;

// The field slot and the envoys' supply describe the same throwable.
export const fieldFrag = { id: 'Frag', name: 'Frag grenade' } as const;

export interface MarketCollection {
  readonly pledge?: Foundry | null;
  /** Same grants as the Commander banner picker. Omit a list if ownership has not arrived. */
  readonly earned?: readonly number[];
  readonly outfits?: readonly number[];
}

export type MarketItem =
  | { readonly kind: 'throwable'; readonly id: typeof fieldFrag.id; readonly name: string }
  | { readonly kind: 'grenade'; readonly id: Grenade; readonly tier: SupplyTier; readonly name: string }
  | { readonly kind: 'reserve'; readonly id: 'case' | 'sling'; readonly name: string }
  | { readonly kind: 'utility'; readonly id: 'medkit' | 'ammoCrate'; readonly tier: 1 | 2; readonly name: string }
  | { readonly kind: 'utility'; readonly id: Drone; readonly tier: SupplyTier; readonly name: string }
  | {
      readonly kind: 'weapon';
      readonly id: Foundry;
      readonly variant: number;
      readonly name: string;
      /** Required for a firearm on sale. An inspected inventory serial has no sale lot. */
      readonly roll?: { tier: number; archetype: Archetype; lot: 'firstGun' | 'secondGun' };
    }
  | { readonly kind: 'protection'; readonly id: Protection; readonly name: string; readonly tier: number }
  | { readonly kind: 'melee'; readonly id: MeleeId; readonly name: string; readonly tier: number }
  | { readonly kind: 'part'; readonly surplus?: true; readonly id: Part; readonly name: string; readonly tier: number }
  | { readonly kind: 'skin'; readonly surplus?: true; readonly id: Skin; readonly name: string }
  | { readonly kind: 'material'; readonly id: Material; readonly name: string }
  | {
      readonly kind: 'exchange';
      readonly id: 'highGrade' | 'anomalous';
      readonly name: string;
      readonly cost: 'material' | 'highGrade';
      readonly amount: number;
    }
  | {
      readonly kind: 'sale';
      readonly id: ItemKey | 'weapon';
      readonly serial: string;
      readonly plus?: number;
      readonly name: string;
      readonly tier: number;
      readonly credits: number;
      readonly count: number;
    }
  | { readonly kind: 'outfit' | 'glyph'; readonly id: number; readonly name: string; readonly owned?: boolean };

export interface MarketStock {
  readonly id: MarketId;
  readonly name: string;
  readonly items: readonly MarketItem[];
  /** Next change in UTC milliseconds. */
  readonly resetsAt: number;
}

// The Atelier is a terminal at the Sol Relay; each district's envoy keeps the other counters.
export const counters: readonly [MarketId, ...MarketId[]] = ['atelier', ...factions];
export const districtMarket = (id: MarketId): id is Foundry => factions.some((key) => key === id);

// A stock key identifies a frame, never a position in a daily list.
export function marketKey(item: MarketItem) {
  if (item.kind === 'sale') return 'sale/' + item.serial;
  const which = item.kind === 'weapon' ? '/' + item.variant : 'tier' in item ? '/' + item.tier : '';
  return item.kind + '/' + item.id + which;
}

/** What is bought once, for every soldier to go down with or to be given. */
export function isSupply(item: MarketItem) {
  return ['utility', 'throwable', 'grenade', 'reserve'].includes(item.kind);
}

/** An inspected storage serial alone cannot authorize a weapon offer. */
export function weaponLot(item: Extract<MarketItem, { kind: 'weapon' }>) {
  if (!item.roll) throw Error('This weapon is unavailable for purchase.');
  return item.roll;
}

const materials = { material: 10, highGrade: 60, anomalous: 400 };
/** By grade. The better a gun, the more missions it takes. */
const guns = [300, 450, 750, 1200, 2000];
export const weaponPrice = (tier: number) => guns[tier]!;
/** Drones start at Common. The first upgrade for standard issue is Uncommon. */
export const utilityLevel = (item: Extract<MarketItem, { kind: 'utility' }>) => item.tier + Number(isDrone(item.id));
export function priceOf(item: MarketItem) {
  switch (item.kind) {
    case 'weapon':
      return weaponPrice(weaponLot(item).tier);
    case 'utility':
      return 300 * utilityLevel(item);
    case 'throwable':
      return 300;
    case 'grenade':
      return 300 * (item.tier + 1);
    case 'reserve':
      return item.id === 'case' ? 250 : 180;
    case 'melee':
    case 'protection':
      return [100, 180, 340, 600, 1000][item.tier]!;
    case 'part':
      return [60, 100, 170, 270, 420][item.tier]! * (item.surplus ? 0.8 : 1);
    case 'material':
      return materials[item.id];
    case 'skin':
      return item.surplus ? 32 : 40;
    case 'outfit':
      return 75;
    case 'glyph':
      return 50;
    case 'exchange':
    case 'sale':
      return 0;
  }
}

/** Only cosmetics are bought with Shards. */
export const currencyOf = ({ kind }: MarketItem) =>
  kind === 'outfit' || kind === 'glyph' || kind === 'skin' ? 'shards' : 'credits';
