// Where everything in a township or a roadside yard stands, as plain data: the painters, the collision and the chart
// all read this one plan. Local frame of the plot, its road arriving at +z and its ground level at y=0.
import { random, type XZ } from './land.ts';
import type { LandmarkKind } from './settlements.ts';

export type LotKind =
  | 'cottage'
  | 'terrace'
  | 'hall'
  | 'store'
  | 'workshop'
  | 'tower'
  | 'stall'
  | 'garden'
  | 'glasshouse'
  | 'solar'
  | 'tank'
  | 'truck'
  | 'stack'
  | 'scrap'
  | 'tent'
  | 'canopy'
  | 'cabin';

/** Width along the front, depth and height of each kind. */
export const size: Record<LotKind, readonly [number, number, number]> = {
  cottage: [12, 9, 6],
  terrace: [19, 9, 6.6],
  hall: [14, 21, 12],
  store: [13, 10, 6],
  workshop: [15, 12, 7],
  tower: [10, 10, 17],
  stall: [8, 4.8, 3.6],
  garden: [11, 8, 0.7],
  glasshouse: [8, 19, 4.4],
  solar: [13, 5, 2.8],
  tank: [6.6, 6.6, 6.4],
  truck: [9, 3, 3.2],
  stack: [12.4, 5.4, 5.2],
  scrap: [10, 8, 4],
  tent: [6.4, 8.4, 3.2],
  canopy: [13, 9, 5.8],
  cabin: [8, 6, 3.6],
};

export interface Lot extends XZ {
  kind: LotKind;
  /** Turn of the front from +z, as `insetKit` takes it. */
  spin: number;
  seed: number;
  broken: boolean;
  /** Metres above the street datum, on a plot with room for its own footing. */
  rise?: number;
}
export interface Lane {
  line: XZ[];
  /** Half the width that wheels keep clear. */
  half: number;
}
export interface Town {
  radius: number;
  lanes: Lane[];
  lots: Lot[];
  /** The open middle, if it has one. */
  square?: XZ & { radius: number };
}

const axes = (l: Pick<Lot, 'spin'>): [XZ, XZ] => {
  const c = Math.cos(l.spin),
    s = Math.sin(l.spin);
  return [
    { x: c, z: s },
    { x: -s, z: c },
  ];
};
/** Whether two lots come nearer than `gap` metres, measured across their own faces. */
export function clash(a: Lot, b: Lot, gap: number): boolean {
  const own = axes(a),
    other = axes(b);
  return [...own, ...other].every((n) => {
    const half = (l: Lot, [u, v]: [XZ, XZ]) =>
      (size[l.kind][0] * Math.abs(u.x * n.x + u.z * n.z) + size[l.kind][1] * Math.abs(v.x * n.x + v.z * n.z)) / 2;
    return Math.abs((a.x - b.x) * n.x + (a.z - b.z) * n.z) < half(a, own) + half(b, other) + gap;
  });
}
/** Metres from a point to a lane's middle. */
export function offLane({ line }: Lane, x: number, z: number): number {
  let best = Infinity;
  for (let i = 1; i < line.length; i++) {
    const a = line[i - 1]!,
      b = line[i]!,
      dx = b.x - a.x,
      dz = b.z - a.z;
    const t = Math.max(0, Math.min(1, ((x - a.x) * dx + (z - a.z) * dz) / (dx * dx + dz * dz)));
    best = Math.min(best, Math.hypot(x - a.x - t * dx, z - a.z - t * dz));
  }
  return best;
}
/** A lot's corners and the middles of its sides. */
export function rim(l: Lot): XZ[] {
  const [w, d] = size[l.kind],
    [u, v] = axes(l);
  return [-1, 0, 1].flatMap((i) =>
    [-1, 0, 1].map((j) => ({
      x: l.x + (u.x * i * w) / 2 + (v.x * j * d) / 2,
      z: l.z + (u.z * i * w) / 2 + (v.z * j * d) / 2,
    })),
  );
}

