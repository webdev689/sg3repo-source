// What the rules tell of a mission the player goes down to (`operation.rs`): a place to hold or open country, the way
// out of either, and what its ground has lost.
import type { Find } from '../../../shared/missionPay.ts';

/** A gate of a place held: where it is, the way out through it, and its bars. The times are the hold's own clock. */
export interface HoldGate {
  readonly x: number;
  readonly z: number;
  readonly outX: number;
  readonly outZ: number;
  readonly inner: boolean;
  readonly bars: 'open' | 'shut' | 'broken';
  readonly hp: number;
  readonly full: number;
  readonly struck: number | null;
  /** When a wave was last called at it. */
  readonly called: number | null;
}

/** The transmat pad out of a mission, and the ring it takes the squad from. */
export interface WayOut {
  readonly x: number;
  readonly z: number;
  readonly radius: number;
  readonly phase: 'locked' | 'ready' | 'arriving' | 'closing' | 'gone';
  /** Seconds left of its arrival or its stay, and the whole of either. */
  readonly clock: number;
  readonly span: number;
}

/** Something on a mission's ground for the squad to take home, and when one of them took it. */
export type FoundThing = Find & { readonly taken: number | null };

/** A mission to hold a place (`hold.rs`), while the run is on one. */
export interface HoldState {
  readonly phase: 'ready' | 'held' | 'done';
  /** Seconds into the mission, left of its phase, and the whole of that phase. */
  readonly t: number;
  readonly clock: number;
  readonly span: number;
  readonly core: {
    readonly x: number;
    readonly z: number;
    readonly hp: number;
    readonly full: number;
    readonly struck: number | null;
  };
  readonly gates: readonly HoldGate[];
  readonly finds: readonly FoundThing[];
  readonly exit: WayOut;
  readonly waves: number;
  /** What use does where the player stands: how long it has been held, and how long it takes. */
  readonly use: {
    readonly does: 'open' | 'shut' | 'take' | 'call';
    readonly held: number;
    readonly seconds: number;
  } | null;
  /** How it ended: out, finished but left behind, the machine lost, or the player down. */
  readonly outcome: Ending | null;
}
export type Ending = 'out' | 'left' | 'lost' | 'down';

interface Point {
  readonly x: number;
  readonly z: number;
}
/** A job of an open mission. A machine has seconds left of the whole of its run, and runs with a soldier within
 *  `beside` metres of it. */
export type SortieJob = Point & { readonly state: 'open' | 'running' | 'done' } & (
    | { readonly task: 'machine'; readonly left: number; readonly span: number; readonly beside: number }
    | { readonly task: 'nest'; readonly camp: number }
    | {
        readonly task: 'carry';
        readonly to: Point;
        /** Where it was last on the ground. */
        readonly cell: Point;
        /** Whether the player has it. */
        readonly held: boolean;
        /** The pad of the other commander's soldier who has it. */
        readonly by?: number;
      }
  );
/** A place the enemy holds: a post is only guards, and a camp has nests. */
export interface SortieCamp extends Point {
  readonly size: 'post' | 'light' | 'medium' | 'heavy';
  readonly radius: number;
  readonly guards: number;
  /** Whether it is in the run, as it is with a soldier near. */
  readonly awake: boolean;
  /** When it fell. */
  readonly cleared: number | null;
  readonly nests: readonly (Point & { readonly left: number })[];
}
/** A mission over open country (`sortie.rs`), while the run is on one. */
export interface SortieState {
  readonly t: number;
  /** 0 for Easy to 4 for Grim. */
  readonly level: number;
  readonly jobs: readonly SortieJob[];
  readonly camps: readonly SortieCamp[];
  readonly caches: readonly (Point & { readonly opened: number | null })[];
  readonly finds: readonly FoundThing[];
  readonly exit: WayOut;
  /** Whether anything is after the soldier. */
  readonly hunted: boolean;
  /** The one that calls for more, by its place in `host`'s ids, and the seconds until it is heard. */
  readonly call: { readonly id: number; readonly left: number; readonly span: number } | null;
  /** The ground open under those it called: the seconds until it is, below nought those since, how many are still down
   *  there, and every place they come up. */
  readonly breach: {
    readonly left: number;
    readonly span: number;
    readonly below: number;
    readonly mouths: readonly Point[];
  } | null;
  readonly use: {
    readonly does: 'start' | 'lift' | 'load' | 'put' | 'open' | 'take' | 'call';
    readonly held: number;
    readonly seconds: number;
  } | null;
  readonly outcome: Ending | null;
}

/** What a mission's own ground has lost since the player landed on it: its broken solids, by their place in the bytes
 *  it was read from. */
export interface LandState {
  readonly print: number;
  readonly contact?: { readonly id: number; readonly x: number; readonly y: number; readonly z: number };
  readonly parts: readonly {
    readonly id: number;
    readonly hp: number;
    readonly at: number;
    readonly dx: number;
    readonly dz: number;
    readonly scar: number;
  }[];
}
