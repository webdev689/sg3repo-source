// A Company at its transmat pads and on the mission it goes down to, as its room and its pages tell each other of it:
// JSON inside the messages `Say` and `Rally`. The room holds a page's word to these shapes before it heeds any of it.

import { type ArmoryChoice, FACTION_NAMES, type Foundry } from '../armory.ts';
import { rankForService, rankNames } from '../crew/serviceRank.ts';
import { crewLabel, crewRow, type Starfarer } from '../crew/starfarer.ts';

/** How many go down on one mission at most, each from a pad of their own. */
export const PADS = 4;
/** The most bytes a page's word may have. */
export const SAY_MOST = 4096;

/** Open country 800 m across, or a walled place to hold. */
export type MissionKind = 'open' | 'hold';
export interface Spot {
  readonly x: number;
  readonly z: number;
}

/** A mission somebody chose: a landing site of the galaxy map, how hard, and the point of its ground they would land
 *  on, or null for wherever is best. */
export interface Flight {
  readonly at: string;
  readonly kind: MissionKind;
  readonly level: number;
  readonly drop: Spot | null;
}
/** The same as the room has it: a site's mission is another each day (UTC), and once one there is won. */
export interface Planned extends Flight {
  readonly day: number;
  readonly won: number;
}
/** What the rules are given of a mission's ground. */
export interface FlownGround {
  readonly land: Uint8Array;
  readonly orders: Uint8Array;
}
/** Makes the ground of a planned mission, the same wherever it runs; null where there is no landing. */
export type MakeGround = (planned: Planned) => FlownGround | null;

/** A soldier as the rest of the Company is told of them, and the gun they go down with, null for the one in their
 *  commander's file. */
export interface Soldier {
  readonly name: string;
  readonly call: string;
  readonly faction: Foundry;
  readonly seed: number;
  readonly points: number;
  readonly gun: ArmoryChoice | null;
}

/** What a page says at the pads and on the mission, as it changes and once a second. */
export interface Say {
  readonly ready: boolean;
  /** Who stands on this commander's pads, the one they go down as first. */
  readonly squad: readonly Soldier[];
  /** The mission they would go on, which the room heeds from whoever leads. */
  readonly flight: Flight | null;
  /** The mission they are on, the mark of the ground they have for it, empty until they have, and the first tick of it
   *  they are to be told of. */
  readonly down: { readonly mission: number; readonly ground: string; readonly from: number } | null;
}

/** A commander in the room, by the order of the pads. */
export interface Mustered {
  readonly player: number;
  /** The username of their account; null for a guest. */
  readonly account: string | null;
  readonly name: string;
  readonly pledge: Foundry | null;
  readonly ready: boolean;
  /** Not back at the pads from a mission yet. */
  readonly down: boolean;
  readonly squad: readonly Soldier[];
}

/** A mission under way. */
export interface Start {
  /** Which of the room's missions it is. */
  readonly number: number;
  readonly planned: Planned;
  readonly seed: number;
  /** Who goes down, as the rules read it (`squad::Manifest`). */
  readonly manifest: string;
  /** The mark of its ground. */
  readonly ground: string;
  /** Every soldier by their number on the mission, and the seat of the commander whose they are. */
  readonly soldiers: readonly (Soldier & { readonly seat: number })[];
  /** The names of the commanders on it, by seat. */
  readonly names: readonly string[];
}

/** What the room says to a page, as it changes. */
export interface Rally {
  /** The page's own number in the room, and its commander's seat on the mission, null for one not on it. */
  readonly player: number;
  readonly seat: number | null;
  /** Who is in the room, whoever leads first. */
  readonly commanders: readonly Mustered[];
  /** Whoever leads is at the pads, the first of them. Nobody goes down without them. */
  readonly led: boolean;
  /** The mission whoever leads has chosen. */
  readonly planned: Planned | null;
  /** Seconds until they go down, once everyone is ready. */
  readonly count: number | null;
  readonly start: Start | null;
  /** The mission chosen could not be begun. */
  readonly refused: boolean;
}

