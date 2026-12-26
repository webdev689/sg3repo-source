// Ground floors are real spaces in the lot's frame. The painter, the room's solids and the search points all use
// these cuts. +z faces the street, so a mirror changes which side the furnishings are on but never seals the door.
import type { Find } from '../../../../shared/missionPay.ts';
import type { Solid } from './breakable.ts';
import type { Building } from './cityPlan.ts';
import type { Lot } from './townPlan.ts';
import { random } from './land.ts';

export type Storage = NonNullable<Find['container']>;
export type Fixture = Exclude<Storage, 'satchel' | 'crate'>;
export type Fitting = Fixture | Station | 'partition' | 'car';
export type Use = 'home' | 'office' | 'freight' | 'market' | 'plant';

export interface Room {
  readonly w: number;
  readonly d: number;
  readonly z: number;
  readonly seed: number;
  readonly use: Use;
  readonly height: number;
  readonly door: number;
  readonly dock: boolean;
  readonly fittings: readonly { solid: Solid; type: Fitting }[];
}

const stores: Record<Use, readonly Fixture[]> = {
  home: ['locker', 'cabinet', 'desk'],
  office: ['desk', 'safe', 'cabinet'],
  freight: ['locker', 'locker', 'safe'],
  market: ['cabinet', 'safe', 'desk'],
  plant: ['locker', 'cabinet', 'locker'],
};
export const furniture = {
  locker: [1.26, 2.14],
  desk: [2.1, 0.97],
  cabinet: [1.54, 1.52],
  safe: [1.16, 1.14],
} as const;

// Each pair is a work or living area and its companion. The same choice drives the silhouettes,
// cover heights and the furniture painted on a floor. Only the marked fixture has a search point.
const stations = {
  bunk: [1.42, 2.54, 1.82],
  sofa: [3.65, 1.85, 0.98],
  kitchen: [3.65, 1.85, 1.16],
  switchboard: [3.65, 1, 2.08],
  shelves: [3.65, 1.85, 2.08],
  station: [3.65, 1.85, 1.48],
  pallet: [3.65, 1.85, 1.64],
  counter: [3.65, 1.85, 1.16],
  pump: [3.65, 1.85, 1.84],
} as const;
type Station = keyof typeof stations;
const zones: Record<Use, readonly (readonly [Station, Station])[]> = {
  home: [
    ['bunk', 'kitchen'],
    ['sofa', 'kitchen'],
    ['bunk', 'sofa'],
  ],
  office: [
    ['station', 'shelves'],
    ['station', 'sofa'],
    ['switchboard', 'station'],
  ],
  freight: [
    ['shelves', 'pallet'],
    ['pallet', 'switchboard'],
    ['pallet', 'shelves'],
  ],
  market: [
    ['counter', 'shelves'],
    ['shelves', 'counter'],
    ['counter', 'pallet'],
  ],
  plant: [
    ['pump', 'switchboard'],
    ['switchboard', 'pump'],
    ['pump', 'shelves'],
  ],
};

/** Keep the stairs and their return lane, the cross-aisle to storage, the window bays and the last
 * two metres inside the entrance clear. Longer rooms gain a partition and a second working area.
 * Neither placement nor appearance depends on which storey is now the roof after a collapse. */
