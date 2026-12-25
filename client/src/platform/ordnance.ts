// The ordnance a vessel sends down, by kind: what each is, and what each of its ranks gives. The rules hold the same
// numbers and sell the same ranks (`crates/mission/src/refit.rs`).
import { broughtIcon } from './ordnanceIcons.ts';
import { C, type Painter } from './portrait/painter.ts';

/** What unlocking a piece of ordnance costs, Alloy, then each rank after its first. */
export const RANK_ALLOY = [8, 2, 4, 6] as const;

/** The kinds, each with the module whose levels open its higher ranks, by its place in `modules`. */
export const ordnanceKinds = [
  { id: 'equipment', name: 'Equipment', module: 0 },
  { id: 'vehicles', name: 'Vehicles', module: 0 },
  { id: 'supply', name: 'Supply drops', module: 1 },
  { id: 'airstrikes', name: 'Airstrikes', module: 2 },
  { id: 'orbital', name: 'Heavy orbital support', module: 2 },
] as const;

/** What a rank gives: the seconds between two calls, and the calls a mission allows, where the rank sets them. A
 *  strike the Fletcher flies has passes instead, and the seconds the jet then takes to rearm. */
export interface Rank {
  readonly wait?: number;
  readonly calls?: number;
  readonly passes?: number;
  readonly rearm?: number;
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
/** The Fletcher away to rearm, seconds. */
const rearm = 150;
/** A vehicle comes down as often as another, whichever it is. */
const motor = { kind: 'vehicles', tint: '#d9b27a', ranks: [{ wait: 420, calls: 3 }], issued: 0 } as const;

export const ordnance: readonly Ordnance[] = [
  {
    ...{ id: 'gatling', name: 'Gatling', kind: 'equipment', tint: C.gold, ranks: [{ wait: 480 }], issued: 1 },
    about: 'A heavy gun, sent down loaded. Anyone in the squad can pick it up.',
  },
  {
    ...{ id: 'boost', name: 'Boost pack', kind: 'equipment', tint: boostTint, ranks: [{ wait: 480 }], issued: 1 },
    about: 'A jet pack for the Starfarer who calls it. Jump again in midair to boost.',
  },
  {
    ...{
      id: 'flamethrower',
      name: 'Flamethrower',
      kind: 'equipment',
      tint: '#ff9a3c',
      ranks: [{ wait: 480 }],
      issued: 0,
    },
    about: 'Burns a crowd up close, and the ground they have to cross.',
  },
  {
    ...{ id: 'lobber', name: 'Lobber', kind: 'equipment', tint: '#f3d288', ranks: [{ wait: 480 }], issued: 0 },
    about: 'A six-shot grenade launcher. It breaks up a group behind cover.',
  },
  {
    ...{ id: 'pack', name: 'Ordnance Pack', kind: 'equipment', tint: C.teal, ranks: [{ wait: 480 }], issued: 0 },
    about: 'Four refills for the ordnance weapon you carry. Nothing else in the field fills one.',
  },
  {
    ...{ ...motor, id: 'panther', name: 'Panther' },
    about: 'A fast armored car: a driver, a gunner on its roof and two riders.',
  },
  {
    ...{ ...motor, id: 'meerkatAuto', name: 'Meerkat Autocannon' },
    about: 'A tank for one. Its autocannon fires fast, and heats up.',
  },
  {
    ...{ ...motor, id: 'meerkatCannon', name: 'Meerkat Cannon' },
    about: 'A tank for one. Its cannon fires one heavy shell every two seconds.',
  },
  {
    ...{ ...motor, id: 'meerkatLauncher', name: 'Meerkat Launcher' },
    about: 'A tank for one. Its launcher drops grenades behind cover.',
  },
  {
    ...{ id: 'supply', name: 'Field supplies', kind: 'supply', tint: '#93e4b5', issued: 1 },
    about: 'A crate that fills your primary weapon and your frags, and heals 40.',
    ranks: [{ wait: 18 }, { wait: 15 }, { wait: 12 }, { wait: 9 }],
  },
  {
    ...{ id: 'artillery', name: 'Artillery Strike', kind: 'airstrikes', tint: hot, issued: 1 },
    about: 'The Fletcher flies in low and drops one heavy bomb.',
    ranks: [
      { passes: 1, rearm },
      { passes: 1, rearm: 120 },
      { passes: 2, rearm: 120 },
      { passes: 2, rearm: 90 },
    ],
  },
  {
    ...{ id: 'strafe', name: 'Strafing Run', kind: 'airstrikes', tint: hot, issued: 0 },
    about: 'The Fletcher rakes a strip of ground with its two guns.',
    ranks: [{ passes: 4, wait: 15, rearm }],
  },
  {
    ...{ id: 'beam', name: 'Tactical Beam', kind: 'airstrikes', tint: '#86e6f5', issued: 0 },
    about: 'Your own vessel burns the ground from orbit and hunts the enemies near it.',
    ranks: [{ wait: 300, calls: 3 }],
  },
  {
    ...{ id: 'barrage', name: 'Orbital Barrage', kind: 'orbital', tint: hot, issued: 0 },
    about: 'Fifteen shells from your vessel, scattered over a wide ring.',
    ranks: [{ wait: 240 }],
  },
  {
    ...{ id: 'walking', name: 'Walking Barrage', kind: 'orbital', tint: hot, issued: 0 },
    about: 'Fifteen shells from your vessel. Each salvo lands farther from you.',
    ranks: [{ wait: 240 }],
  },
  {
    ...{ id: 'railcannon', name: 'Railcannon', kind: 'orbital', tint: hot, issued: 0 },
    about: 'One shot from your vessel at the biggest enemy near the beacon.',
    ranks: [{ wait: 180 }],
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
  ...[
    'gatling',
    'supply',
    'strike',
    'boost',
    'artillery',
    'strafe',
    'beam',
    'barrage',
    'walking',
    'railcannon',
    'flamethrower',
    'lobber',
    'pack',
  ],
  ...['panther', 'meerkatAuto', 'meerkatCannon', 'meerkatLauncher'],
];
/** The piece the rules call by this number. */
export const pieceOf = (slot: number): Ordnance | undefined =>
  [...ordnance, kinetic].find(({ id }) => id === numbered[slot - 1]);

/** The rank a commander has `piece` at, from what their file says they bought. */
export const rankOf = (piece: Ordnance, bought: Readonly<Record<string, number>> = {}): number =>
  Math.max(piece.issued, Math.min(piece.ranks.length, bought[piece.id] ?? 0));

/** A piece's icon, 16 by 14, as the call menu draws it. */
export function ordnanceIcon(pen: Painter, id: string, x: number, y: number, ink: string): void {
  const { box, line } = pen;
  if (id === 'supply') {
    box(x, y + 2, 16, 3, C.blue);
    box(x + 1, y + 5, 14, 8, '#425866');
    for (const i of [2, 12]) box(x + i, y + 2, 2, 11, '#8699a1');
    box(x + 5, y + 8, 6, 2, ink);
    box(x + 7, y + 6, 2, 6, ink);
  } else if (id === 'strike') {
    for (const i of [0, 5, 10]) {
      line(x + i, y + 9, x + i + 4, y + 1, ink);
      line(x + i + 1, y + 9, x + i + 5, y + 1, ink);
      box(x + i, y + 9, 3, 1, ink);
    }
    box(x, y + 12, 13, 1, C.cloud);
    box(x + 4, y + 11, 6, 1, C.hot);
  } else if (id === 'boost') boostIcon(pen, x, y, ink);
  else if (id === 'gatling') {
    for (const row of [4, 7]) box(x + 8, y + row, 8, 2, '#8699a1');
    box(x + 12, y + 3, 1, 7, '#647689');
    box(x + 2, y + 3, 7, 7, ink);
    box(x + 4, y + 1, 4, 1, C.blue);
    box(x, y + 5, 2, 6, '#647689');
    box(x + 5, y + 10, 2, 3, '#647689');
  } else broughtIcon(pen, id, x, y, ink);
}

/** The same twin jets identify the pack in Orbitals and above the weapon. */
export function boostIcon(pen: Painter, x: number, y: number, ink: string): void {
  const { box, mask } = pen;
  box(x + 5, y + 1, 6, 9, '#647689');
  box(x + 6, y + 2, 4, 7, '#293643');
  mask(x + 6, y + 2, ['.##.', '#..#', '....', '.##.', '#..#'], ink);
  for (const i of [0, 11]) {
    box(x + i + 1, y + 2, 3, 8, C.blue);
    box(x + i, y + 7, 5, 2, ink);
    box(x + i + 1, y + 11, 3, 1, ink);
    box(x + i + 2, y + 13, 1, 1, ink);
  }
}
