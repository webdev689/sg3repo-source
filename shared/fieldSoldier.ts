// Whoever the player goes down as, as the rules write them (`crates/mission/src/soldier/field.rs`): what their traits,
// drills and bionic limbs leave them with, and how this deployment has gone for them.
export interface FieldSoldier {
  readonly maxHp: number;
  readonly maxStamina: number;
  readonly bionicArm: boolean;
  /** Below 35% of their health. */
  readonly low: boolean;
  readonly damage: number;
  readonly healed: number;
  readonly downs: number;
  /** Second Wind: the seconds before it begins, and the health it has left to give. */
  readonly wind?: { readonly wait: number; readonly left: number };
  /** The nearest known rounds, for one who keeps count and is down to their last quarter: null where none is known. */
  readonly supply?: readonly [number, number] | null;
}