export function furnish(
  { w, d, z }: Pick<Room, 'w' | 'd' | 'z'>,
  seed: number,
  use: Use,
  i: number,
  open: boolean,
  form?: Building['form'],
): Room['fittings'] {
  const options = stores[use],
    type = options[(Math.abs(seed) + i) % options.length]!,
    [wide, high] = furniture[type],
    half = w / 2,
    back = z - d / 2,
    front = z + d / 2,
    x = Math.min(half - 1.58, Math.max(2.1, w * 0.23));
  const fittings: { type: Fitting; solid: Solid }[] = [
    {
      type,
      solid: Object.assign([x, back + (open ? 1.4 : 0.84), wide, 0.8, 0, high] as Solid, { storage: type, storey: i }),
    },
  ];
  const roll = random(seed ^ Math.imul(i + 1, 0x2310a27d));
  const [main, other] = zones[use][Math.floor(roll() * zones[use].length)]!;
  const add = (type: Fitting, x: number, at: number, width: number, depth: number, height: number) =>
    fittings.push({ type, solid: [x, at, width, depth, 0, height] });

  if (form === 'parking') {
    // The south-east corner contains the lift. The vehicle silhouettes and dimensions are those on the streets.
    const start = Math.max(back + 5.15, z - 1.36);
    if (half >= 6.8 && start < front - 5.4) {
      add('car', half - 3.12, start, 4.5, 1.86, 1.55);
      if (start + 3 < front - 5.4) add('car', half - 3.12, start + 3, 4.5, 1.86, 1.55);
    }
    if (half > 9.6) add('switchboard', -half + 1.38, z + 1, 1.52, 0.86, 2.08);
    return fittings;
  }
  if (d < 5.5) {
    // A single-room cabin has no flight on its left.
    if (use === 'home') add('bunk', -half + 1.19, back + 1.72, 1.32, 2.36, 1.82);
    return fittings;
  }
  const station = (type: Station, x: number, at: number, span: number, long: number) => {
    const [width, depth, height] = stations[type];
    add(type, x, at, Math.min(span, width), Math.min(long, depth), height);
  };
  const start = back + (open ? 4.12 : 3.52),
    end = front - 2.08;
  // A narrow side bay, or an island pulled away from the windows. The side light stays clear at z - 1.2.
  const span = Math.min(3.65, half - 3.25);
  if (end - start < 1 || span < 1.18) {
    if (w > 7 && end - start >= 0.95) add('switchboard', half - 1.26, end - 0.5, 1.46, 0.82, 2.08);
    return fittings;
  }
  const outer = half - 1.58,
    space = end - start;
  const right = (style: Station, low: number, high: number) => {
    const centre = outer - span / 2;
    const shift = Math.max(0, centre - span / 2 - 1.7);
    const depth = Math.min(3.3, high - low);
    const at = low + depth / 2 + roll() * (high - low - depth);
    const type = style === 'bunk' && depth < 2.12 ? 'sofa' : style;
    station(type, centre - shift * roll() * 0.8, at, span, depth);
  };
  if (space > 6.6) {
    const split = start + space * (0.42 + roll() * 0.16);
    const divided = !open && span > 2.24 && roll() < 0.7;
    const aisle = divided ? 1.17 : 0.66;
    right(main, start, split - aisle);
    right(other, split + aisle, end);
    if (divided) {
      const length = Math.min(outer - 1.65, w * (0.23 + roll() * 0.1));
      add('partition', outer - length / 2, split, length, 0.25, 2.36);
    }
  } else right(main, start, end);

  // Only use the outer left bank when it lies completely beyond the widest possible stair cheek.
  if (half >= 7.85 && (w > 22 || space < 6.6 || open || roll() < 0.41)) {
    const span = Math.min(3.55, half - 6.25);
    const left = -half + 0.63 + span / 2;
    station(other, left, start + space * (0.32 + roll() * 0.36), span, Math.min(space * 0.62, 3.45));
    if (d > 31) station(main, left, back + 2.6, span, 3.05);
  }
  return fittings;
}

/** Any aisles meet in a straight run from the threshold to the lockers. Even off-grid the door spans two navigation
 * samples. The receiving shutter occupies the middle six metres of a dock, leaving staff entrances on both sides. */
function make(w: number, d: number, seed: number, use: Use, height = 3.08, z = 0, dock = false): Room {
  const door = Math.min(w - 0.86, dock ? 14.8 : use === 'freight' ? 6.2 : 4.4);
  const fittings = furnish({ w, d, z }, seed, use, 0, false);
  return { w, d, z, seed, use, height, door, dock, fittings };
}

/** The works must leave enough depth for a flight and both landings, even on short blocks. */
export const turbineDepth = ({ w, d }: Building) =>
  Math.max(9.44, Math.min(19, d - 2 * Math.min(15.5, w * 0.22, d * 0.22) - 8));

export function cityRoom(b: Building): Room | undefined {
  if (b.damage === 3) return;
  const { w, d, seed } = b;
  switch (b.form) {
    case 'spire':
      return make(w - 7, d - 7, seed, 'office', 4.2);
    case 'tower':
    case 'office':
      return make(w, d, seed, 'office');
    case 'row':
      return make(w, d, seed, 'market');
    case 'slab':
      return make(w, d, seed, 'home');
    case 'shed':
      return make(w, d, seed, 'freight', 3.68, 0, b.dock);
    case 'plant': {
      const deep = turbineDepth(b);
      return make(w - 6, deep, seed, 'plant', 3.8, d / 2 - deep / 2 - 2);
    }
    case 'crane':
    case 'crater':
    case 'hall':
    case 'park':
    case 'parking':
    case 'yard':
      return undefined;
  }
}

