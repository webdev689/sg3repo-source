// A Company at its transmat pads and on the mission it goes down to, as its room and its pages tell each other of it:
// JSON inside the messages `Say` and `Rally`. The room holds a page's word to these shapes before it heeds any of it.

import type { Pilot, Tactics } from '../commanders.ts';
import type { ArmoryChoice, Foundry } from '../armory.ts';
import { rankForService, rankNames } from '../crew/serviceRank.ts';
import type { FieldRecord } from '../crew/fieldSources.ts';
import { heldBlade } from '../crew/melee.ts';
import { crewLabel, crewRow, fieldWords, type Starfarer } from '../crew/starfarer.ts';
import { throwables, utilities } from '../crew/supplies.ts';
import type { Dress } from '../union/uniform.ts';
import type { Change } from '../war/aftermath.ts';
import type { FleetCredit } from '../war/fleet.ts';
import type { Delivery } from '../war/supply.ts';
import type { Barred, Cause } from '../war/cause.ts';
import { hasGround, type Holder, PLANETS } from '../war/galaxy.ts';

/** How many go down on one mission at most, each from a pad of their own. */
export const PADS = 4;
/** Seconds the room waits for the pages to land before play goes on without them. */
export const LANDS = 10;
/** The most bytes a page's word may have. */
export const SAY_MOST = 8192;

/** A single chart ping, never an order to move, set a mission or mark its drop. */
export const BEACON_SECONDS = 12;
export const BEACON_GAP = 1.5;
export const destinationOf = (target: unknown): target is string =>
  typeof target === 'string' && (target === 'raum' || PLANETS.has(target) || hasGround(target));

/** Open country 800 m across, a walled place to hold, or command posts to take from another faction. */
export type MissionKind = 'open' | 'hold' | 'conquest' | 'expedition';
const KINDS: readonly unknown[] = ['open', 'hold', 'conquest', 'expedition'] satisfies MissionKind[];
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
  /** What it is flown for; null on a page that plays alone, where nothing is. */
  readonly cause: Cause | null;
}
/** The fleet relay is post C, open to either side at deployment. Bit zero of the room result is post A. */
export const RELAY_POST = 2;

/** Terrain generation depends on the mission and the forces in the field, independent of front number. */
function sameMission(one: Omit<Planned, 'drop'> | undefined, other: Omit<Planned, 'drop'>) {
  if (!one) return false;
  if (!(['at', 'kind', 'level', 'day', 'won'] as const).every((key) => one[key] === other[key])) return false;
  const left = one.cause?.sides,
    right = other.cause?.sides;
  return (
    left?.ours === right?.ours &&
    left?.theirs === right?.theirs &&
    left?.attacks === right?.attacks &&
    left?.garrison === right?.garrison &&
    left?.after === right?.after &&
    one.cause?.interior === other.cause?.interior
  );
}

/** A supply cut may change the landing. Only a different mission or front needs the squad to stand down. */
export function sameAssignment(one: Omit<Planned, 'drop'> | undefined, other: Omit<Planned, 'drop'>) {
  return (
    sameMission(one, other) &&
    one?.cause?.front === other.cause?.front &&
    one?.cause?.field?.after === other.cause?.field?.after
  );
}

/** The war sets who holds a local mission's ground, and so the works they put up on it. */
export function sameGarrison(one: Omit<Planned, 'drop'> | undefined, other: Omit<Planned, 'drop'>) {
  const [left, right] = [one?.cause?.field, other.cause?.field];
  return left?.region === right?.region && left?.ours === right?.ours && left?.after === right?.after;
}

/** The same terrain and landing choices can be reused on a new front. */
export function sameTerrain(one: Omit<Planned, 'drop'> | undefined, other: Omit<Planned, 'drop'>) {
  return (
    sameMission(one, other) && one?.cause?.sides?.supply === other.cause?.sides?.supply && sameGarrison(one, other)
  );
}

/** A change to the optional fleet task leaves the field and the squad's choice of landing intact. */
export function sameField(one: Omit<Planned, 'drop'> | undefined, other: Omit<Planned, 'drop'>) {
  return sameTerrain(one, other) && one?.cause?.front === other.cause?.front;
}

/** What a mission that came home did to its front. */
export interface Told {
  /** Which of the room's missions it was, and where. */
  readonly number: number;
  readonly at: string;
  /** How far it moved the front's bar, null where the accounts could not be reached to count it, and where the bar is
   *  now: 1 is the attackers', 0 the defenders'. */
  readonly moved: number | null;
  readonly delivery?: Delivery;
  readonly fleet?: FleetCredit;
  readonly change?: Change;
  readonly bar: number;
  /** Whoever has the region, where this settled it. */
  readonly settled: Holder | undefined;
}
/** What the rules are given of a mission's ground. */
export interface FlownGround {
  readonly land: Uint8Array;
  readonly orders: Uint8Array;
}

/** The map's place `spot` by its names, which it is made of. */
export function siteAt(spot: string) {
  const [world = '', site = ''] = spot
    .split('/')
    .map((name) =>
      name.replace(/(^|-)([a-z])/g, (_all, gap: string, first: string) => (gap && ' ') + first.toUpperCase()),
    );
  return { at: spot, world, site };
}

