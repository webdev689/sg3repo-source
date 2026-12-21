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

export type LootKind = 'credits' | 'alloy' | 'medkit';

export interface LootItem {
  readonly kind: LootKind;
  readonly tier: number;
  readonly count: number;
}

export interface FieldDrop extends LootItem {
  readonly id: number;
  readonly x: number;
  readonly y: number;
  readonly z: number;
  readonly fromX: number;
  readonly fromZ: number;
  readonly born: number;
}

export interface Receipt extends LootItem {
  readonly id: number;
  readonly at: number;
}

export interface MissionLoot {
  readonly drops: readonly FieldDrop[];
  readonly receipts: readonly Receipt[];
}
