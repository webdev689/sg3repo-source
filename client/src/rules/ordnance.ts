// What the rules write of the ordnance a commander calls: the four pieces brought, the strikes at work, what burns,
// what a body went through, and each thing that happened, in the order it did.

/** Three numbers of the world: metres, or a direction. */
export type Triple = readonly [number, number, number];

/** A piece the commander brought, and when it can be called again: `left` is how many times it still can be, `away`
 *  that its jet is gone to rearm. */
export interface BroughtPiece {
  readonly slot: number;
  readonly id: string;
  readonly ready: boolean;
  readonly wait: number;
  readonly left?: number;
  readonly away?: boolean;
}

/** The Fletcher on its gun run: where it is, the ways its right wing, its back and its nose point, and its guns. */
export interface StrafingJet {
  readonly at: Triple;
  readonly right: Triple;
  readonly up: Triple;
  readonly nose: Triple;
  readonly left: Triple;
  readonly other: Triple;
}

/** A round on its way down from the vessel; `foot` is where it lands, known once it is fired. */
export interface OrbitalRound {
  readonly x: number;
  readonly z: number;
  readonly at: number;
  readonly gun: number;
  readonly salvo: number;
  readonly foot?: Triple;
}

/** A strike at work, from when its beacon left the hand. Which of the rest it has depends on its piece. */
export interface StrikeWork {
  readonly slot: number;
  /** Another commander of the Company called it. */
  readonly anothers?: true;
  readonly age: number;
  readonly x: number;
  readonly y: number;
  readonly z: number;
  readonly yaw: number;
  readonly seed: number;
  readonly jet?: StrafingJet;
  readonly fired?: number;
  readonly lane?: { readonly x: number; readonly z: number; readonly dx: number; readonly dz: number };
  /** The rounds in the air: where each is, and the way it flies. */
  readonly shots?: readonly (readonly [number, number, number, number, number, number])[];
  /** Where the beam stands, and whether on something built. */
  readonly foot?: Triple;
  readonly solid?: boolean;
  readonly vx?: number;
  readonly vz?: number;
  /** The enemy it follows or aims at, by its id. */
  readonly target?: number;
  readonly killed?: number;
  readonly hurt?: number;
  readonly rounds?: readonly OrbitalRound[];
}

/** Burning fuel: in the air `[x, y, z, vx, vy, vz, born, seed, size, push, loose]`, and where it lies
 *  `[x, y, z, nx, ny, nz, fuel, heat, born, seed]`. */
export interface FireState {
  readonly globs: readonly (readonly number[])[];
  readonly patches: readonly (readonly number[])[];
}

/** What a strike did to a body: how high it is thrown, how far it has turned over, how burnt it is and how long it
 *  still burns; `gone` once nothing is left of it, `ash` if it burnt away. */
export interface OrdealState {
  readonly up: number;
  readonly tilt: number;
  readonly char: number;
  readonly burn: number;
  readonly gone?: number;
  readonly ash?: boolean;
}

/** Something a strike did, at a place, facing a way, on something, how much of it, and when. */
export interface OrdnanceEvent {
  readonly kind: 'ordnance';
  readonly what: string;
  readonly x: number;
  readonly y: number;
  readonly z: number;
  readonly dx: number;
  readonly dy: number;
  readonly dz: number;
  readonly on: string;
  readonly size: number;
  readonly born: number;
}

/** What a blast dug out of open ground. One from the sky has a `lip` thrown up round it, and the furrow a beam cuts
 *  runs on from its middle to `tx`, `tz`. */
export interface Crater {
  readonly x: number;
  readonly z: number;
  readonly radius: number;
  readonly depth: number;
  readonly lip?: number;
  readonly tx?: number;
  readonly tz?: number;
}

/** What a run writes of ordnance, in the missions a commander brings it to. */
export interface OrdnanceState {
  readonly brought?: readonly BroughtPiece[];
  readonly works?: readonly StrikeWork[];
  readonly fire?: FireState;
}
