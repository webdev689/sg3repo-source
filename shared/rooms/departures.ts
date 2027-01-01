import { FACTION_NAMES, type Foundry } from '../armory.ts';
import { options, style, type Field, type Look } from '../crew/look.ts';
import { validSigil } from '../union/catalog.ts';
import type { Sigil } from '../union/types.ts';

/** A public notice requests company. Locking the actual mission remains a bridge action. */
export const modes = ['Operation', 'Defense', 'Expedition', 'Conquest'] as const;
export interface Departure {
  readonly name: string;
  readonly mode: number;
  readonly difficulty: number;
  readonly seats: number;
  readonly interested: boolean;
}
export interface Board {
  readonly notices: readonly Departure[];
  readonly volunteers: readonly string[];
  readonly canPost: boolean;
  readonly hardest: number;
}
export interface CommanderDisplay {
  readonly look?: Look;
  readonly alias: string;
  readonly foundry: Foundry | null;
  /** Empty when no public hull name is available. An unpainted vessel has livery -1. */
  readonly vessel: string;
  readonly modules: number;
  readonly livery: number;
  /** An independent commander has null. An unreadable membership is omitted. */
  readonly union?: {
    readonly name: string;
    readonly tag: string;
    readonly sigil: Sigil;
    readonly rank: string;
    readonly outfit: boolean;
    readonly insignia: boolean;
  } | null;
}

function affiliation(raw: CommanderDisplay['union']): CommanderDisplay['union'] {
  if (raw === null) return null;
  if (!raw || typeof raw !== 'object') return;
  const { name, tag, sigil, rank, outfit, insignia } = raw;
  if (
    typeof name !== 'string' ||
    !/^[A-Za-z][A-Za-z0-9 '-]{1,26}[A-Za-z0-9]$/.test(name) ||
    typeof tag !== 'string' ||
    !/^[A-Z]{4}$/.test(tag) ||
    !validSigil(sigil) ||
    !['Leader', 'Officer', 'Member'].includes(rank) ||
    typeof outfit !== 'boolean' ||
    typeof insignia !== 'boolean'
  )
    return;
  return { name, tag, sigil: { ...sigil }, rank, outfit, insignia };
}

/** A save and a network reply both pass through the same public field list.
 * Never fill in a missing portrait with another commander or a default recruit. */
export function commanderDisplay(value: unknown): CommanderDisplay | undefined {
  if (!value || typeof value !== 'object') return;
  const { alias, foundry, vessel, modules, livery, look } = value as CommanderDisplay;
  if (
    typeof alias !== 'string' ||
    !/^[A-Za-z0-9_-]{3,18}$/.test(alias) ||
    (foundry !== null && (typeof foundry !== 'string' || !Object.hasOwn(FACTION_NAMES, foundry)))
  )
    return;
  // Match profile.rs and refit.rs. A broken hull must not hide a valid portrait.
  const fitted =
    typeof vessel === 'string' &&
    /^[A-Za-z0-9][A-Za-z0-9 '-]{1,18}[A-Za-z0-9]$/.test(vessel) &&
    !vessel.includes('  ') &&
    Number.isInteger(modules) &&
    modules >= 0 &&
    modules <= 63 &&
    Number.isInteger(livery) &&
    livery >= -1 &&
    livery < 48;
  const dressed =
    look &&
    typeof look === 'object' &&
    !Array.isArray(look) &&
    (Object.keys(options) as Field[]).every(
      (key) => Number.isInteger(look[key]) && look[key] >= 0 && look[key] < options[key].length,
    );
  const union = affiliation((value as CommanderDisplay).union);
  return {
    alias,
    foundry,
    ...(fitted ? { vessel, modules, livery } : { vessel: '', modules: 0, livery: -1 }),
    ...(dressed && { look: style(look) }),
    ...(union !== undefined && { union }),
  };
}

interface ServiceIdentity {
  readonly name: string;
  readonly faction: string;
  readonly commander?: CommanderDisplay;
}
interface ServiceRecord extends ServiceIdentity {
  readonly recordUnavailable?: false;
  readonly missions: number;
  readonly wins: number;
  readonly kills: number;
  readonly rescues: number;
  readonly kit?: {
    readonly weapon: string;
    readonly rarity: string;
    readonly utility: string;
    readonly throwable: string;
  };
}

/** A present commander may have no readable crew file yet. Avoid reporting an invented tally. */
export type PublicService =
  | ServiceRecord
  | (ServiceIdentity & {
      readonly commander: CommanderDisplay;
      readonly recordUnavailable: true;
      readonly missions?: never;
      readonly wins?: never;
      readonly kills?: never;
      readonly rescues?: never;
      readonly kit?: never;
    });