function builder(town: Town, seed: number) {
  const fits = (l: Lot, gap: number, verge: number) =>
    rim(l).every(
      (p) =>
        Math.hypot(p.x, p.z) < town.radius - 1.5 &&
        town.lanes.every((lane) => offLane(lane, p.x, p.z) > lane.half + verge) &&
        !(town.square && Math.hypot(p.x - town.square.x, p.z - town.square.z) < town.square.radius),
    ) && !town.lots.some((o) => clash(l, o, o.rise ? 16 : gap));
  const put = (kind: LotKind, x: number, z: number, spin: number, gap = 1.4, verge = 1) => {
    const lot: Lot = { kind, x, z, spin, seed: seed + town.lots.length * 977, broken: false };
    if (!fits(lot, gap, verge)) return false;
    town.lots.push(lot);
    return true;
  };
  return { put };
}

/** Ground between the market plots and a detached house. Each takes a 4 m triangle's diagonal beyond its walls. */
export const plotGap = 11.6;

/** A company town: a street up from the road, a square, two lanes across it and a hall that closes the view. */
export function planTown(
  seed: number,
  radius: number,
  ruined: boolean,
  level?: (x: number, z: number) => number,
): Town {
  const r = random(seed ^ 0x7a11c3);
  const R = radius,
    bend = (r() < 0.5 ? -1 : 1) * (1.5 + 2 * r()),
    bow = (r() - 0.5) * 0.3;
  const back = -R * 0.3,
    fore = R * 0.4;
  const main = (z: number) => bend * Math.sin(((R - z) / R) * 1.3) ** 2;
  const across = (z0: number): Lane => {
    const reach = Math.sqrt(R * R - z0 * z0) - 10;
    return {
      half: 2.4,
      line: Array.from({ length: 13 }, (_, i) => {
        const x = -reach + (reach * i) / 6;
        return { x, z: z0 + bow * (x * x) * (1 / R) };
      }),
    };
  };
  const town: Town = {
    radius,
    lanes: [
      {
        half: 3.6,
        line: Array.from({ length: 13 }, (_, i) => {
          const z = R + ((back - R) * i) / 12;
          return { x: main(z), z };
        }),
      },
      across(fore),
      across(back),
    ],
    lots: [],
    square: { x: main(R * 0.05), z: R * 0.05, radius: Math.min(10, R * 0.16) },
  };
  const { put } = builder(town, seed);
  const hall = back - 16;
  put('hall', main(back), hall, 0);
  const side = r() < 0.5 ? -1 : 1;
  put('tower', main(back) + side * 16, hall - 3, 0);
  // The square's own frontage faces in, and its stalls stand on the open ground.
  const { square } = town;
  if (square) {
    const out = square.radius + 7.4;
    put(side > 0 ? 'store' : 'workshop', square.x + out, square.z, Math.PI / 2, 1, 0);
    put(side > 0 ? 'workshop' : 'store', square.x - out, square.z, -Math.PI / 2, 1, 0);
  }
  // The two spurs between the back and front streets can carry a house each on undisturbed high or low ground.
  // Leave the whole bank clear before offering the rest to the rows and their kitchen gardens.
  if (!ruined && level && radius >= 68) {
    for (const side of [-1, 1]) {
      const x = side * 45,
        z = (back + fore) / 2 + (bow * x * x) / R,
        rise = level(x, z);
      if (rise && put('cottage', x, z, z > 0 ? Math.PI : 0, plotGap, 12)) town.lots.at(-1)!.rise = rise;
    }
  }
  // Then every lane takes houses down both sides, as near its edge as a porch and a step allow.
  const homes = [0, 1].flatMap(() => [...town.lanes]);
  homes.forEach((lane, k) => {
    const hand = k < town.lanes.length ? 1 : -1;
    const [first, last] = [lane.line[0]!, lane.line.at(-1)!];
    const long = Math.hypot(last.x - first.x, last.z - first.z);
    for (let t = 5 + 3 * r(); t < long - 4;) {
      const f = (t / long) * (lane.line.length - 1),
        i = Math.min(lane.line.length - 2, Math.floor(f));
      const a = lane.line[i]!,
        b = lane.line[i + 1]!,
        l = Math.hypot(b.x - a.x, b.z - a.z);
      const ux = (b.x - a.x) / l,
        uz = (b.z - a.z) / l,
        nx = -uz * hand,
        nz = ux * hand;
      const kind: LotKind = r() < 0.3 ? 'terrace' : 'cottage';
      const off = lane.half + 5 + r() * 1.2 + size[kind][1] / 2;
      const x = a.x + (b.x - a.x) * (f - i) + nx * off,
        z = a.z + (b.z - a.z) * (f - i) + nz * off;
      t += put(kind, x, z, Math.atan2(nx, -nz) + (r() - 0.5) * 0.07) ? size[kind][0] * 0.5 + 7 : 1.7;
    }
  });
  for (const { x, z, spin, kind } of [...town.lots]) {
    if (kind !== 'cottage' && kind !== 'terrace') continue;
    const reach = (size[kind][1] + size.garden[1]) / 2 + 1.4;
    put('garden', x + Math.sin(spin) * reach, z - Math.cos(spin) * reach, spin, 0.8);
  }
  // What feeds the town fills the ground that is left, out towards its edge.
  const wants: LotKind[] = ['tank', 'glasshouse', 'solar', 'glasshouse', 'solar', 'truck', 'solar', 'canopy', 'truck'];
  for (const kind of wants)
    for (let i = 0; i < 40; i++) {
      const a = r() * 6.283,
        out = R * (0.5 + 0.44 * r());
      if (put(kind, Math.sin(a) * out, Math.cos(a) * out, Math.round(r() * 3) * 1.5708 + (r() - 0.5) * 0.1, 2)) break;
    }
  if (ruined) {
    const heart = { x: (r() - 0.5) * R * 0.5, z: -R * 0.12 };
    for (const l of town.lots) l.broken = Math.hypot(l.x - heart.x, l.z - heart.z) < R * (0.4 + 0.24 * r());
  }
  return town;
}

