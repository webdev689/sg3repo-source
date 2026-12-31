// The enemies of a mission's state, as the rules write each one (`rules/mission.ts` holds the rest of the state).

import type { AttackName } from '../../../shared/attackNames.ts';
import type { OrdealState } from './ordnance.ts';
export type { AttackName } from '../../../shared/attackNames.ts';

export type BladeCut = 'left' | 'right' | 'rise' | 'plunge';

export interface Assault {
  move: AttackName;
  victim: number;
  triggeredAt?: number;
  born: number; // run.t timestamp
  age: number; // seconds since start
  wind: number; // windup seconds until active
  active: number; // active duration in seconds
  end: number; // total duration seconds including recovery
  beat: number; // resolved strikes so far 0..n
  hits: number; // number of scheduled strikes
  hit: boolean; // last strike connected
  held: boolean; // victim restrained
  origin: [number, number, number]; // xyz at start on ground
  target: [number, number, number]; // xyz locked target on ground
  path: [number, number, number]; // xyz planned attacker travel destination on ground
  radius: number; // ground area or line halfwidth
  lanes: [number, number, number][]; // xyz secondary endpoints, e.g. scatter, sweep
}

/** A point on the floor. */
export interface Spot {
  readonly x: number;
  readonly z: number;
}

/** The Bulwark's volley: its tracks, each from and to, its phase, reach, power and clock. */
export interface Volley {
  readonly tracks: readonly (readonly [Spot, Spot])[];
  readonly phase: number;
  readonly radius: number;
  readonly power: number;
  readonly start: number;
  readonly finish: number;
}

/** The gravity well Red Planet opened, by the run's clock. It lies on the floor at `y`. */
export interface Well {
  readonly x: number;
  readonly y: number;
  readonly z: number;
  readonly born: number;
  readonly until: number;
  readonly radius: number;
}

/** How strong an enemy is, weakest first (`crates/mission/src/rank.rs`). */
export type Rank = 'lesser' | 'minor' | 'major' | 'elite' | 'miniboss' | 'boss';
/** Whose soldier he is. */
export type Army = 'Crimson' | 'Jovian' | 'Saturnian' | 'Dorset';

/** The soldiers any faction fields: a carbine, a heavy carbine, a marksman's rifle. */
export type SoldierClass = 'light' | 'heavy' | 'scout';

/** The relay encounter adds these to the actor, without expanding the wreck roster. */
export interface SoldierState {
  /** Ballistics from the simulation. Never re-aim a fired round to follow the camera. */
  rifle?: {
    class: SoldierClass;
    /** Live Conquest armory timing. Other troops follow the original class sheet. */
    drill?: { variant: number; interval: number; spread: number; burst: number; reload: number };
    /** Whose armour, helmets and gun he wears. */
    faction: Army;
    /** A stolen weapon has a foundry even when its owner has no allegiance. */
    straggler?: boolean;
    /** The Honorblade is out, from the first frame of its warning. */
    blade: boolean;
    /** How far the warning before a shot has run, 0 to 1. */
    charge: number;
    /** The warning's line has stopped following the player. */
    locked: boolean;
    aim: [number, number, number];
    tracer: [number, number, number];
    /** Conquest rounds keep the actual origin for 250 ms. Only a solid contact or a hit marks the end. */
    launch?: [number, number, number];
    impact?: 'body' | 'surface';
    fired: number | null;
    reloading: boolean;
    suppressed: number;
    facing: number;
    heading?: number;
    step?: number;
    burst?: number;
    rounds?: number;
  };
  fall?:
    | 'chest'
    | 'gut'
    | 'back'
    | 'neck'
    | 'head'
    | 'arm'
    | 'elbow'
    | 'leg'
    | 'knee'
    | 'cross'
    | 'blast'
    | 'gib'
    | 'reach'
    | 'crawl'
    | 'clutch'
    | 'sky';
  /** Which of a quick fall's three takes he plays, and whether it is turned left for right. */
  take?: number;
  mirror?: boolean;
  limp?: boolean;
  /** His hands are on one of the squad, in a fight for posts, to bring them back. */
  tends?: boolean;
  finishSide?: -1 | 1;
  finishAt?: number;
  finishZone?: 'head' | 'chest' | 'gut' | 'arm' | 'leg' | 'blast';
  downYaw?: number | null;
}

// The room clips both the tell and the live beam. Coordinates are world points, including deck height.
export interface FlickerState {
  state: 'listen' | 'idle' | 'walk' | 'charge' | 'fire' | 'shift' | 'recover' | 'stun' | 'death';
  tick: number;
  ready?: number;
  yaw: number;
  locked: boolean;
  demo: boolean;
  invulnerable: boolean;
  burst: boolean;
  backing: boolean;
  ray?: [number, number, number];
  shift?: { from: [number, number, number]; to: [number, number, number] };
}

