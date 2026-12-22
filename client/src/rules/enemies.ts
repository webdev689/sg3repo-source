// The enemies of a mission's state, as the rules write each one (`rules/mission.ts` holds the rest of the state).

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

/** The relay encounter adds these to the actor, without expanding the wreck roster. */
export interface SoldierState {
  /** Ballistics from the simulation. Never re-aim a fired round to follow the camera. */
  rifle?: {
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
  limp?: boolean;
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
  readonly kind: 'skitter' | 'husk' | 'bulwark' | 'soldier';
  readonly x: number;
  readonly z: number;
  readonly id: number;
  readonly t: number;
  readonly appearance: number;
  readonly lift?: number;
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