/** Whose each pad is, by the commanders' order: the first pads are their own, and they fill those left over in turn,
 *  whoever leads first. */
export const padsOf = (commanders: number): number[] =>
  Array.from({ length: PADS }, (_none, pad) => (pad < commanders ? pad : (pad - commanders) % commanders));

/** The mark of a mission's ground, by which two are told to be the same. */
export function markOf({ land, orders }: FlownGround): string {
  let mark = 0x811c9dc5;
  for (const bytes of [land, orders]) for (const byte of bytes) mark = Math.imul(mark ^ byte, 0x01000193);
  return `${land.length}-${orders.length}-${(mark >>> 0).toString(16)}`;
}

const whole = (value: unknown, most: number): value is number =>
  typeof value === 'number' && Number.isInteger(value) && value >= 0 && value <= most;
const WORD = 0xffffffff;

function gunOf(value: unknown): ArmoryChoice | null | undefined {
  if (value === null) return null;
  if (!crewRow(value)) return undefined;
  const { foundry, variant, sight } = value;
  if (typeof foundry !== 'string' || !Object.hasOwn(FACTION_NAMES, foundry)) return undefined;
  return whole(variant, 9) && whole(sight, 3) ? { foundry: foundry as Foundry, variant, sight } : undefined;
}

function soldierOf(value: unknown): Soldier | undefined {
  if (!crewRow(value)) return undefined;
  const { name, call, faction, seed, points } = value,
    gun = gunOf(value['gun']);
  if (!crewLabel(name) || !crewLabel(call) || gun === undefined) return undefined;
  if (typeof faction !== 'string' || !Object.hasOwn(FACTION_NAMES, faction)) return undefined;
  if (!whole(seed, WORD) || !whole(points, WORD)) return undefined;
  return { name, call, faction: faction as Foundry, seed, points, gun };
}

const metres = (value: unknown): value is number => typeof value === 'number' && Math.abs(value) < 1e4;
const spotOf = (value: unknown): Spot | null =>
  crewRow(value) && metres(value['x']) && metres(value['z']) ? { x: value['x'], z: value['z'] } : null;

// shortcut: any name under a planet with ground is taken, the map's list of places being art no room reads. Hold it to
// that list before a mission pays anything, or a changed page picks itself easy ground.
function flightOf(value: unknown): Flight | null {
  if (!crewRow(value)) return null;
  const { at, kind, level, drop } = value;
  if (typeof at !== 'string' || at.length > 64 || (kind !== 'open' && kind !== 'hold') || !whole(level, 4)) return null;
  return { at, kind, level, drop: spotOf(drop) };
}

/** A page's word as the room heeds it, or null for bytes that are none. */
export function sayOf(json: string): Say | null {
  let said: unknown;
  try {
    said = json.length <= SAY_MOST ? JSON.parse(json) : null;
  } catch {
    return null;
  }
  if (!crewRow(said) || !Array.isArray(said['squad']) || said['squad'].length > PADS) return null;
  const squad = said['squad'].map(soldierOf);
  if (squad.includes(undefined)) return null;
  const { down } = said;
  let landed: Say['down'] = null;
  if (crewRow(down)) {
    const { mission, ground, from } = down;
    if (!whole(mission, WORD) || typeof ground !== 'string' || ground.length > 64 || !whole(from, WORD)) return null;
    landed = { mission, ground, from };
  }
  return { ready: said['ready'] === true, squad: squad as Soldier[], flight: flightOf(said['flight']), down: landed };
}

/** Another commander's soldier as the page's own are drawn and named: what the rest are not told of is left out. */
export function toldOf({ name, call, faction, seed, points }: Soldier): Starfarer {
  return {
    ...{ id: `told-${seed}`, name, call, faction, seed, points, rank: rankNames[rankForService(points)] },
    ...{ birthplace: '', job: '', personality: '', pack: '', utility: '', throwable: '' },
    ...{ traits: [], bionics: [], drills: [], effects: [], injuries: [] },
    ...{ loan: false, missions: 0, kills: 0, rescues: 0 },
  };
}
