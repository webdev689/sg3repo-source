// The run as The Hollow Orbit's drawing reads it, by the names ChatGPT's `createRun` gives it (`logic.js`): the state
// the rules write (`rules/mission.ts`), and what the page adds to it. The names the scene modules read its parts by are
// here too.
import type { LootStatus } from './findSource.ts';
import type { Starfarer } from '../../../shared/crew/starfarer.ts';
import type { Prefs as PagePrefs } from '../platform/messages.ts';
import type { WeaponEffectSnapshot } from '../platform/weaponEffects.ts';
import type { MissionEnemy } from '../rules/enemies.ts';
import type { Performed } from './dialogue.ts';
import type { MissionFile, MissionState } from '../rules/mission.ts';
import type { Company } from '../rules/squad.ts';
import type { FieldUtility } from './arms/fieldUtility.ts';

export type { Spot, Volley } from '../rules/enemies.ts';
export type { Gun, Pod, Step } from '../rules/mission.ts';

/** Nothing that draws writes to a run. Its first fields are open so that a test can set the scene it asks about. */
type Open<T> = { -readonly [K in keyof T]: T[K] };

/** A hostile's kind; `fallen` is a lost team member's body, drawn but never spawned. */
export type Kind = MissionEnemy['kind'] | 'fallen';
export type Host = Open<MissionEnemy>;
/** The player: where they stand and look, and their health and stamina. */
export type Player = Open<MissionState['p']>;
export type Mark = MissionState['marks'][number];
export type Site = MissionState['sites'][number];
/** The last shot: where it struck and with what. */
export type Trace = NonNullable<MissionState['trace']>;
/** The transmat beacon's flight: from the hand to where it lands. */
export type Thrown = NonNullable<MissionState['thrown']>;
export type Shock = NonNullable<MissionState['shock']>;
export type Profile = MissionFile;
/** A face as Crew draws it: each an index into its options. */
export type Look = MissionFile['look'];
export type Prefs = Open<PagePrefs>;

/** A particle: shot from a point at a velocity when `born`, falling, for `life` seconds. */
export interface Particle {
  x: number;
  y: number;
  z: number;
  vx: number;
  vy: number;
  vz: number;
  born: number;
  life: number;
  color: string;
  size: number;
}

export interface Run extends Omit<Open<MissionState>, 'dead' | 'note' | 'host' | 'p' | 'utility'> {
  p: Player;
  host: readonly Host[];
  /** 1 once the player is down. */
  dead: number;
  /** A caption: who speaks, the line, and when it shows. `script` is how the page's own dialogue is performed. */
  note: Performed | null;
  /** The particles: the rules send a burst, and the page makes them of it (`scene/burst.ts`). */
  fx: Particle[];
  /** Who is on each pad of a mission, by the places its rules give them. */
  readonly members?: readonly Starfarer[];
  /** Whose they are, on a mission more than one commander is on. */
  readonly company?: Company;
  /** The controlled soldier’s slot, including the carry animation. */
  readonly utility?: FieldUtility;
  /** Optional readout from the equipped weapon on this tick. */
  weaponEffects?: WeaponEffectSnapshot;
  readonly lootStatus?: LootStatus;
}
