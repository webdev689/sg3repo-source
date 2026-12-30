// What each of a commander's soldiers goes down with on every mission, and what of it was bought, once and for good.
import type { PersonalMarket } from './recruitRoster.ts';

/** 0 Common, 1 Uncommon, 2 Rare. */
export type SupplyTier = 0 | 1 | 2;
export const isSupplyTier = (value: unknown): value is SupplyTier => value === 0 || value === 1 || value === 2;

/** As the rules read it of a commander's file (`Supplies`, crates/mission/src/haul.rs). */
export interface Supplies {
  /** The bigger pouch, for four Frags in place of two. */
  readonly pouch: boolean;
  readonly sling?: true;
  readonly case?: true;
  /** The best grade of Medpatch bought: 0 for the Common they start with, 1 Uncommon, 2 Rare. */
  readonly patch: SupplyTier;
  /** The best grade bought of each, for any of the crew to throw. */
  readonly inferno?: SupplyTier;
  readonly vortex?: SupplyTier;
}

export const suppliesOf = (market?: Partial<PersonalMarket>): Supplies => ({
  pouch: market?.pouch ?? false,
  patch: market?.patch ?? 0,
  ...(market?.sling && { sling: true }),
  ...(market?.case && { case: true }),
  ...(market?.inferno !== undefined && { inferno: market.inferno }),
  ...(market?.vortex !== undefined && { vortex: market.vortex }),
});

/** How many grenades, of whichever kind they throw, and Medpatches one soldier goes down with. */
export const issueOf = (supplies: Supplies) => ({
  frags: (supplies.pouch ? 4 : 2) + Number(!!supplies.sling),
  patches: 3 + Number(!!supplies.case),
});

/** What a soldier's utility slot can hold, one of them at a time, by the name their file has it under. */
export const utilities = { medkit: 'Medical cartridge', repairTool: 'Repair Tool', none: 'No utility' } as const;
export type Utility = Exclude<keyof typeof utilities, 'none'>;
export const isUtility = (value: unknown): value is Utility =>
  typeof value === 'string' && value !== 'none' && Object.hasOwn(utilities, value);
export const issueUtilities = Object.keys(utilities).filter(isUtility);
/** Only an explicit vacancy suppresses standard issue. Old saves may have a missing or blank label. */
export const utilityOf = ({ utility }: { readonly utility: string }): Utility | 'none' =>
  utility === utilities.none ? 'none' : (issueUtilities.find((key) => utilities[key] === utility) ?? 'medkit');

/** What a soldier's throwing slot can hold, one kind at a time, by the name their file has it under. */
export const throwables = { frag: 'Frag', inferno: 'Inferno', vortex: 'Vortex' } as const;
export type Throwable = keyof typeof throwables;
export type Grenade = Exclude<Throwable, 'frag'>;
export const isThrowable = (value: unknown): value is Throwable =>
  typeof value === 'string' && Object.hasOwn(throwables, value);
/** The kind and the grade a recruit came with, which is theirs for as long as they serve. */
export interface Brought {
  readonly kind: Grenade;
  readonly tier: SupplyTier;
}
interface Thrower {
  readonly throwable: string;
  readonly brought?: Brought;
}
/** What is in it. Frags are everyone's who was given nothing else. */
export const throwableOf = ({ throwable }: Pick<Thrower, 'throwable'>): Throwable =>
  throwable === throwables.inferno ? 'inferno' : throwable === throwables.vortex ? 'vortex' : 'frag';

/** The grade of `kind` that `person` can be given: the better of what the crew bought and what they brought. */
export function gradeOf(person: Thrower, supplies: Supplies, kind: Throwable): SupplyTier | undefined {
  if (kind === 'frag') return 0;
  const own = person.brought?.kind === kind ? person.brought.tier : undefined;
  const bought = supplies[kind];
  return own !== undefined && own > (bought ?? -1) ? own : bought;
}
/** What `person` goes down throwing, as the rules have it (`issued_grenade`, crates/mission/src/utilities.rs). */
export function issuedThrow(person: Thrower, supplies: Supplies): { kind: Throwable; tier: SupplyTier } {
  const kind = throwableOf(person);
  const tier = gradeOf(person, supplies, kind);
  return tier === undefined ? { kind: 'frag', tier: 0 } : { kind, tier };
}
