// What stands about a city lot besides its rooms and is in the way of a body or a round. The painter and the rules both
// read these places, so a stall, a column or a parked car is solid just where it is drawn.
import type { Loose } from './fieldFixtures.ts';
import type { Solid } from './breakable.ts';
import { storey, type Building } from './cityPlan.ts';
import { hash } from './facades.ts';
import { turbineDepth } from './interiors.ts';
import type { XZ } from './land.ts';
import { cityFloors } from './storeys.ts';

const ends = [-1, 1] as const;

/** Where the yard's boxes stand and how many high, in the lot's own frame. */
export function stacks(b: Building): { x: number; z: number; n: number; seed: number }[] {
  const cols = Math.max(1, Math.floor((b.w - 10) / 14.4)),
    rows = Math.max(1, Math.floor((b.d - (b.w > 40 ? 16 : 6)) / 6.6));
  return Array.from({ length: cols * rows }, (_, k) => {
    const i = k % cols,
      j = Math.floor(k / cols);
    return {
      x: -((cols - 1) * 14.4) / 2 + i * 14.4,
      z: -b.d / 2 + 4 + j * 6.6,
      n: Math.floor(hash(b.seed, 8, i, j) * 4.4),
      seed: b.seed + i * 91 + j * 17,
    };
  });
}

/** The gantry over a large yard: where it stands along its rails, the two rails, its four feet, and the lower part of
 *  the legs on them. Further up they lean in over the yard. */
export function gantry(b: Building) {
  if (b.w <= 40) return;
  const x = (b.w / 2) * (hash(b.seed, 10) - 0.5) * 0.8,
    rails = [-b.d / 2 + 1.4, b.d / 2 - 9] as const;
  const four = (out: number, size: [w: number, d: number, low: number, high: number]) =>
    ends.flatMap((s) => rails.map((z): Solid => [x + s * out, z, ...size]));
  return { x, rails, feet: four(4.4, [2.6, 1, 0, 1.1]), legs: four(4.05, [1.2, 0.84, 1.1, 4.2]) };
}

/** How high one floor of a parking deck is over the next, and how many there are under its roof. */
export const decks = { rise: 3.1, count: 4 } as const;
/** The columns of a parking deck run up through every floor of it, but not beside its stairs or through its lift. */
export function deckColumns(b: Building): XZ[] {
  const m = Math.max(2, Math.round(b.w / 6.8)),
    all: XZ[] = [];
  for (let i = 0; i <= m; i++) {
    const x = -b.w / 2 + 0.5 + ((b.w - 1) * i) / m;
    for (const s of [-1, 0, 1]) if (Math.abs(x) >= 6 && (i < m || s < 1)) all.push({ x, z: s * (b.d / 2 - 0.6) });
  }
  return all;
}
/** The cars left in the front bays of each floor, the roof with them. The lift and the bay beside it stay free. */
export function parked(b: Building): { x: number; z: number; floor: number; col: number }[] {
  const all = [];
  for (let floor = 0; floor <= decks.count; floor++)
    for (let i = 0; i < Math.floor(b.w / 3.2) - 1; i++) {
      const x = -b.w / 2 + 3 + i * 3.2;
      if (hash(b.seed, 19, i, floor) > 0.4 || Math.abs(x) < 6.5 || x > b.w / 2 - 6.4) continue;
      const col = [0x7b8583, 0x9c5a3c, 0x3f5b63, 0x5b5f52][Math.floor(hash(b.seed, 20, i, floor) * 4)]!;
      all.push({ x, z: b.d / 2 - 3.4, floor, col });
    }
  return all;
}

/** The columns on the rim of a frame that was never finished, clear of all that stands on its floors, and how many
 *  storeys high each is. */
