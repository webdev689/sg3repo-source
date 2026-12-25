import type { RecruitFaction } from '../../../shared/crew/recruitRoster.ts';
import type { Starfarer } from '../../../shared/crew/starfarer.ts';
import type { ArmoryState, BladeState } from '../platform/armory.ts';
import type { FieldSoldier } from '../../../shared/fieldSoldier.ts';
import type { WeaponEffectSnapshot } from '../platform/weaponEffects.ts';
import type { BladeCut, FlickerState, Rank, SoldierState, Well } from '../rules/enemies.ts';
import type { IntroFile, MissionState, RackState, RescueState } from '../rules/mission.ts';
import type { ConquestState, HoldState, LandState, SortieState } from '../rules/operation.ts';
import type { Crater, HeavyGun, OrdealState, OrdnanceState } from '../rules/ordnance.ts';
import type { Company, SquadState } from '../rules/squad.ts';
import type { MotorState } from '../rules/vehicles.ts';
// The run's state as The Hollow Orbit's drawing reads it, by the names ChatGPT's `createRun` gives it (`logic.js`).
// The rules write it as JSON with exactly these names; the scene draws from that object. The particles `fx` are the
// one part the rules do not make: they send a burst, and the page makes its particles (`scene/burst.ts`).

import type { LootHaul } from '../platform/loot.ts';
import type { FieldUtility } from './arms/fieldUtility.ts';
import type { UtilityConfirmation } from './arms/utilityEffects.ts';
import type { MissionLoot } from './loot.ts';

/** The mission's steps, in the order a campaign meets them. */
export type Step =
  | 'title'
  | 'crossing'
  | 'account'
  | 'survey'
  | 'descent'
  | 'wake'
  | 'create'
  | 'eyes'
  | 'history'
  | 'radio'
  | 'search'
  | 'breach'
  | 'survivors'
  | 'throw'
  | 'inbound'
  | 'heavy'
  | 'vault'
  | 'awaken'
  | 'boss'
  | 'exit'
  | 'emerge'
  | 'pad'
  | 'siege'
  | 'strafe'
  | 'repair'
  | 'depart'
  | 'chase'
  | 'tank'
  | 'axis'
  | 'boarding'
  | 'commission'
  | 'foundries'
  | 'pledge'
  | 'meeting'
  | 'orbit'
  | 'operation';

/** A gun, by its key in the armoury. */
export type Gun = 'Crimson' | 'Jovian' | 'Saturnian' | 'Dorset' | HeavyGun;

/** What the hands are doing. */
export type Action = 'idle' | 'fire' | 'reload' | 'equip' | 'throw' | 'frag' | 'fill';

/** A hostile's kind; `fallen` is a lost team member's body, drawn but never spawned. */
export type Kind = 'skitter' | 'husk' | 'bulwark' | 'fallen' | 'soldier' | 'nest';

/** The player: where they stand and look, and their health and stamina. */
export interface Player {
  motion?: NonNullable<MissionState['p']['motion']>;
  x: number;
  z: number;
  /** The eye's height. */
  y: number;
  yaw: number;
  pitch: number;
  hp: number;
  /** The health bar's trail, easing toward `hp`. */
  lag: number;
  stam: number;
  vx: number;
  vz: number;
  /** The walk cycle's phase, radians. */
  bob: number;
  tired?: boolean;
}

/** A point on the floor. */
export interface Spot {
  x: number;
  z: number;
}

/** A Bulwark strike, locked where the player stood: its lanes, and when it was locked and lands. */
export interface Volley {
  tracks: [Spot, Spot][];
  phase: number;
  radius: number;
  power: number;
  start: number;
  finish: number;
}

/** A part's health before its last hit, and when that hit came, for the meter's trail. */
export interface Echo {
  was: number;
  born: number;
}

/** A hostile. `t` runs from minus its spawn delay: it is hidden while below zero. */
export interface Host extends SoldierState {
  bladeCut?: BladeCut;
  flicker?: FlickerState;
  kind: Kind;
  rank: Rank;
  x: number;
  z: number;
  id: number;
  t: number;
  appearance: number;
  lift?: number;
  /** Its pull up over something: how far through it is, 0 to 1, how high that is and which way it faces. */
  climb?: { at: number; rise: number; yaw: number };
  /** How far a mission's ground has taken its body, 0 to 1. */
  sunk?: number;
  readonly ordeal?: OrdealState;
  /** A real first-contact enemy, identified by the room until the opening approach ends. */
  contact?: 'scout' | 'vent' | 'rush';
  stumble?: number;
  hp: number;
  full: number;
  status: string;
  age: number;
  hurt: number;
  cool: number;
  /** The Bulwark's broken parts, a bit each. */
  mask: number;
  /** The Bulwark's three parts' health: two shoulders and the core. */
  parts: number[];
  round: number;
  wind: boolean;
  dealt: boolean;
  volley?: Volley | null;
  echo?: (Echo | null)[];
  shattered?: number;
  lastBreak?: number;
  downAt?: number;
  killAt?: number;
  /** The pod a hatchling rose from; null for every other hostile. */
  broodId?: number | null;
  /** The shoulder that broke first, 1 the right: it picks the death. */
  firstBreak?: number | null;
  /** The roar when the chest opens, while the recovery allows it. */
  rage?: { born: number; end: number } | null;
  /** Where each broken shoulder threw its shell. */
  wounds?: Wound[];
  /** The seep a broken shoulder bleeds, in flight. */
  drops?: Drop[];
}