/** A winged Lattice strain. Both the flight path and the committed bolt belong to the room. */
export interface ShrikeState {
  readonly morph: 0 | 1 | 2;
  readonly phase: 'cruise' | 'charge' | 'fire' | 'recover' | 'stun' | 'death';
  /** Through this phase, 0 to 1. A death reaches 1 on ground contact. */
  readonly progress: number;
  /** World bearing. Zero faces +Z. */
  readonly yaw: number;
  readonly aim: readonly [number, number, number];
}

/** A Bulwark's broken shoulder: which, 1 the right, where and facing which way it broke, and when. */
export interface Wound extends Spot {
  readonly j: number;
  readonly y: number;
  readonly yaw: number;
  readonly born: number;
}

/** A drop of seep thrown from a broken shoulder, and the seconds until it lands. */
export interface Drop extends Spot {
  readonly y: number;
  readonly vx: number;
  readonly vy: number;
  readonly vz: number;
  readonly born: number;
  readonly amber: boolean;
  readonly flight: number;
}

export type GuardianStrain = 'cinder' | 'crystal' | 'hollow';
export type BossForm = 'bulwark' | 'ravager' | 'amalgamation' | 'tyrant';

/** An enemy, as logic.js keeps it. `t` runs from minus its spawn delay: it is hidden while below zero. */
export interface MissionEnemy extends SoldierState {
  readonly assault?: Assault;
  readonly limbs?: number;
  readonly guardedUntil?: number;
  readonly ralliedUntil?: number;
  /** Missing on the original Bulwark and older captures. */
  readonly form?: BossForm;
  readonly strain?: GuardianStrain;
  readonly territory?: Spot & { readonly radius: number };
  readonly tether?: Spot & {
    readonly fromX: number;
    readonly fromZ: number;
    readonly feeding: boolean;
    readonly clock: number;
  };
  readonly pursuit?: 'sleep' | 'rise' | 'drop' | 'order' | 'stalk' | 'search' | 'wait' | 'hunt' | 'retreat';
  /** The vent above the landing, and the last live Amalgamation root. */
  readonly vent?: number;
  readonly graft?: Spot;
  /** Live feet traps and the fixed origin of a closing service hatch. */
  readonly roots?: readonly (Spot & { readonly radius: number })[];
  readonly hatch?: Spot;
  /** World-facing expedition rig. Zero is +Z. Travel is local to the facing. */
  readonly bearing?: number;
  readonly travel?: number;
  /** Walking distance in metres normalized to a forward step. */
  readonly stride?: number;
  readonly bladeCut?: BladeCut;
  readonly flicker?: FlickerState;
  readonly shrike?: ShrikeState;
  readonly kind: 'skitter' | 'husk' | 'bulwark' | 'soldier' | 'nest';
  readonly rank: Rank;
  readonly x: number;
  readonly z: number;
  readonly id: number;
  readonly t: number;
  readonly appearance: number;
  readonly lift?: number;
  /** Its pull up over something: how far through it is, 0 to 1, how high that is and which way it faces. */
  readonly climb?: { readonly at: number; readonly rise: number; readonly yaw: number };
  /** How far a mission's ground has taken its body, 0 to 1. */
  readonly sunk?: number;
  /** What a strike did to it. */
  readonly ordeal?: OrdealState;
  /** A real first-contact enemy, identified by the room until the opening approach ends. */
  readonly contact?: 'scout' | 'vent' | 'rush';
  readonly stumble?: number;
  readonly hp: number;
  readonly full: number;
  readonly status: 'walk' | 'idle' | 'attack' | 'death';
  readonly age: number;
  readonly hurt: number;
  readonly cool: number;
  /** The Bulwark's broken parts, a bit each. */
  readonly mask: number;
  /** The Bulwark's three parts' health: two shoulders and the core. */
  readonly parts: readonly [number, number, number];
  readonly wind: boolean;
  readonly dealt: boolean;
  readonly volley: Volley | null;
  /** Each part's health before its last hit, and when that hit came, for the meter's trail. */
  readonly echo: readonly ({ readonly was: number; readonly born: number } | null)[] | null;
  readonly shattered: number | null;
  readonly downAt: number | null;
  /** The pod a hatchling rose from; null for every other enemy. */
  readonly broodId: number | null;
  /** The shoulder that broke first, 1 the right: it picks the death. */
  readonly firstBreak: number | null;
  /** The roar when the chest opens, while the recovery allows it. */
  readonly rage: { readonly born: number; readonly end: number } | null;
  /** Where each broken shoulder threw its shell. */
  readonly wounds: readonly Wound[];
  /** The seep a broken shoulder bleeds, in flight. */
  readonly drops: readonly Drop[];
}