export function frameColumns(b: Building): (XZ & { floors: number })[] {
  const hw = b.w / 2 - 1.4,
    hd = b.d / 2 - 1.4,
    nx = Math.max(2, Math.round(hw / 3)),
    nz = Math.max(2, Math.round(hd / 3)),
    all = [];
  for (let i = 0; i <= nx; i++)
    for (let k = 0; k <= nz; k++) {
      if (i > 0 && i < nx && k > 0 && k < nz) continue;
      const x = -hw + (2 * hw * i) / nx;
      // The topmost floor is only half laid.
      all.push({ x, z: -hd + (2 * hd * k) / nz, floors: b.floors - Number(x > hw * 0.1) });
    }
  return all;
}
/** The mast of its crane, round the column at one corner of the frame, and how far out its four legs stand. */
export const mast = (b: Building) => ({ x: b.w / 2 - 1.2, z: 1.2 - b.d / 2, top: b.floors * storey + 19, out: 0.9 });
/** The middles of the panels that close a building site to the street, 2.9 m wide each, with a gap for its lorries. */
export function hoarding(b: Building): number[] {
  return Array.from({ length: Math.floor(b.w / 3) }, (_, i) => -b.w / 2 + 1.5 + i * 3).filter((x) => Math.abs(x) > 4);
}

/** How far the market hall's vault reaches either way. */
export const vault = (b: Building) => ({ hw: b.w / 2 - 6, hd: b.d / 2 - 6, ribs: Math.round(b.w / 6.4) });
/** Where each of its ribs stands on the ground, on both sides. */
export function ribFeet(b: Building): XZ[] {
  const { hw, hd, ribs } = vault(b);
  return Array.from({ length: ribs * 2 }, (_, i) => ({
    x: -hw + (2 * hw * (i >> 1)) / ribs,
    z: i % 2 ? hd : -hd,
  }));
}
/** Its stalls in two aisles, clear of the stairs and of the counters that belong to its floor. */
export function stalls(b: Building): (XZ & { k: number; roll: number })[] {
  const { hw, hd } = vault(b),
    taken = cityFloors(b)[0]?.room.fittings.map(({ solid }) => solid) ?? [],
    all = [];
  for (let k = 0; k < Math.floor(hw / 3.4); k++)
    for (const s of ends)
      for (const e of ends) {
        const x = s * (3 + k * 6.4),
          z = e * hd * 0.46;
        if (Math.abs(x) > hw - 3 || Math.abs(x) < 7) continue;
        if (taken.some(([u, v, w, d]) => Math.abs(u - x) < w / 2 + 3.3 && Math.abs(v - z) < d / 2 + 2.1)) continue;
        all.push({ x, z, k, roll: hash(b.seed, 7, k, s + e * 2) });
      }
  return all;
}

/** The piers round the open hall at the foot of the spire. Two sides share the pier at each corner. */
export function piers(b: Building): XZ[] {
  const hw = b.w / 2,
    hd = b.d / 2,
    all: XZ[] = [];
  for (let i = 0; i < 6; i++)
    for (const s of ends) {
      all.push({ x: -hw + 1 + (i * (b.w - 2)) / 5, z: s * (hd - 0.8) });
      if (i % 5) all.push({ x: s * (hw - 0.8), z: -hd + 1 + (i * (b.d - 2)) / 5 });
    }
  return all;
}
/** How far from the spire's middle the sculpture in each basin stands. */
export const basin = 27.5;

/** The settlers' stone in the middle of a park: three leaning slabs, each higher than the last. */
export const stones = [-1, 0, 1].map((i) => ({ x: i * 1.5, high: 8 + i * 2, lean: i * 0.07 }));
/** The rim of the pool round it, and the floor of the bandstand, both too high to step on. */
export const pool = { r: 5.6, top: 0.82 } as const;
export const bandstand = (b: Building) => ({ x: b.w * 0.31, z: 0, r: 4.4, top: 0.9 });
/** The railings along a park's two streets: where each run begins and ends, and the line it stands on. */
export function railings(b: Building): { x0: number; x1: number; z: number }[] {
  const n = Math.floor(b.w / 8) - 1;
  if (n < 2) return [];
  const [from, to] = [6.05, 4 + (n - 1) * 4 + 1.95];
  return ends.flatMap((s) =>
    ends.map((e) => ({ x0: s < 0 ? -to : from, x1: s < 0 ? -from : to, z: e * (b.d / 2 - 0.3) })),
  );
}

/** The stair and lift shaft of a housing slab: proud of the front beside its windows, from over the shops up. An
 *  alley's fire stair hangs on the other side. */