/** A broken shoulder: which, where and facing which way it broke, and when. */
export interface Wound {
  j: number;
  x: number;
  y: number;
  z: number;
  yaw: number;
  born: number;
}

/** A drop of seep thrown from a broken shoulder. */
export interface Drop {
  x: number;
  y: number;
  z: number;
  vx: number;
  vy: number;
  vz: number;
  born: number;
  amber: boolean;
  flight?: number;
}

/** A brood pod: where it surfaces, where its root runs from, when it hatches, and how it ended. */
export interface Pod {
  id: number;
  x: number;
  z: number;
  fromX: number;
  fromZ: number;
  born: number;
  hatch: number;
  hatched: number | null;
  cancelled: number | null;
  shot: boolean;
}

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

/** A stain on the floor. */
export interface Mark {
  x: number;
  z: number;
  type: 'ichor' | 'fracture' | 'scorch' | 'seep';
  radius: number;
  level: number;
  seed: number;
  born: number;
}

/** A caption: who speaks, the line, and when it shows. `tag` is the lost team member whose tag plays it. */
export interface Note {
  script?: string;
  who: string;
  text: string;
  end: number;
  born: number;
  tag?: number;
}

/** The last shot: where it struck and with what. */
export interface Trace {
  x: number;
  y: number;
  z: number;
  born: number;
  beam: boolean;
  kind: Gun;
  impact: boolean;
  organic: boolean;
}

/** A Bulwark strike landing, and where its two middle claws struck the deck; `contactMask` skips a broken side. */
export interface Shock extends Volley {
  born: number;
  contactX: number;
  contactZ: number;
  contactMask: number;
  clawHits: [[number, number], [number, number]];
}

/** The Bulwark's rupture flash. `y` is its height. */
export interface Discharge {
  x: number;
  y?: number;
  z: number;
  born: number;
}

/** A frag's contact with the floor or a wall. */
export interface Impact {
  x: number;
  y: number;
  z: number;
  age: number;
  born: number;
  impulse: number;
}

/** A frag in flight, then bursting. */
export interface Frag {
  x: number;
  y: number;
  z: number;
  vx: number;
  vy: number;
  vz: number;
  readonly origin: readonly [number, number, number];
  yaw: number;
  pitch: number;
  age: number;
  born: number;
  readonly hits: readonly Impact[];
  ticks: number;
  out: boolean;
  seed: number;
}

/** The transmat beacon's flight: from the hand to where it lands. */
export interface Thrown {
  readonly origin: readonly [number, number, number];
  fromX: number;
  fromZ: number;
  x: number;
  z: number;
  yaw: number;
  pitch: number;
  reach: number;
}

export interface Site {
  x: number;
  z: number;
  radius: number;
  linked: boolean;
  alerted: boolean;
  progress: number;
}