/** Makes the ground of a planned mission, the same wherever it runs; null where there is no landing. */
export type MakeGround = (planned: Planned) => FlownGround | null;

/** A soldier as the rest of the Company is told of them, and the gun they go down with, null for the one in their
 *  commander's file. */
export interface Soldier {
  /** The AI commander who sent this starfarer of theirs; absent on a player's. Their profile remains with the
   *  accounts. */
  readonly relief?: Pick<Pilot, 'id' | 'name' | 'role' | 'trait' | 'level'> & {
    readonly kit?: number;
    readonly tactics?: Tactics;
    readonly tag?: string;
  };
  readonly name: string;
  readonly call: string;
  readonly faction: Foundry;
  readonly seed: number;
  readonly points: number;
  readonly gun: ArmoryChoice | null;
  /** Their Union's service dress, which only the pages draw; absent in their faction's attire. */
  readonly uniform?: Dress;
  /** What the rules go by of them; null for nobody in particular. */
  readonly field: FieldRecord | null;
}

/** Where a commander is who is not on a mission: on a transmat pad, planning one at the galaxy console, elsewhere
 *  aboard, or down in Sol Court. */
export type Where = 'pads' | 'console' | 'vessel' | 'city';
const elsewhere: readonly unknown[] = ['console', 'vessel', 'city'] satisfies Where[];

/** What a page says at the pads, elsewhere in a Company and on the mission, as it changes and once a second. */
export interface Say {
  /** A single request to take an AI's place on this flight. The room chooses the seat. */
  readonly relieve?: string;
  /** One standalone chart ping. The room ignores the rest of this packet. */
  readonly beacon?: string;
  readonly at: Where;
  /** Whoever leads has locked in what they chose at the console, which opens the pads for everyone. */
  readonly locked: boolean;
  readonly ready: boolean;
  /** Who of their crew stands on this commander's pads, by id, the one they go down as first; none named for the crew's
   *  own squad. The room knows the crew itself, and who a commander with none goes down as. */
  readonly squad: readonly string[];
  /** The mission they would go on, which the room heeds from whoever leads, at the pads or not. */
  readonly flight: Flight | null;
  /** Where on its ground they would land, marked on the map for everyone who plans it. */
  readonly mark: Spot | null;
  /** The mission they are on, the mark of the ground they have for it, empty until they have, and the first tick of it
   *  they are to be told of. */
  readonly down: { readonly mission: number; readonly ground: string; readonly from: number } | null;
}
/** The word of one who has yet to say where they are, who is not at the pads. */
export const SILENT: Say = {
  at: 'vessel',
  locked: false,
  ready: false,
  squad: [],
  flight: null,
  mark: null,
  down: null,
};

/** A commander in the room, by the order of the pads. */
export interface Mustered {
  /** Public Union tag of this commander slot. */
  readonly tag?: string;
  /** The last unexpired chart ping attributed to this player by the room. */
  readonly beacon?: string;
  readonly player: number;
  /** The username of their account; null for a guest. */
  readonly account: string | null;
  readonly name: string;
  readonly pledge: Foundry | null;
  /** They lead the Company. */
  readonly leads: boolean;
  readonly at: Where;
  readonly ready: boolean;
  /** Ready for the previous order. The page must stand down before it can accept this one. */
  readonly review?: true;
  /** Not back from a mission yet. */
  readonly down: boolean;
  readonly mark: Spot | null;
  readonly squad: readonly Soldier[];
  /** In preference order. These soldiers only fill spare pads, never a commander's first. */
  readonly relief?: readonly Soldier[];
}

/** A mission under way. */
export interface Start {
  /** Stable across reconnects, even if a new room later reuses the flight number. Absent on older rooms. */
  readonly receipt?: string;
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
  /** Public Union tag of each channel's active pilot, empty for unaffiliated pilots. */
  readonly tags?: readonly string[];
  /** Sol Court badges by seat, an AI commander's too. As in Mustered, account is the public username. */
  readonly badges?: readonly { readonly level: number; readonly title?: string; readonly account?: string }[];
  /** Seats from here on may be borrowed, with no inventory or career credit. */
  readonly reserveFrom?: number;
}

/** What the room says to a page, as it changes. */
export interface Rally {
  readonly canRelieve?: boolean;
  /** The page's own number in the room, and its commander's seat on the mission, null for one not on it. */
  readonly player: number;
  readonly seat: number | null;
  /** Who is in the room: whoever leads first, then those at the pads, then the rest. */
  readonly commanders: readonly Mustered[];
  /** The mission whoever leads has chosen, and whether they have locked it in, which opens the pads. */
  readonly planned: Planned | null;
  readonly locked: boolean;
  /** Seconds until they go down, zero while the room confirms the front with the accounts. */
  readonly count: number | null;
  /** Seconds that those at the pads, who are all ready, still wait for the rest. */
  readonly wait: number | null;
  readonly start: Start | null;
  /** Why the mission chosen cannot be begun: the rules have none there, or the war has none for them. */
  readonly refused: 'ground' | 'war' | Barred | null;
  /** The number of the last mission the page's commander has been paid for, 0 for none. */
  readonly paid: number;
  readonly paidReceipt?: string;
  /** What the last mission did for the war, once the accounts have counted it. */
  readonly told: Told | null;
}

