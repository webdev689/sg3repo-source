// What stands in a city or a town when whole, once torn open, and as a ruin: the solids the rules are given and the
// shape the painters follow. A building never goes altogether, and most of what a ruin gives up is a way past it.
import { storey, type Building } from './cityPlan.ts';
import { bay } from './buildings.ts';
import { stacks } from './cityYards.ts';
import { cityRuin, heap, lotRuin, TORN as TORN_AT, type Heap } from './ruin.ts';
import { size, type Lot, type LotKind } from './townPlan.ts';

/** `[x, z, width, depth, base, top]` in the building's own frame. */
export type Solid = [number, number, number, number, number, number];

export function solids(b: Building): Solid[] {
  const { w, d, form } = b,
    h = b.floors * storey;
  if (form === 'crater') return [[0, 0, 15, 15, 0, 30]];
  if (b.damage === 3) return [[0, 0, w * 0.94, d * 0.94, 0, 5]];
  switch (form) {
    case 'shed': {
      if (!b.dock) return [[0, 0, w, d, 0, 10]];
      const top = bay.base + bay.height,
        side = (w - bay.width) / 2,
        z = d / 2 - bay.depth / 2;
      return [
        [0, -bay.depth / 2, w, d - bay.depth, 0, 10],
        [0, z, w, bay.depth, top, 10],
        [-(bay.width + side) / 2, z, side, bay.depth, 0, top],
        [(bay.width + side) / 2, z, side, bay.depth, 0, top],
      ];
    }
    case 'tower':
      return [
        [0, 0, w, d, 0, 2 * storey],
        [0, 0, w * 0.8, d * 0.8, 2 * storey, h],
      ];
    case 'spire':
      return [
        [0, 0, w - 7, d - 7, 0, 10],
        [0, 0, w, d, 10, h],
      ];
    case 'plant': {
      const r = Math.min(15.5, w * 0.22, d * 0.22),
        deep = Math.min(19, d - 2 * r - 8);
      return [
        [-(w / 2 - r - 1.5), -d / 2 + r + 1.5, r * 1.75, r * 1.75, 0, 47],
        [w / 2 - r - 1.5, -d / 2 + r + 1.5, r * 1.75, r * 1.75, 0, 47],
        [0, d / 2 - deep / 2 - 2, w - 6, deep, 0, 15],
      ];
    }
    case 'hall':
      return [
        [0, 0, w - 12, d - 12, 7.2, 14],
        ...[-1, 1].flatMap((s): Solid[] =>
          [-1, 1].map((e): Solid => [s * (w / 2 - 6), e * (d / 2 - 6) * 0.6, 0.8, (d / 2 - 6) * 0.7, 0, 5.6]),
        ),
      ];
    case 'yard':
      return stacks(b)
        .filter((s) => s.n > 0)
        .map((s): Solid => [s.x, s.z, 12.1, 2.44, 0, s.n * 2.6]);
    case 'park':
      return [[0, 0, 4.6, 1.8, 0, 8]];
    case 'crane':
      return [
        [0, -(d / 2 - 1.4) * 0.2, 6, 6, 0, h + 7],
        ...Array.from({ length: b.floors }, (_, j): Solid => [
          0,
          0,
          w - 2.8,
          d - 2.8,
          (j + 1) * storey - 0.33,
          (j + 1) * storey,
        ]),
      ];
    case 'parking':
      return Array.from({ length: 4 }, (_, j): Solid => [0, 0, w, d, (j + 1) * 3.1 - 0.18, (j + 1) * 3.1 + 0.18]);
    case 'office':
    case 'slab':
    case 'row':
      return [[0, 0, w, d, 0, h]];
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

/** How many storeys go when a building of each form is torn open. A row or a shed loses its roof alone. */
const goes: Partial<Record<Building['form'], number>> = { tower: 2, slab: 2, office: 1 };

/** How high the walls of a city building stand once it is torn open, and how high the whole of it stood. */
export const reaches = ({ form, floors }: Building): readonly [torn: number, whole: number] =>
  form === 'shed' ? [9.5, 14] : [(floors - (goes[form] ?? 0)) * storey, floors * storey + 4];

/** What a city's building is made of, or null for one that nothing brings down. */
export function breakable(b: Building): Breakable | null {
  const { form, floors } = b;
  if (b.damage === 3 || (form === 'shed' && b.dock)) return null;
  if (form !== 'tower' && form !== 'office' && form !== 'slab' && form !== 'row' && form !== 'shed') return null;
  const kind = form === 'tower' || floors > 12 ? 'tall' : floors > 5 ? 'block' : 'low';
  // One the war has torn already has half the fight left in it.
  const make = b.damage === 2 ? { ...makes[kind], strength: makes[kind].strength / 2 } : makes[kind];
  const torn = solids({ ...b, floors: floors - (goes[form] ?? 0) }),
    whole = b.damage === 2 ? torn : solids(b);
  const pieces: Piece[] = whole.flatMap((solid, i): Piece[] => {
    const after = torn[i]!;
    if (solid.every((value, k) => value === after[k])) return [[solid, WHOLE | TORN]];
    return [
      [solid, WHOLE],
      [after, TORN],
    ];
  });
  if ('stays' in make) return { make, pieces };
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
export function lotOf({ kind, broken, seed }: Lot): Breakable | null {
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
        [whole, WHOLE],
        [heaped(heap([w, d, tall])), TORN | FALLEN],
      ],
    };
  const { stump, bank } = lotRuin(seed, [w, d, tall]);
  return {
    make: broken ? { ...make, strength: make.strength / 2 } : make,
    pieces: [
      [whole, WHOLE],
      [[0, 0, w, d, 0, tall * TORN_AT], TORN],
      [heaped(stump), FALLEN],
      [heaped(bank), FALLEN],
    ],
  };
}
