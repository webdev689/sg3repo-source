// Portable mission file balances. Equipment keeps its original quality in five independent bins.
export interface LootBalance {
  readonly credits: number;
  readonly alloy: number;
  /** Reserved for reading older v18 saves. Excluded from active loot. */
  readonly plate: readonly number[];
  readonly medkit: readonly number[];
}

export interface LootHaul {
  readonly bank: LootBalance;
  readonly field: LootBalance;
  readonly claims?: readonly number[];
  /** The mission the claims were made in, when it is not the first. */
  readonly mission?: number;
}

/** What a commander's bank holds to spend; their crew holds the Shards. */
export type CommandBank = Pick<LootBalance, 'credits' | 'alloy'>;

export const currencies = ['credits', 'alloy', 'shards'] as const;
export const isCurrency = (kind: unknown): kind is (typeof currencies)[number] =>
  currencies.some((one) => one === kind);

/** One field cell uses the rules' unsigned count. Lifetime balances use the full exact range of JSON numbers. */
export const currencyStackLimit = 0xffffffff;

/** Refuse overflow before committing a receipt or consuming the goods sold. */
export function addCurrency(held: number, gain: number) {
  const total = held + gain;
  if (!Number.isSafeInteger(held) || !Number.isSafeInteger(gain) || held < 0 || gain < 0)
    throw Error('Invalid currency amount.');
  if (!Number.isSafeInteger(total)) throw Error('Wallet is full.');
  return total;
}

export type LootKind = 'credits' | 'alloy' | 'medkit';
/** Loose supplies, currency and weapons occupy pack cells. Ammo goes straight into the primary reserve. */
export type DropKind = LootKind | 'shards' | 'weapon' | 'ammo';

/** An item as players read it: its kind and its rarity. */
export type LootLabel = { readonly kind: DropKind; readonly tier: number };
const names = {
  ...{ credits: 'Credits', alloy: 'Alloy', shards: 'Shards', weapon: 'Weapon' },
  ...{ medkit: 'Medpatch', ammo: 'Ammo' },
};
const tiers = ['Common', 'Uncommon', 'Rare', 'Legendary', 'Isotope'];
export const lootName = (item: LootLabel): string => names[item.kind];
export const lootTier = (tier: number): string => tiers[tier] ?? tiers[0]!;

export interface LootItem {
  readonly kind: LootKind;
  readonly tier: number;
  readonly count: number;
}

export interface FieldDrop extends Omit<LootItem, 'kind'> {
  readonly kind: DropKind;
  readonly id: number;
  readonly x: number;
  readonly y: number;
  readonly z: number;
  readonly fromX: number;
  readonly fromZ: number;
  readonly born: number;
}

export interface Receipt extends Omit<LootItem, 'kind'> {
  readonly kind: DropKind;
  readonly id: number;
  readonly at: number;
}

export interface MissionLoot {
  readonly drops: readonly FieldDrop[];
  readonly receipts: readonly Receipt[];
}
