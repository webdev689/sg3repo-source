// What stands in a city or a town when whole, once torn open, and as a ruin: the solids the rules are given and the
// shape the painters follow. A building never goes altogether, and most of what a ruin gives up is a way past it.
import { storey, type Building } from './cityPlan.ts';
import { dispatch, shelter, type Fixture } from './interiors.ts';
import { cityFloors, dispatchFloors, floorSolids, lostFloors, shedHeight, townFloors } from './storeys.ts';
import { stacks } from './cityYards.ts';
import { cityRuin, heap, lotRuin, type Heap } from './ruin.ts';
import { size, type Lot, type LotKind } from './townPlan.ts';

/** `[x, z, width, depth, base, top]` in the building's own frame. */
export type Solid = [number, number, number, number, number, number] & {
  storage?: Fixture;
  storey?: number;
  ceiling?: boolean;
  /** Direction of ascent along the local z axis. */
  stair?: 1 | -1;
};

/** Metadata that travels with a lot's solids, including lots that do not collapse. */
export interface InteriorPart {
  building?: string;
  storage?: Fixture;
  storageY?: number;
  storey?: number;
  ceiling?: boolean;
  stair?: 1 | -1;
}

export function interiorPart(of: string, part: Solid, ground = 0): InteriorPart {
  const bits: InteriorPart = { building: of };
  if (part.storage) {
    bits.storage = part.storage;
    bits.storageY = ground + part[4];
    bits.storey = part.storey ?? 0;
  }
  if (part.ceiling) bits.ceiling = true;
  if (part.stair) bits.stair = part.stair;
  return bits;
}

export function solids(b: Building): Solid[] {
  const { w, d, form } = b,
    h = b.floors * storey;
  if (form === 'crater') return [[0, 0, 15, 15, 0, 30]];
  if (b.damage === 3) return [[0, 0, w * 0.94, d * 0.94, 0, 5]];
  const rooms = () => floorSolids(cityFloors(b));
  switch (form) {
    case 'plant': {
      const r = Math.min(15.5, w * 0.22, d * 0.22);
      return [
        ...rooms(),
        [-(w / 2 - r - 1.5), -d / 2 + r + 1.5, r * 1.75, r * 1.75, 0, 47],
        [w / 2 - r - 1.5, -d / 2 + r + 1.5, r * 1.75, r * 1.75, 0, 47],
      ];
    }
    case 'hall':
      return [
        ...rooms(),
        ...[-1, 1].flatMap((s): Solid[] =>
          [-1, 1].map((e): Solid => [s * (w / 2 - 6), e * (d / 2 - 6) * 0.6, 0.8, (d / 2 - 6) * 0.7, 0, 5.6]),
        ),
      ];
    case 'yard': {
      const office = dispatch(b);
      const yard = stacks(b)
        .filter((s) => s.n > 0)
        .map((s): Solid => [s.x, s.z, 12.1, 2.44, 0, s.n * 2.6]);
      if (office)
        for (const part of floorSolids(dispatchFloors(office.room))) {
          part[0] += office.x;
          yard.push(part);
        }
      return yard;
    }
    case 'park':
      return [[0, 0, 4.6, 1.8, 0, 8]];
    case 'crane':
      return [...rooms(), [w / 2 - 2.82, d / 2 - 2.82, 2.8, 2.8, 0, h + 7]];
    case 'parking':
      return [...rooms(), [w / 2 - 2.2, d / 2 - 2.2, 4, 4, 0, 15.4]];
    case 'shed':
    case 'tower':
    case 'spire':
    case 'office':
    case 'slab':
    case 'row':
      return rooms();
  }
}

/** How far down a building is: 0 whole, 1 torn open, 2 fallen. */
export type Stage = 0 | 1 | 2;
/** At which stages a solid stands, a bit for each. */
export const [WHOLE, TORN, FALLEN] = [1, 2, 4];
export const standsAt = (stages: number, stage: Stage) => (stages & (1 << stage)) > 0;

/** What a building can take, as `building.rs` counts it: its strength, and the least blow it feels. `metal` is a car.
 *  One that `stays` is torn open and never brought down. */
export interface Make {
  readonly strength: number;
  readonly least: number;
  readonly metal?: boolean;
  readonly stays?: boolean;
}
export type Piece = readonly [solid: Solid, stages: number];
export interface Breakable {
  readonly make: Make;
  readonly pieces: readonly Piece[];
}

/** An Artillery Strike hits for 40, a barrage's shell for 16, a cannon for 10, a grenade launcher for 8 and a grenade
 *  for 6: `collapse.rs` has them all. */
export const makes = {
  home: { strength: 24, least: 7 },
  hut: { strength: 12, least: 6 },
  frame: { strength: 6, least: 4 },
  low: { strength: 40, least: 8 },
  block: { strength: 60, least: 8 },
  tall: { strength: 60, least: 8, stays: true },
  car: { strength: 10, least: 2, metal: true, stays: true },
} as const satisfies Record<string, Make>;

