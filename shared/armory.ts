// The room owns these readings. The HUD, renderer and paused loadout all use the same projection.
export type Foundry = 'Crimson' | 'Jovian' | 'Saturnian' | 'Dorset';

/** Each foundry's faction, as players read its name. */
export const FACTION_NAMES = {
  Crimson: 'Crimson Foundry',
  Jovian: 'Jovian Syndicate',
  Saturnian: 'Saturnian Collective',
  Dorset: 'Dorset Consortium',
} as const satisfies Record<Foundry, string>;

/** Each foundry's five models, as its R5 catalog names them, two variants of each. */
export const FOUNDRY_MODELS = {
  Crimson: ['Claret', 'Sanguine', 'Rouge', 'Insurgent', 'Carmine'],
  Jovian: ['Horizon', 'Firmament', 'Oracle', 'Warden', 'Undertow'],
  Saturnian: ['Furrow', 'Thresher', 'Solstice', 'Sickle', 'Equinox'],
  Dorset: ['Sentry', 'Barrage', 'Longwatch', 'Breacher', 'Marshal'],
} as const satisfies Record<Foundry, readonly string[]>;

export interface ArmoryChoice {
  readonly foundry: Foundry;
  readonly variant: number;
  readonly sight: number;
  /** The active perks of a crew's own gun. */
  readonly perks?: readonly string[];
}

export interface ArmoryState extends ArmoryChoice {
  readonly weapon: string;
  readonly mag: number;
  readonly interval: number;
  readonly reload: number;
  readonly commit: number;
  readonly rounds: number;
  readonly loadedRounds: number;
  readonly reserve: number;
  readonly heat: number;
  readonly pressure: number;
  readonly damage: number;
  readonly rpm: number;
  readonly range: number;
  readonly capacity: number;
  /** Seconds since the most recent shot. Negative before the first shot. */
  readonly shot: number;
  readonly queue?: number;
  /** Shots of a Saturnian's buildup, the enemy it is on, and when it fades. */
  readonly resonance?: number;
  readonly target?: number;
  readonly until?: number;
  /** What each of its perks has going. */
  readonly edge?: WeaponEdge;
}

/** Seconds since, or until, unless said. */
export interface WeaponEdge {
  /** Weak points hit in a row, and Cold Blooded's stacks. */
  readonly precise: number;
  readonly stacks: number;
  readonly killed?: number;
  readonly chain: readonly number[];
  readonly ready: number;
  readonly medic: number;
  /** The share of its own rate it fires at. */
  readonly rate: number;
}

export interface BladeState {
  readonly drawn: boolean;
  /** Fixed 60 Hz ticks toward low guard (0 to 12). Omitted at rest. */
  readonly lower?: number;
  readonly action:
    'idle' | 'draw' | 'sheathe' | 'quick' | 'light1' | 'light2' | 'light3' | 'heavy' | 'sprint' | 'aerial';
  readonly p: number;
  readonly linkIn: boolean;
  readonly linkOut: boolean;
  readonly connected: boolean;
  readonly ready: boolean;
  readonly settle?: 'light1' | 'light2';
  readonly settleMs?: number;
  readonly impactMs?: number;
}