export function shaft(b: Building) {
  const wide = Math.min(3.5, b.w / 2 - 3.7),
    side = b.open[0] === 1 || hash(b.seed, 8) < 0.5 ? 1 : -1;
  return {
    x: side * (3.65 + wide / 2),
    z: b.d / 2 + 0.5,
    wide,
    deep: 1.9,
    foot: 3.6,
    top: (b.damage === 2 ? b.floors - 2 : b.floors) * storey + 2.8,
  };
}

/** A row of freight cases from (x, z), one or two high. */
export function cases(b: Building): { x: number; z: number; high: number }[] {
  const [x, z, n] =
    b.form === 'plant' ? [-b.w / 2 + 5, b.d / 2 - 1.4, 5] : b.w > 26.8 ? [-b.w / 2 + 3.4, b.d / 2 - 3.4, 3] : [0, 0, 0];
  return Array.from({ length: n }, (_, i) => ({ x: x + i * 1.71, z, high: hash(b.seed, 26, i) < 0.45 ? 2 : 1 }));
}

/** A freestanding object owns its own damage. One box per painted fence or hoarding panel
 * keeps an opening local, even in a row that runs the full length of a block. */
type Stock = Solid & {
  id: string;
  loose: Extract<Loose, 'case' | 'stall' | 'sheet' | 'fence'>;
  paint: number;
  k: number;
  roll: number;
};
export const isStock = (solid: Solid): solid is Stock => 'loose' in solid;

export function cityStock(b: Building) {
  const pieces: Stock[] = [];
  const put = (loose: Stock['loose'], box: Solid, paint: number, k = 0, roll = 0) => {
    const id = 'stock-' + b.id + '-' + pieces.length;
    pieces.push(Object.assign(box, { id, loose, paint, k, roll }));
  };
  if (b.damage === 3) return pieces;
  switch (b.form) {
    case 'hall':
      for (const { x, z, k, roll } of stalls(b))
        put('stall', [x, z, 4.4, 2, 0, 1.45], roll < 0.5 ? 0x454949 : 0x6b4b34, k, roll);
      break;
    case 'park':
      for (const { x0, x1, z } of railings(b))
        for (let x = x0 + 1.95; x < x1; x += 4) put('fence', [x, z, 3.9, 0.2, 0, 1.15], 0x454949);
      break;
    case 'crane':
    case 'plant':
      if (b.form === 'crane')
        for (const x of hoarding(b))
          put('sheet', [x, b.d / 2 - 0.2, 2.9, 0.12, 0, 2.3], 0x7e837a, Math.round((x + b.w / 2 - 1.5) / 3));
      for (const [i, { x, z, high }] of cases(b).entries())
        put('case', [x, z, 1.6, 1.24, 0, high * 0.97], i % 3 ? 0x6d7776 : 0xb7663a, i);
      break;
    case 'spire':
    case 'tower':
    case 'office':
    case 'slab':
    case 'row':
    case 'shed':
    case 'yard':
    case 'parking':
    case 'crater':
      break;
  }
  return pieces;
}

/** How far out the basin at the foot of a cooling tower of radius `r` reaches. */
export const basinRim = (r: number) => r + 0.7;
/** The waisted shell over its legs: how high, and there how wide for its radius. */
export const shell = (tall: number) =>
  [
    [3.4, 1],
    [tall * 0.3, 0.8],
    [tall * 0.55, 0.66],
    [tall * 0.78, 0.63],
    [tall, 0.69],
  ] as const;
/** The cooling plant: how wide its two towers are, its hall behind the front, its flues, its tank and its pipe rack. */
export function plant(b: Building) {
  const hw = b.w / 2,
    hd = b.d / 2,
    r = Math.min(15.5, hw * 0.44, hd * 0.44),
    d = turbineDepth(b),
    z = hd - d / 2 - 2,
    back = z - d / 2;
  const rack: number[] = [];
  for (let v = -hd + r; v < back; v += 7) rack.push(v);
  return {
    r,
    d,
    z,
    towers: ends.map((s) => ({ x: s * (hw - r - 1.5), z: -hd + r + 1.5, tall: 47 + 7 * hash(b.seed, 3, s + 1) })),
    flues: [0, 1].map((k) => ({ x: hw - 8 - k * 7, z: back - 3.4, r: 1.7 - k * 0.3, top: 58 - k * 9 })),
    tank: { x: hw - 7, z: back - 12, r: 3.4, top: 8 },
    rack,
  };
}