/** A parked car: its wreck is as much in the way as it was. */
export const carOf = (wreck: boolean, [w, h, d]: readonly [number, number, number]): Breakable | null =>
  wreck ? null : { make: makes.car, pieces: [[[0, 0, w, d, 0, h], WHOLE | TORN | FALLEN]] };

const heaped = ([x, z, w, d, high]: Heap): Solid => [x, z, w, d, 0, high];

/** A find stores the index of its own solid. Removing a sill or adding a rail must never renumber a
 * surviving cupboard. Match across the entire plan, consuming each identical solid at most once.
 * The original order (with the foundation first) also defines the building in the room's damage report. */
function staged(whole: Solid[], torn: Solid[]): Piece[] {
  const key = (part: Solid) => [part.join(','), part.storage, part.storey, part.stair, part.ceiling].join('/');
  const available = new Map<string, number[]>();
  for (const [index, part] of torn.entries()) {
    const name = key(part);
    const group = available.get(name);
    if (group) group.push(index);
    else available.set(name, [index]);
  }
  const shared = new Set<number>();
  const pieces = whole.map((part): Piece => {
    const index = available.get(key(part))?.pop();
    if (index === undefined) return [part, WHOLE];
    shared.add(index);
    return [part, WHOLE | TORN];
  });
  for (const [index, part] of torn.entries()) if (!shared.has(index)) pieces.push([part, TORN]);
  return pieces;
}

/** How high the walls of a city building stand once it is torn open, and how high the whole of it stood. */
export const reaches = (b: Building): readonly [torn: number, whole: number] => {
  const height = b.form === 'shed' ? shedHeight(b) : b.floors * storey;
  return [height - lostFloors(b.form) * storey, height + 4];
};

/** What a city's building is made of, or null for one that nothing brings down. */
export function breakable(b: Building): Breakable | null {
  const { form, floors } = b;
  if (b.damage === 3) return null;
  if (form !== 'tower' && form !== 'office' && form !== 'slab' && form !== 'row' && form !== 'shed') return null;
  const kind = form === 'tower' || floors > 12 ? 'tall' : floors > 5 ? 'block' : 'low';
  // One the war has torn already has half the fight left in it.
  const make = b.damage === 2 ? { ...makes[kind], strength: makes[kind].strength / 2 } : makes[kind];
  // A dock has a separately destructible shutter. Its supports stay in place even when its roof goes.
  const stays = 'stays' in make || b.dock;
  if (stays && b.damage === 2) return null;
  const whole = solids(b);
  const pieces = staged(whole, b.damage === 2 ? whole : solids({ ...b, damage: 2 }));
  if (stays) return { make: { ...make, stays: true }, pieces };
  const { stump, bank } = cityRuin(b, storey);
  pieces.push([heaped(stump), FALLEN], [heaped(bank), FALLEN]);
  return { make, pieces };
}

/** What each kind of lot is: a home of masonry, a hut, or a light frame that a grenade brings down. */
const build: Partial<Record<LotKind, 'home' | 'hut' | 'frame'>> = {
  cottage: 'home',
  terrace: 'home',
  store: 'home',
  workshop: 'home',
  cabin: 'hut',
  stall: 'frame',
  glasshouse: 'frame',
  solar: 'frame',
  tent: 'frame',
  canopy: 'frame',
};
/** The box a lot fills, in its own frame: its width, its depth and its height. */
export const bulk = (kind: LotKind): readonly [number, number, number] => {
  const [w, d, tall] = size[kind];
  return [w * 0.86, d * 0.8, tall];
};
/** What a town's lot is made of, or null for one that nothing brings down. */
export function lotOf(lot: Lot): Breakable | null {
  const { kind, broken, seed } = lot;
  const [w, d, tall] = bulk(kind);
  if (kind === 'truck') return carOf(broken, [w, tall, d]);
  const own = build[kind];
  if (!own) return null;
  const whole: Solid = [0, 0, w, d, 0, tall];
  const make = makes[own];
  if (own === 'frame')
    return {
      make,
      pieces: [
        ...(shelter(lot, [w, d, tall]) ?? [whole]).map((part): Piece => [part, WHOLE]),
        [heaped(heap([w, d, tall])), TORN | FALLEN],
      ],
    };
  const rooms = townFloors(lot, [w, d, tall]);
  const standing = rooms.length
    ? staged(floorSolids(rooms), floorSolids(townFloors(lot, [w, d, tall], true)))
    : [[whole, WHOLE | TORN] as Piece];
  const { stump, bank } = lotRuin(seed, [w, d, tall]);
  return {
    make: broken ? { ...make, strength: make.strength / 2 } : make,
    pieces: [...standing, [heaped(stump), FALLEN], [heaped(bank), FALLEN]],
  };
}
