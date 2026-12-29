// The ordnance a vessel sends down, by kind: what each is, and what each of its ranks gives. The rules hold the same
// numbers and sell the same ranks (`crates/mission/src/refit.rs`).
import { mastiffs } from '../../../shared/crew/hangar.ts';
import { broughtIcon } from './ordnanceIcons.ts';
import { mint } from './ordnancePlate.ts';
import { C, type Painter } from './portrait/painter.ts';

/** Legacy schedule. Operations uses ordnancePrices.ts for each unlock and only the last three entries for upgrades. */
export const RANK_ALLOY = [40, 30, 50, 80] as const;

/** The kinds, each with the module whose levels open its higher ranks, by its place in `modules`. */
export const ordnanceKinds = [
  { id: 'equipment', name: 'Equipment', module: 0 },
  { id: 'vehicles', name: 'Vehicles', module: 0 },
  { id: 'supply', name: 'Supply drops', module: 1 },
  { id: 'airstrikes', name: 'Airstrikes', module: 2 },
  { id: 'orbital', name: 'Heavy orbital support', module: 2 },
] as const;

/** What a rank gives: the seconds between two calls, and the calls a mission allows, where the rank sets them. A
 *  strike the Fletcher flies has passes instead, and the seconds the jet then takes to rearm. `more` is what else the
 *  rank changes, in words. */
export interface Rank {
  readonly wait?: number;
  readonly calls?: number;
  readonly passes?: number;
  readonly rearm?: number;
  readonly more?: string;
}

export interface Ordnance {
  readonly id: string;
  readonly name: string;
  readonly kind: (typeof ordnanceKinds)[number]['id'];
  readonly about: string;
  readonly tint: string;
  /** What each rank gives, from the first. */
  readonly ranks: readonly Rank[];
  /** The rank a commander has it at from the start: 0 has to be unlocked. */
  readonly issued: 0 | 1;
}

export const boostTint = '#82ccfa';
const hot = '#ff987a';
/** Every weapon waits as long as another, and comes with as many spares. */
const weapon: readonly Rank[] = [
  { wait: 360, more: '2 spares' },
  { wait: 315, more: '2 spares' },
  { wait: 315, more: '3 spares' },
  { wait: 315, more: '4 spares' },
];
/** Each vehicle has three calls. Its frame and payload set the interval. */
const motor = { kind: 'vehicles', tint: '#d9b27a', issued: 0 } as const;
const armed = (wait: number, last: number): readonly Rank[] => [
  { wait, calls: 3 },
  { wait, calls: 3, more: '25% more hull' },
  { wait, calls: 3, more: '25% more hull, 50% more ammo' },
  { wait: last, calls: 3, more: '25% more hull, 50% more ammo' },
];
const walker = (rounds: number): readonly Rank[] => [
  { wait: 360, calls: 3, more: `${rounds} rounds` },
  { wait: 360, calls: 3, more: `25% more hull, ${rounds} rounds` },
  { wait: 360, calls: 3, more: `25% more hull, ${rounds * 1.5} rounds` },
  { wait: 270, calls: 3, more: `25% more hull, ${rounds * 1.5} rounds` },
];
/** The vessel's two barrages open their ranks alike. */
const shells = (first: number, wait: number): readonly Rank[] => [
  { wait: first, more: '15 shells' },
  { wait, more: '15 shells' },
  { wait, more: '18 shells' },
  { wait, more: '18 shells, 15% closer together' },
];

// The vessel sends either backpack on the same schedule. Jet recharge is independent of delivery.
const backpack = (...details: [string, string, string, string]): readonly Rank[] =>
  details.map((more, i) => ({ wait: i === 0 ? 420 : 375, more }));

