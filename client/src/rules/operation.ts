// What a mission other than the opening keeps of its own, as the rules write it: the place it holds
// (`crates/mission/src/hold.rs`), and its ground.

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
  readonly exit: {
    readonly x: number;
    readonly z: number;
    readonly radius: number;
    readonly phase: 'locked' | 'ready' | 'arriving' | 'closing' | 'gone';
    /** Seconds left of its arrival or its stay, and the whole of either. */
    readonly clock: number;
    readonly span: number;
  };
  readonly waves: number;
  /** What use does where the player stands: how long it has been held, and how long it takes. */
  readonly use: { readonly does: 'open' | 'shut' | 'call'; readonly held: number; readonly seconds: number } | null;
  /** How it ended: out, finished but left behind, the machine lost, or the player down. */
  readonly outcome: 'out' | 'left' | 'lost' | 'down' | null;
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