export function townRoom({ kind, seed }: Lot, [w, d]: readonly [number, number, number]): Room | undefined {
  switch (kind) {
    case 'store':
      return make(w, d, seed, 'market');
    case 'hall':
      return make(w, d, seed, 'office', 3.6);
    case 'workshop':
      return make(w, d, seed, 'freight', 3.06);
    case 'cottage':
    case 'terrace':
      return make(w, d, seed, 'home', 2.94);
    case 'cabin':
      return make(w, d, seed, 'home', 2.76);
    case 'tower':
      return make(7.6, 7.6, seed, 'plant', 2.93);
    case 'canopy':
    case 'garden':
    case 'glasshouse':
    case 'scrap':
    case 'solar':
    case 'stack':
    case 'stall':
    case 'tank':
    case 'tent':
    case 'truck':
      return undefined;
  }
}

export function wallsOf({ w, d, z, height, door }: Room): Solid[] {
  const t = 0.32,
    side = (w - door) / 2;
  const walls: Solid[] = [[0, z - (d - t) / 2, w, t, 0, height]];
  for (const s of [-1, 1])
    walls.push(
      [(s * (w - t)) / 2, z, t, d - 2 * t, 0, height],
      [(s * (door + side)) / 2, z + (d - t) / 2, side, t, 0, height],
    );
  return walls;
}

export function roomSolids(room: Room, top: number): Solid[] {
  const { w, d, z, height, fittings } = room;
  return [
    [0, z, w, d, 0, 0.12],
    Object.assign([0, z, w, d, height, top] as Solid, { ceiling: true }),
    ...wallsOf(room),
    ...fittings.map(({ solid }) => {
      const [x, v, width, depth, low, high] = solid;
      return solid.storage
        ? Object.assign([x, v, width, depth, low + 0.12, high + 0.12] as Solid, { storage: solid.storage, storey: 0 })
        : solid;
    }),
  ];
}

/** Lightweight canopies and tents already have open sides. Their supports and fittings, not the whole footprint, stop
 * movement. The top keeps the whole footprint for fire from above and for the collapse rules. */
export function shelter({ kind, broken }: Lot, [w, d, h]: readonly [number, number, number]): Solid[] | undefined {
  const bits: Solid[] = [
    [0, 0, w, d, 0, 0.12],
    Object.assign(
      [0, 0, w, d, Math.min(kind === 'canopy' ? 4.8 : kind === 'glasshouse' ? 3 : 2.55, h - 0.18), h] as Solid,
      { ceiling: true },
    ),
  ];
  const fit = (x: number, z: number, storage: Fixture) => {
    const [wide, tall] = furniture[storage];
    bits.push(Object.assign([x, z, wide, 0.8, 0.12, tall + 0.12] as Solid, { storage, storey: 0 }));
  };
  switch (kind) {
    case 'tent':
      if (broken) return [[0, 0, w, d, 0, 1.5]];
      fit(0.8, -2.42, 'cabinet');
      bits.push([0, -d / 2 + 0.13, w, 0.26, 0, 2.55], [-1.4, -1, 1, 2.2, 0, 0.65]);
      for (const sign of [-1, 1]) bits.push([sign * (w / 2 - 0.18), 0, 0.36, d, 0, 2.55]);
      return bits;
    case 'glasshouse':
      fit(0, -6.55, 'cabinet');
      for (const sign of [-1, 1]) bits.push([sign * 2.43, 0, 2, d, 0, 1.85]);
      return bits;
    case 'canopy':
      fit(-3.45, -2.9, 'locker');
      for (const s of [-1, 1]) {
        bits.push([s * 2.2, 0, 0.8, 1.1, 0, 2.05]);
        for (const t of [-1, 1]) bits.push([s * 5, t * 3, 0.44, 0.44, 0, 4.8]);
      }
      return bits;
    case 'stall':
      fit(2.55, -0.72, 'safe');
      bits.push([-0.88, 0.64, 5.04, 1.9, 0, 1.45]);
      return bits;
    case 'cabin':
    case 'cottage':
    case 'garden':
    case 'hall':
    case 'scrap':
    case 'solar':
    case 'stack':
    case 'store':
    case 'tank':
    case 'terrace':
    case 'tower':
    case 'truck':
    case 'workshop':
      return undefined;
  }
}

/** The dispatch office at a large yard's street end, beside the gantry. */
export function dispatch(b: Building) {
  if (b.w <= 40) return;
  return { x: -b.w / 2 + 6, room: make(9, 5.4, b.seed, 'office', 3.98, b.d / 2 - 4.4) };
}