export const ordnance: readonly Ordnance[] = [
  {
    ...{ id: 'gatling', name: 'Gatling', kind: 'equipment', tint: C.gold, ranks: weapon, issued: 1 },
    about: 'A heavy gun, sent down loaded. Anyone in the squad can pick it up.',
  },
  {
    ...{ id: 'boost', name: 'Boost pack', kind: 'equipment', tint: boostTint, issued: 1 },
    about: 'Call it down and pick it up. Replaces the Ordnance Pack. Jump again in midair to boost.',
    ranks: backpack(
      'charges in 3 s, 14 stamina a boost',
      'charges in 2.5 s, 14 stamina a boost',
      'charges in 2.5 s, 12 stamina a boost',
      'charges in 2.25 s, 12 stamina a boost',
    ),
  },
  {
    ...{ id: 'flamethrower', name: 'Flamethrower', kind: 'equipment', tint: '#ff9a3c', ranks: weapon, issued: 0 },
    about: 'Burns a crowd up close, and the ground they have to cross.',
  },
  {
    ...{ id: 'lobber', name: 'Lobber', kind: 'equipment', tint: '#f3d288', ranks: weapon, issued: 0 },
    about: 'A six-shot grenade launcher. It breaks up a group behind cover.',
  },
  {
    ...{ id: 'pack', name: 'Ordnance Pack', kind: 'equipment', tint: C.teal, issued: 0 },
    about: 'Replaces the Boost pack. Each refill adds up to two heavy weapon spares. Field supplies cannot refill it.',
    ranks: backpack('4 refills', '4 refills', '5 refills', '6 refills'),
  },
  {
    ...{ ...motor, id: 'panther', name: 'Panther', ranks: armed(300, 240) },
    about: 'A fast armored car for four. A second soldier fires the roof gun in bursts.',
  },
  {
    ...{ ...motor, id: 'pantherSupply', name: 'Panther Supply' },
    about: 'A Panther with no turret. Anyone can resupply from the rack at its back.',
    ranks: [
      { wait: 360, calls: 3, more: '8 supplies' },
      { wait: 360, calls: 3, more: '25% more hull, 8 supplies' },
      { wait: 360, calls: 3, more: '25% more hull, 12 supplies' },
      { wait: 270, calls: 3, more: '25% more hull, 12 supplies' },
    ],
  },
  {
    ...{ ...motor, id: 'meerkatAuto', name: 'Meerkat Autocannon', ranks: armed(420, 330) },
    about: 'A tank for one. Use short autocannon bursts against infantry and light vehicles.',
  },
  {
    ...{ ...motor, id: 'meerkatCannon', name: 'Meerkat Cannon', ranks: armed(420, 330) },
    about: 'A tank for one. Its armor-piercing shells hit hardest against heavy hulls.',
  },
  {
    ...{ ...motor, id: 'meerkatLauncher', name: 'Meerkat Launcher', ranks: armed(420, 330) },
    about: 'A tank for one. Lob grenades over cover to break up groups. Watch the heat gauge.',
  },
  {
    ...{ ...motor, id: 'mastiff', name: 'Mastiff', ranks: walker(240) },
    about: 'A solo mech. Its left hand braces the machine gun in its right arm. Fire in bursts. One belt per drop.',
  },
  {
    ...{ ...motor, id: 'mastiffAuto', name: 'Mastiff Autocannon', ranks: walker(120) },
    about: 'A solo mech with a precision autocannon. Brace for tight bursts against light armor. Watch the heat gauge.',
  },
  {
    ...{ ...motor, id: 'mastiffCannon', name: 'Mastiff Siege Gun', ranks: walker(20) },
    about: 'A solo mech with a heavy siege gun. Brace to hit distant hulls. Allow 2.4 seconds between shots.',
  },
  {
    ...{ ...motor, id: 'mastiffLauncher', name: 'Mastiff Grenadier', ranks: walker(36) },
    about: 'A solo mech with a grenade launcher. Arc grenades over cover and pause between volleys to cool the gun.',
  },
  {
    ...{ id: 'supply', name: 'Field supplies', kind: 'supply', tint: mint, issued: 1 },
    about: 'Refills primary ammo and grenades. Restores 40 HP before crew bonuses.',
    ranks: [{ wait: 150 }, { wait: 135 }, { wait: 120 }, { wait: 105 }],
  },
  {
    ...{ id: 'artillery', name: 'Artillery Strike', kind: 'airstrikes', tint: hot, issued: 1 },
    about:
      'The Fletcher drops a heavy bomb. It shares one jet with the Strafing Run. If you use both, the longer rearm time applies.',
    ranks: [
      { passes: 1, rearm: 150 },
      { passes: 1, rearm: 135 },
      { passes: 2, wait: 15, rearm: 135 },
      { passes: 2, wait: 15, rearm: 120 },
    ],
  },
  {
    ...{ id: 'strafe', name: 'Strafing Run', kind: 'airstrikes', tint: hot, issued: 0 },
    about:
      'The Fletcher rakes a lane. It shares one jet with the Artillery Strike. If you use both, the longer rearm time applies.',
    ranks: [
      { passes: 3, wait: 15, rearm: 150 },
      { passes: 3, wait: 15, rearm: 135 },
      { passes: 4, wait: 15, rearm: 135 },
      { passes: 4, wait: 12, rearm: 135 },
    ],
  },
  {
    ...{ id: 'beam', name: 'Tactical Beam', kind: 'orbital', tint: '#86e6f5', issued: 0 },
    about: 'Your own vessel burns the ground from orbit and hunts the enemies near it.',
    ranks: [
      { wait: 270, calls: 3 },
      { wait: 240, calls: 3 },
      { wait: 240, calls: 4 },
      { wait: 210, calls: 4 },
    ],
  },
  {
    ...{ id: 'barrage', name: 'Orbital Barrage', kind: 'orbital', tint: hot, issued: 0 },
    about: 'Shells from your vessel, scattered over a wide ring.',
    ranks: shells(240, 216),
  },
  {
    ...{ id: 'walking', name: 'Walking Barrage', kind: 'orbital', tint: hot, issued: 0 },
    about: 'Shells from your vessel. Each salvo lands farther from you.',
    ranks: shells(210, 189),
  },
  {
    ...{ id: 'railcannon', name: 'Railcannon', kind: 'orbital', tint: hot, issued: 0 },
    about: 'One shot from your vessel at the biggest enemy near the beacon.',
    ranks: [
      { wait: 150, more: 'finds a target 30 m out' },
      { wait: 135, more: 'finds a target 30 m out' },
      { wait: 135, more: 'finds a target 40 m out' },
      { wait: 120, more: 'finds a target 40 m out' },
    ],
  },
];

