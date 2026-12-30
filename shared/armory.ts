// The room owns these readings. The HUD, renderer and paused loadout all use the same projection.
import type { MeleeId } from './crew/melee.ts';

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

export const fieldSkins = ['dusk', 'glacier', 'solar'] as const;
export const movingSkins = ['nebula', 'faultline', 'undertow'] as const;
export type MovingSkin = (typeof movingSkins)[number];
export type WeaponSkin = (typeof fieldSkins)[number] | MovingSkin;
export function isMovingSkin(skin: unknown): skin is MovingSkin {
  return movingSkins.some((key) => key === skin);
}
export type Archetype = 'low' | 'medium' | 'high' | 'burst';

/** The names of a gun's shot and of its reload in the sound sheet: its art key's, but where a cadence that shares the
 *  key has a sound of its own (`Loadout::sounds` in `crates/mission/src/armory.rs` says the same). */
export function gunSounds({ foundry, variant, archetype = archetypeOf(variant) }: Omit<ArmoryChoice, 'sight'>) {
  const weapon = FOUNDRY_MODELS[foundry][Math.floor(variant / 2)];
  const shares = { high: [0, 7], burst: [2, 5, 9], low: [], medium: [] }[archetype] as readonly number[];
  const own = shares.includes(variant) && (archetype === 'high' ? 'High' : 'Burst');
  const fires = foundry === 'Crimson' ? variant >= 7 : foundry !== 'Dorset';
  const reloads = variant === 2 || variant === 7;
  return {
    fire: `fire${weapon}${(fires && own) || variant % 2}`,
    reload: `reload${weapon}${(reloads && own) || variant % 2}`,
  };
}

/** Percentage bonuses from the issued copy. Reload affects speed, spread and recoil reduce error. */
const limits = { damage: 70, rpm: 30, range: 50, reload: 60, mag: 80, capacity: 65, recoil: 40, spread: 40 };
export type WeaponTuning = Partial<Record<keyof typeof limits, number>>;
export function isWeaponTuning(value: unknown): value is WeaponTuning {
  return (
    !!value &&
    typeof value === 'object' &&
    !Array.isArray(value) &&
    Object.entries(value).every(
      ([key, n]) =>
        Object.hasOwn(limits, key) && Number.isInteger(n) && n >= 0 && n <= limits[key as keyof typeof limits],
    )
  );
}

/** R5 variants remain the art and sound keys. Rows are grouped by model in inventory order.
 * Variant, cadence, damage, sustained rpm, effective metres, reload seconds, magazine, total rounds.
 * The mission tests compare all fifteen rows with the firing rules. */
const frames = [
  [0, 'medium', 14, 540, 26, 1.5, 30, 400],
  [0, 'high', 10, 780, 18, 1.5, 36, 600],
  [1, 'burst', 20, 350, 35, 1.52, 24, 300],
  [3, 'high', 12, 750, 20, 2.4, 48, 500],
  [2, 'medium', 30, 240, 40, 1.8, 24, 200],
  [2, 'burst', 25, 330, 34, 2, 30, 250],
  [4, 'low', 120, 60, 90, 1.5, 4, 50],
  [5, 'medium', 75, 96, 55, 2, 10, 80],
  [5, 'burst', 48, 138, 60, 2, 12, 100],
  [6, 'low', 100, 78, 34, 1.5, 5, 60],
  [7, 'medium', 60, 150, 12, 1.8, 8, 100],
  [7, 'high', 38, 228, 10, 2, 12, 150],
  [8, 'low', 75, 100, 31, 1.8, 6, 80],
  [9, 'high', 50, 150, 22, 1.5, 9, 120],
  [9, 'burst', 28, 270, 21, 1.5, 12, 150],
] as const;
const legacy = ['high', 'burst', 'medium', 'high', 'low', 'medium', 'low', 'medium', 'low', 'high'] as const;
const names = { low: 'Low fire rate', medium: 'Medium fire rate', high: 'High fire rate', burst: 'Burst' };
export const archetypeName = (id: Archetype): string => names[id];

/** A serial predating archetypes keeps its exact R5 stats and cadence. */
export function archetypeOf(variant: number): Archetype {
  const id = legacy[variant];
  if (!id) throw new RangeError('Unknown weapon variant');
  return id;
}

function family(variant: number) {
  if (!Number.isInteger(variant) || !legacy[variant]) throw new RangeError('Unknown weapon variant');
  const start = Math.floor(variant / 2) * 3;
  return frames.slice(start, start + 3);
}

export function archetypesFor(variant: number): readonly Archetype[] {
  return family(variant).map(([, id]) => id);
}

/** Resolve a cadence within the same model, keeping both variants of older saves valid. */
function frameFor(variant: number, id: Archetype) {
  const frame = family(variant).find(([, cadence]) => cadence === id);
  if (!frame) throw new RangeError('Unsupported weapon archetype');
  return frame;
}

export const variantFor = (variant: number, id: Archetype): number => frameFor(variant, id)[0];

export function weaponStats(variant: number, archetype = archetypeOf(variant), tuning: WeaponTuning = {}) {
  if (!isWeaponTuning(tuning)) throw new RangeError('Invalid weapon tuning');
  const [, , damage, rpm, range, reload, mag, capacity] = frameFor(variant, archetype);
  const increase = (base: number, bonus = 0) => (base * (100 + bonus)) / 100;
  return {
    damage: increase(damage, tuning.damage),
    rpm: increase(rpm, tuning.rpm),
    range: increase(range, tuning.range),
    reload: reload / (1 + (tuning.reload ?? 0) / 100),
    mag: Math.round(increase(mag, tuning.mag)),
    capacity: Math.round(increase(capacity, tuning.capacity)),
  };
}

export interface ArmoryChoice {
  readonly foundry: Foundry;
  readonly variant: number;
  readonly sight: number;
  readonly archetype?: Archetype;
  readonly tuning?: WeaponTuning;
  readonly skin?: WeaponSkin;
  /** Visual mounts from the issued serial. The tuning numbers also include legacy upgrades. */
  readonly under?: 'grip' | 'laser';
  readonly feed?: 'extended' | 'light';
  /** The active perks of a crew's own gun. */
  readonly perks?: readonly string[];
}

export interface ArmoryState extends ArmoryChoice {
  /** True when the selected conventional firearm occupies the secondary slot. */
  readonly secondaryActive?: boolean;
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
  readonly melee?: MeleeId;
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
