// What the numbers in a mind stand for. What somebody has learned outlives everything else about them, so a number is
// never given to anything else. Those of a mission are the rules' own (`crates/mission/src/squad/wits.rs`).

import { PLANETS, planetOf } from '../war/galaxy.ts';
import { FACTIONS } from '../war/territory.ts';
import { frontAt } from '../war/cause.ts';
import type { War } from '../war/war.ts';

/** What somebody may do, or is watched for. */
export const ACTS = {
  // One of them in a fight.
  ...{ WORK: 1, PRESS: 2, BACK: 3, COVER: 4, FLANK: 5, CLOSE: 6, GUARD: 7, HELP: 8, DROP: 9, SHIELD: 10 },
  // A squad as one.
  ...{ TOGETHER: 16, GATHER: 17, CHARGE: 18, GIVE: 19 },
  // Somebody else: goes to whoever is down, goes at the enemy, gives ground, stands on one of six sides, comes home.
  ...{ COMES: 32, PUSHES: 33, YIELDS: 34, STANDS: 40, HOME: 48 },
  /** A flight as a whole. */
  FLY: 64,
  /** Somebody does what they agreed to. */
  KEEPS: 65,
  /** A Union calls its people to a front. */
  RALLY: 72,
  /** Another Union flies with them, and it goes well. */
  AIDS: 73,
  /** A front moves. */
  TIDE: 80,
  /** The Lattice goes for a place. */
  STRIKES: 81,
} as const;

/** What may be so. */
export const CUES = {
  // How somebody is, and where.
  ...{ HURT: 1, BADLY: 2, LOW: 3, BARE: 4, PINNED: 5, ALONE: 6, BESIDE: 7, AFIELD: 8, HUNTED: 9, BEYOND: 10 },
  // The enemy: how near and how many, and from `KIND` on what the nearest of them is, 1 to 7.
  ...{ CLOSE: 16, NEAR: 17, FEW: 18, MANY: 19, UNSEEN: 20, KIND: 20 },
  // The mission, and how far it has got.
  ...{ DEFENSE: 32, CONQUEST: 33, EXPEDITION: 34, HARD: 35, EXIT: 36, LAST: 37 },
  // The others: by seat who is there, who is missed and who lies there, and what they are expected to do.
  ...{ WHO: 48, GONE: 52, DOWN: 56, PUSHES: 57, YIELDS: 58, COUNTED: 59, LEFT: 60, MINE: 61, BY: 62, GOING: 63 },
  ...{ CALLED: 64, LIES: 68 },
  /** And how hard a mission is, 0 and up. */
  LEVEL: 80,
  /** And who came for the place: the Lattice, the Axis, a faction, or nobody. */
  ATTACKER: 90,
  /** And which planet it is on, in the chart's order, which the war's own record keeps to as well. */
  PLANET: 100,
  /** Players fight there, and nobody does. */
  PEOPLED: 160,
  EMPTY: 161,
  /** And how far a front has gone, in quarters. */
  GONE_SO_FAR: 162,
  /** It is decided within hours. */
  ENDS: 166,
} as const;

const planets = [...PLANETS.keys()];

/** Who came for a place there is fighting over: the Lattice, the Axis, one of the factions, or nobody, where all four
 *  may take it back. Nothing where nobody fights. */
export function attackerCue(war: Pick<War, 'fronts' | 'axis'>, region: string): number | undefined {
  const front = frontAt(war, region);
  if (!front) return undefined;
  const { attacker } = front;
  if (attacker === 'Lattice') return CUES.ATTACKER + Number(war.axis?.planet === planetOf(region)?.id);
  return CUES.ATTACKER + 2 + (attacker ? FACTIONS.indexOf(attacker) : FACTIONS.length);
}
/** Where it is: the planet of a region. */
export const planetCue = (region: string): number => CUES.PLANET + planets.indexOf(region.split('/')[0]!);
/** The planet a cue names, or undefined where it names none. */
export const planetNamed = (cue: number): string | undefined => planets[cue - CUES.PLANET];