/** The intro's own strike, which no vessel has. */
const kinetic: Ordnance = {
  ...{ id: 'strike', name: 'Kinetic strike', kind: 'airstrikes', tint: hot, issued: 0, ranks: [] },
  about: 'Rods from orbit hit where the beacon lands. Stay out of the ring.',
};

/** What a commander brings to a mission before they choose. */
export const issuedPieces = ['gatling', 'supply', 'artillery', 'boost'] as const;
/** The pieces in the order the rules number them, from 1. */
const numbered = [
  ...['gatling', 'supply', 'strike', 'boost', 'artillery', 'strafe', 'beam', 'barrage', 'walking', 'railcannon'],
  ...['flamethrower', 'lobber', 'pack', 'panther', 'meerkatAuto', 'meerkatCannon', 'meerkatLauncher', 'pantherSupply'],
  ...mastiffs.map(({ id }) => id),
];
/** The piece the rules call by this number. */
export const pieceOf = (slot: number): Ordnance | undefined =>
  [...ordnance, kinetic].find(({ id }) => id === numbered[slot - 1]);

/** The rank a commander has `piece` at, from what their file says they bought. */
export const rankOf = (piece: Ordnance, bought: Readonly<Record<string, number>> = {}): number =>
  Math.max(piece.issued, Math.min(piece.ranks.length, bought[piece.id] ?? 0));

/** A piece's icon, 16 by 14, as the call menu draws it. */
export function ordnanceIcon(pen: Painter, id: string, x: number, y: number, ink: string): void {
  broughtIcon(pen, id, x, y, ink);
}

/** The same twin jets identify the pack in Orbitals and above the weapon. */
export function boostIcon(pen: Painter, x: number, y: number, ink: string): void {
  ordnanceIcon(pen, 'boost', x, y, ink);
}