const post = ({ x, z }: XZ, wide: number, top: number): Solid => [x, z, wide, wide, 0, top];
type Round = XZ & { r: number; low?: number; top: number };
/** A round thing stops a body as the square that shares its corners with it, a little inside its sides. */
const round = ({ x, z, r, top }: Round) => post({ x, z }, r * 1.75, top);
/** A broad one does as four blocks laid across one another, whose corners keep within a hand of its rim. */
const broad = ({ x, z, r, low = 0, top }: Round) =>
  [
    [0.97, 0.42],
    [0.82, 0.66],
    [0.66, 0.82],
    [0.42, 0.97],
  ].map(([u, v]): Solid => [x, z, 2 * r * u!, 2 * r * v!, low, top]);
/** A cooling tower: its basin with the ring of legs in it, and each stretch of its shell, as wide as it is midway. */
const cooler = ({ tall, ...at }: XZ & { tall: number }, r: number) => {
  const rings = shell(tall);
  return [
    ...broad({ ...at, r: basinRim(r), top: rings[0][0] }),
    ...rings.slice(1).flatMap(([top, wide], i) => {
      const [low, under] = rings[i]!;
      return broad({ ...at, r: (r * (under + wide)) / 2, low, top });
    }),
  ];
};

/** All that stands on a lot besides its rooms. New kinds go last, so that no find's place in the list moves. */
export function cover(b: Building): Solid[] {
  const { w, d, form } = b;
  switch (form) {
    case 'plant': {
      const { r, towers, flues, tank, rack } = plant(b);
      return [
        ...towers.flatMap((at) => cooler(at, r)),
        ...flues.map(round),
        round(tank),
        ...rack.flatMap((z) => ends.map((s): Solid => post({ x: -3.4 + s * 1.9, z }, 0.34, 5.4))),
        ...cityStock(b),
      ];
    }
    case 'hall': {
      const { hw, hd } = vault(b);
      return [
        ...ends.flatMap((s) => ends.map((e): Solid => [s * hw, e * hd * 0.6, 0.8, hd * 0.7, 0, 5.6])),
        ...ribFeet(b).map((at) => post(at, 0.8, 7.2)),
        ...cityStock(b),
      ];
    }
    case 'park':
      return [
        ...stones.map(({ x, high }): Solid => [x, 0, 1.1, 1.7, 0, high]),
        ...cityStock(b),
        ...broad({ x: 0, z: 0, ...pool }),
        ...broad(bandstand(b)),
      ];
    case 'crane': {
      const { x, z, top, out } = mast(b);
      return [
        [w / 2 - 2.82, d / 2 - 2.82, 2.8, 2.8, 0, b.floors * storey + 7],
        ...ends.flatMap((s) => ends.map((e) => post({ x: x + s * out, z: z + e * out }, 0.34, top))),
        [x, z, 2.6, 2.6, top, top + 2.4],
        ...frameColumns(b).map((at) => post(at, 0.56, at.floors * storey)),
        ...cityStock(b),
      ];
    }
    case 'parking': {
      const { rise, count } = decks;
      return [
        [w / 2 - 2.2, d / 2 - 2.2, 4, 4, 0, 15.4],
        ...deckColumns(b).map((at) => post(at, 0.55, rise * count)),
        ...parked(b).map(({ x, z, floor }): Solid => [x, z, 1.9, 4.3, floor * rise, floor * rise + 1.5]),
      ];
    }
    case 'spire':
      return [
        ...piers(b).map((at) => post(at, 1.3, 10)),
        ...ends.flatMap((s): Solid[] => [
          [s * basin, 0, 2.2, 2.2, 0, 1.75],
          [s * basin, 0, 0.54, 0.54, 1.75, 5.85],
        ]),
      ];
    case 'yard': {
      const over = gantry(b);
      return over ? [...over.feet, ...over.legs] : [];
    }
    case 'slab': {
      const { x, z, wide, deep, foot, top } = shaft(b);
      return [[x, z, wide, deep, foot, top]];
    }
    case 'crater':
    case 'office':
    case 'row':
    case 'shed':
    case 'tower':
      return [];
  }
}