/** Whose each pad is, by the commanders' order: the first pads are their own, and they fill those left over in turn,
 *  whoever leads first. */
export const padsOf = (commanders: number): number[] =>
  Array.from({ length: PADS }, (_none, pad) => (pad < commanders ? pad : (pad - commanders) % commanders));

/** Reserve once across the whole squad, even when two players invited the same AI. */
export function nextRelief(available: readonly Soldier[] | undefined, used: Set<string>) {
  const one = available?.find(({ relief }) => relief && !used.has(relief.id));
  if (one?.relief) used.add(one.relief.id);
  return one;
}

/** The mark of a mission's ground, by which two are told to be the same. */
export function markOf({ land, orders }: FlownGround): string {
  let mark = 0x811c9dc5;
  for (const bytes of [land, orders]) for (const byte of bytes) mark = Math.imul(mark ^ byte, 0x01000193);
  return `${land.length}-${orders.length}-${(mark >>> 0).toString(16)}`;
}

const whole = (value: unknown, most: number): value is number =>
  typeof value === 'number' && Number.isInteger(value) && value >= 0 && value <= most;
const WORD = 0xffffffff;

/** A list of `most` at most, none of them twice. */
const few = (value: unknown, most: number): value is unknown[] =>
  Array.isArray(value) && value.length <= most && new Set(value).size === value.length;

const metres = (value: unknown): value is number => typeof value === 'number' && Math.abs(value) < 1e4;
const spotOf = (value: unknown): Spot | null =>
  crewRow(value) && metres(value['x']) && metres(value['z']) ? { x: value['x'], z: value['z'] } : null;

/** A flight somebody could ask for, or null. */
export function flightOf(value: unknown): Flight | null {
  if (!crewRow(value)) return null;
  const { at, kind, level, drop } = value;
  if (typeof at !== 'string' || !hasGround(at) || !KINDS.includes(kind) || !whole(level, 4)) return null;
  return { at, kind: kind as MissionKind, level, drop: spotOf(drop) };
}

/** A page's word as the room heeds it, or null for bytes that are none. */
export function sayOf(json: string): Say | null {
  let said: unknown;
  try {
    said = json.length <= SAY_MOST ? JSON.parse(json) : null;
  } catch {
    return null;
  }
  if (!crewRow(said)) return null;
  if ('relieve' in said) {
    const { relieve } = said;
    return typeof relieve === 'string' && /^[0-9a-f-]{36}$/i.test(relieve) ? { ...SILENT, relieve } : null;
  }
  if ('beacon' in said) return destinationOf(said.beacon) ? { ...SILENT, beacon: said.beacon } : null;
  const { squad, down, at } = said;
  if (!few(squad, PADS) || !squad.every(crewLabel)) return null;
  let landed: Say['down'] = null;
  if (crewRow(down)) {
    const { mission, ground, from } = down;
    if (!whole(mission, WORD) || typeof ground !== 'string' || ground.length > 64 || !whole(from, WORD)) return null;
    landed = { mission, ground, from };
  }
  const where = elsewhere.includes(at) ? (at as Where) : 'pads';
  return {
    // A page from before the console had a lock chose at the pads, and was locked in once it stood there.
    ...{ at: where, locked: 'locked' in said ? said['locked'] === true : where === 'pads' },
    ...{ ready: said['ready'] === true, squad },
    ...{ flight: flightOf(said['flight']), mark: spotOf(said['mark']), down: landed },
  };
}

/** A soldier of the Company as the page's own are drawn and named: what the rest are not told of is left out. */
export function toldOf({ name, call, faction, seed, points, uniform, field }: Soldier): Starfarer {
  const { traits, drills, effects } = field ? fieldWords(field) : { traits: [], drills: [], effects: [] };
  return {
    ...{ id: `told-${seed}`, name, call, faction, seed, points, rank: rankNames[rankForService(points)] },
    ...{ birthplace: '', job: '', personality: '', pack: '' },
    utility: field?.utility ? utilities[field.utility] : '',
    ...(field?.utilityTier !== undefined && { utilityTier: field.utilityTier }),
    throwable: field?.throwable ? throwables[field.throwable] : '',
    ...(field?.throwable && field.brought !== undefined && { brought: { kind: field.throwable, tier: field.brought } }),
    ...heldBlade(field ?? {}),
    ...(field?.secondary && { secondary: field.secondary }),
    ...(field?.protection && { protection: field.protection }),
    ...{ traits, bionics: [...(field?.bionics ?? [])], drills, effects, injuries: [] },
    ...{ loan: false, missions: 0, kills: 0, rescues: 0 },
    ...(uniform && { uniform }),
  };
}
