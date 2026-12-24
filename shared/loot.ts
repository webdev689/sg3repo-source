// Portable mission file balances. Equipment keeps its original quality in five independent bins.
export interface LootBalance {
  readonly credits: number;
  readonly alloy: number;
  /** Secured bank only. Older files omit this field when the balance is zero. */
  readonly shards?: number;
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

/** What a commander holds to spend. */
export type CommandBank = Pick<LootBalance, 'credits' | 'alloy' | 'shards'>;

export type LootKind = 'credits' | 'alloy' | 'medkit';
/** What an enemy leaves on the ground: loot for the pack, or ammo, which goes straight into the primary's reserve. */
export type DropKind = LootKind | 'ammo';

/** An item as players read it: its kind, Shards with them though none lie in the field, and its rarity. */
export type LootLabel = { readonly kind: DropKind | 'shards'; readonly tier: number };
const names = { credits: 'Credits', alloy: 'Alloy', shards: 'Shards', medkit: 'Medpatch', ammo: 'Ammo' };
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