export type YardKind = 'depot' | 'camp' | 'array' | 'growers' | 'breakers' | 'market';
export const yardKinds: readonly YardKind[] = ['depot', 'camp', 'array', 'growers', 'breakers', 'market'];
export const yardNames: Readonly<Record<YardKind, string>> = {
  depot: 'Truck depot',
  camp: 'Tents',
  array: 'Solar field',
  growers: 'Greenhouses',
  breakers: 'Scrapyard',
  market: 'Market',
};
const stock: Record<YardKind, readonly (readonly [LotKind, number])[]> = {
  depot: [
    ['canopy', 1],
    ['cabin', 1],
    ['stack', 8],
    ['truck', 4],
  ],
  camp: [
    ['cabin', 1],
    ['tank', 1],
    ['tent', 16],
    ['truck', 2],
  ],
  array: [
    ['cabin', 1],
    ['solar', 16],
  ],
  growers: [
    ['tank', 1],
    ['cottage', 1],
    ['glasshouse', 5],
    ['garden', 4],
  ],
  breakers: [
    ['workshop', 1],
    ['scrap', 7],
    ['truck', 4],
    ['stack', 2],
  ],
  market: [
    ['store', 1],
    ['stall', 11],
    ['truck', 2],
    ['cottage', 1],
  ],
};
/** One trade's yard beside a gate road, in rows either side of its own track. */
export function planYard(kind: YardKind, seed: number, radius: number): Town {
  const r = random(seed ^ 0x33e9d);
  const town: Town = {
    radius,
    lots: [],
    lanes: [{ half: 3, line: [0, 1, 2, 3].map((i) => ({ x: 0, z: radius - (i * radius * 1.5) / 3 })) }],
  };
  const { put } = builder(town, seed);
  for (const [lot, count] of stock[kind]) {
    const [w, d] = size[lot];
    let left = count;
    for (let z = radius - d / 2 - 2; z > -radius && left; z -= d + 2.2)
      for (const hand of r() < 0.5 ? [-1, 1] : [1, -1])
        for (let x = 4.4 + w / 2; x < radius && left; x += w + 1.8)
          if (put(lot, hand * x, z + (r() - 0.5) * 0.8, (r() - 0.5) * 0.06 + (r() < 0.5 ? Math.PI : 0), 1.5)) left--;
  }
  return town;
}

type Settled = {
  readonly town?: Town;
  readonly kind: YardKind | LandmarkKind;
  readonly seed: number;
  readonly radius: number;
};
const plans = new WeakMap<Settled, Town>();
/** The plan of the town or yard at `h`, made once: its seed settles it, and it takes several milliseconds. */
export function planOf(h: Settled): Town {
  if (h.town) return h.town;
  const { kind, seed, radius } = h,
    ruined = kind === 'overrun';
  let plan = plans.get(h);
  if (!plan) {
    plan = ruined || kind === 'village' ? planTown(seed, radius, ruined) : planYard(kind as YardKind, seed, radius);
    plans.set(h, plan);
  }
  return plan;
}