/** The run, as the drawing reads it. */
export interface Run extends MotorState, OrdnanceState {
  rack?: RackState;
  land?: LandState;
  hold?: HoldState;
  sortie?: SortieState;
  conquest?: ConquestState<Host>;
  readonly worlds?: readonly string[];
  /** The soldiers of a mission, the player's own among them. */
  squad?: SquadState;
  /** Who is on each pad of a mission, by the places its rules give them. */
  readonly members?: readonly Starfarer[];
  /** Whose they are, on a mission more than one commander is on. */
  readonly company?: Company;
  /** Scoped to the controlled actor, independent of the roster and inspected stack. */
  readonly utility?: FieldUtility;
  readonly utilityConfirmation?: UtilityConfirmation;
  blade?: BladeState;
  armory?: ArmoryState;
  readonly soldier?: FieldSoldier;
  readonly well?: Well;
  rescue?: RescueState | null;
  readonly loot?: MissionLoot;
  step: Step;
  /** The mission's clock, seconds. */
  t: number;
  /** Seconds in this step. */
  furthestZ?: number;
  readonly bridge?: number;
  readonly fallAt?: number;
  scoutAge?: number;
  age: number;
  /** Seconds in this action. */
  act: number;
  action: Action;
  ammo: Partial<Record<Gun, number>>;
  gun: Gun | null;
  /** Optional readout from the equipped weapon on this tick. */
  weaponEffects?: WeaponEffectSnapshot;
  p: Player;
  host: Host[];
  /** Interleaved Fletcher rounds on the two rotary guns, null for an unmodified fire lane. */
  fletcher?: readonly (readonly [number, number] | null)[];
  /** The Bulwark's brood pods. */
  brood: Pod[];
  /** The particles, made by the page from the rules' bursts. */
  fx: Particle[];
  marks: Mark[];
  note: Note | null;
  trace?: Trace | null;
  shock: Shock | null;
  discharge: Discharge | null;
  shake: number;
  recoil: number;
  hit: number;
  hitKind: '' | 'hit' | 'kill' | 'guard';
  hurt: number;
  /** Recent injuries while the hurt effect is live. Bearings stay in world space as the camera turns. */
  incoming?: { born: number; bearing: number; loss: number }[];
  /** The bearing of the last hit, relative to the player's heading at impact. */
  from?: number;
  /** The vault gate's opening, 0 to 1. */
  door: number;
  /** When each store (by id) was used. */
  used: Record<number, number>;
  cover: {
    x: number;
    z: number;
    high: number;
    side: boolean;
    hp: number;
    at: number;
    dx: number;
    dz: number;
    scar: number;
  }[];
  craters: Crater[];
  support?: {
    selected: number;
    available: boolean[];
    cooldown: number[];
    strikes: number;
    flight: null | { slot: number; age: number; x: number; z: number; reach?: number };
    /** The landed supply crate; `near` once it is in the player's reach. */
    crate: null | { x: number; z: number; near: boolean };
    /** The others that lie there for the player, where more than one commander calls them. */
    crates?: readonly { readonly x: number; readonly z: number }[];
    target: null | { x: number; z: number; reach?: number };
    impact: null | { slot: 2 | 3 | 4; x: number; z: number; age: number };
  };
  ordnance: 'locked' | 'ready' | 'inbound' | 'spent';
  thrown: Thrown | null;
  frags: number;
  frag: Frag | null;
  aim: number;
  walk: number;
  sprint: boolean;
  /** When a trauma kit was last used, and what it gave. */
  repair: number;
  amount?: number;
  /** When the Bulwark's locked strike lands, for the HUD. */
  alarm: number;
  /** Where the player looked as the awaken film began. */
  entry?: { yaw: number; pitch: number } | null;
  wave: number;
  /** The room's two current objectives. Progress and patrol triggers come from the rules. */
  walls: {
    x: number;
    z: number;
    w: number;
    d: number;
    high: number;
    kind: 'hull' | 'frag' | 'mantle' | 'climb';
    readonly turbine?: boolean;
    broken: number;
  }[];
  /** Sealed pressure door and sloping deck strips, in the same coordinates as the walls. */
  contactClosed?: boolean;
  ramps: { x0: number; x1: number; z0: number; z1: number; y0: number; y1: number }[];
  sites: Site[];
  lastTag: number;
  kills: number;
  paused: boolean;
  dead: number;
}

/** A face as Crew draws it: each an index into its options. */
export interface Look {
  face: number;
  skin: number;
  hair: number;
  beard: number;
  color: number;
  headset: number;
  outfit: number;
}

/** The player's file, as `newFile()` makes it. `practice`, `drill` and `steel` live only in memory. */
export interface Profile {
  intro?: IntroFile;
  rescueDone?: true;
  /** Points on the deployed soldier’s service record. Legacy recruits start at zero. */
  readonly soldierServicePoints?: number;
  readonly haul?: LootHaul;
  /** Who the player is on a mission. */
  readonly pilot?: Starfarer;
  version: 3;
  seenVault: boolean;
  /** The recovered tags, a bit each. */
  tags: number;
  alias: string;
  look: Look;
  /** The title they chose, by its number in `shared/crew/commanderCareer.ts`; none is left out. */
  title?: number;
  origin: number;
  path: number;
  starter: Gun | '';
  pledge: RecruitFaction | null;
  planet: string;
  save: Step;
  cleared: boolean;
  vaultFrags?: number;
  boostPack?: boolean;
  practice?: boolean;
  drill?: boolean;
  steel?: boolean;
}

/** The player's settings: reduced motion, aim assist, reduced damage, the volume and the look speed. */
export interface Prefs {
  hitMarkers?: boolean;
  damageNumbers?: boolean;
  blood?: boolean;
  damageFlash?: number;
  largeCaptions?: boolean;
  shake?: number;
  steady: boolean;
  assist: boolean;
  story: boolean;
  volume: number;
  sens: number;
}
