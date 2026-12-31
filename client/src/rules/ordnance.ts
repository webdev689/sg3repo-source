// What the rules write of the ordnance a commander calls: personal and field calls, the strikes at work, what burns,
// what a body went through, and each thing that happened, in the order it did.

/** The guns a commander calls down, carried beside the primary until the next one is taken. */
const heavyGuns = ['Gatling', 'Flamethrower', 'Lobber'] as const;
export type HeavyGun = (typeof heavyGuns)[number];
/** Whether `gun` came down from orbit: it goes in the second slot, and no crate has rounds for it. */
export const isHeavy = (gun: unknown): gun is HeavyGun => heavyGuns.includes(gun as HeavyGun);
/** The one of them a commander carries, by the guns they have rounds for. */
export const carriedHeavy = (ammo: Readonly<Partial<Record<string, number | null>>>): HeavyGun | undefined =>
  heavyGuns.find((gun) => (ammo[gun] ?? null) !== null);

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

/** The Fletcher on either pass, with its nose along the flight path. */
export interface Fletcher {
  /** Absolute altitude over the beacon for the flyby mix, known before the attack. */
  readonly crossingY?: number;
  readonly at: Triple;
  readonly right: Triple;
  readonly up: Triple;
  readonly nose: Triple;
}

export interface StrafingJet extends Fletcher {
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
  /** Someone other than this commander called it. */
  readonly anothers?: true;
  /** Squad slot of the recruit who called this strike. */
  readonly squadmate?: number;
  /** A field observer's fire mission. No commander owns it. */
  readonly army?: 'ours' | 'theirs';
  readonly observer?: number;
  readonly age: number;
  readonly x: number;
  readonly y: number;
  readonly z: number;
  readonly yaw: number;
  readonly seed: number;
  /** The bomb leaves the belly at this point, even on a pass raised to clear a ridge, unless the jet keeps it. */
  readonly bomber?: Fletcher & { readonly release?: Triple };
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
  /** Confirmed army impacts retained through the last shell of a fire mission. */
  readonly landed?: readonly OrbitalRound[];
  /** The salvos of a barrage, and how far from its beacon one of the vessel's guns reaches, metres. */
  readonly salvos?: number;
  readonly reach?: number;
}

/** Burning fuel: in the air `[x, y, z, vx, vy, vz, born, seed, size, push, loose, seat]`, and where it lies
 *  `[x, y, z, nx, ny, nz, fuel, heat, born, seed]`. */
export interface FireState {
  /** The seconds the player still burns. */
  readonly alight?: number;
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
  /** Vehicle that ran into a solid or touched down after a jump. */
  readonly vehicle?: number;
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

/** What a link brought and nobody has taken yet: when the link opened, and whether the player can take it. */
export interface LandedPiece {
  readonly slot: number;
  readonly x: number;
  readonly z: number;
  readonly born: number;
  readonly near: boolean;
}

/** What the player has for the ordnance weapon carried: the refills in the pack on their back, the full magazines
 *  beside the one in it, the pressure behind a flamethrower's trigger, and whether a grenade bounces before it goes
 *  off. */
export interface HeavyState {
  readonly pack?: number;
  readonly spares?: number;
  /** What those two were when they came. */
  readonly packed?: number;
  readonly belt?: number;
  readonly press?: number;
  readonly bounce?: boolean;
}

/** Where a grenade fired now would first touch something, how far it would fly, and whether it would have armed. */
export interface AheadState {
  readonly x: number;
  readonly y: number;
  readonly z: number;
  readonly far: number;
  readonly armed: boolean;
}

/** What a run writes of ordnance, in the missions a commander brings it to. */
export interface OrdnanceState {
  readonly brought?: readonly BroughtPiece[];
  readonly works?: readonly StrikeWork[];
  readonly fire?: FireState;
  readonly landed?: readonly LandedPiece[];
  readonly heavy?: HeavyState;
  /** The Lobber's grenades in the air: `[id, x, y, z, vx, vy, vz, born, turn, fuse]`, the fuse below zero until it has
   *  struck something. */
  readonly lobs?: readonly (readonly number[])[];
  readonly ahead?: AheadState;
}
