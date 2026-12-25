// The enemies of a mission's state, as the rules write each one (`rules/mission.ts` holds the rest of the state).

import type { OrdealState } from './ordnance.ts';

export type BladeCut = 'left' | 'right' | 'rise' | 'plunge';

/** A point on the floor. */
interface Spot {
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

/** The gravity well Red Planet opened, by the run's clock. */
export interface Well {
  readonly x: number;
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
    /** Whose armour, helmets and gun he wears. */
    faction: Army;
    /** The Honorblade is out, from the first frame of its warning. */
    blade: boolean;
    /** How far the warning before a shot has run, 0 to 1. */
    charge: number;
    /** The warning's line has stopped following the player. */
    locked: boolean;
    aim: [number, number, number];
    tracer: [number, number, number];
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

/** An enemy, as logic.js keeps it. */
export interface MissionEnemy extends SoldierState {
  readonly bladeCut?: BladeCut;
  readonly flicker?: FlickerState;
  readonly wounds?: readonly { readonly born: number; readonly j: number }[];
  readonly kind: 'skitter' | 'husk' | 'bulwark' | 'soldier' | 'nest';
  readonly rank: Rank;
  readonly x: number;
  readonly z: number;
  readonly id: number;
  readonly t: number;
  readonly appearance: number;
  readonly lift?: number;
  /** How far a mission's ground has taken its body, 0 to 1. */
  readonly sunk?: number;
  /** What a strike did to it. */
  readonly ordeal?: OrdealState;
  readonly contact?: 'scout' | 'vent' | 'rush';
  readonly stumble?: number;
  readonly hp: number;
  readonly full: number;
  readonly status: 'walk' | 'idle' | 'attack' | 'death';
  readonly age: number;
  readonly hurt: number;
  readonly cool: number;
  readonly mask: number;
  readonly parts: readonly [number, number, number];
  readonly round: number;
  readonly wind: boolean;
  readonly dealt: boolean;
  readonly volley: Volley | null;
  readonly echo: readonly ({ readonly was: number; readonly born: number } | null)[] | null;
  readonly shattered: number | null;
  readonly lastBreak: number | null;
  readonly downAt: number | null;
  readonly killAt: number | null;
}
