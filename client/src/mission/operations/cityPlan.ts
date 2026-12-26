// A city's street plan, as data. The painters, the contact volumes, the region's roads and the survey map all read
// this one plan, so a wall, a door or a car is never in two places. Local metres: +z is the south gate, y=0 the street.
import { cl } from '../field/kit.ts';
import { random, type XZ } from './land.ts';

export type Rect = { x0: number; x1: number; z0: number; z1: number };
export type Ward = 'exchange' | 'housing' | 'industry' | 'market' | 'freight';
export type Form =
  | 'spire'
  | 'tower'
  | 'office'
  | 'slab'
  | 'row'
  | 'shed'
  | 'hall'
  | 'plant'
  | 'yard'
  | 'park'
  | 'crane'
  | 'parking'
  | 'crater';
export type Rank = 'avenue' | 'collector' | 'lane' | 'wall';
/** Compass order used by every side list: +z, -x, -z, +x. A building with spin `q` faces side `q`. */
export type Quarter = 0 | 1 | 2 | 3;
export interface Building extends XZ {
  id: number;
  /** Along its front, then away from it. */
  w: number;
  d: number;
  spin: Quarter;
  floors: number;
  form: Form;
  ward: Ward;
  seed: number;
  /** 0 sound, 1 scorched, 2 its top torn away, 3 fallen. */
  damage: 0 | 1 | 2 | 3;
  /** What each side looks on, in the building's own order: front, right, back, left. 2 street, 1 alley, 0 neighbour. */
  open: readonly number[];
  dock: boolean;
}
export interface Block extends Rect {
  id: number;
  ward: Ward;
  alleys: Rect[];
  buildings: Building[];
}
export interface Street extends Rect {
  along: 'x' | 'z';
  rank: Rank;
}
export interface Gate extends XZ {
  name: string;
  /** Along the wall, clockwise. The road leaves across it. */
  yaw: number;
}
export type CarKind = 'car' | 'van' | 'truck' | 'bus';
export const carSize: Record<CarKind, readonly [number, number, number]> = {
  car: [4.5, 1.4, 1.86],
  van: [5.6, 2.2, 2.1],
  truck: [8.4, 3.2, 2.5],
  bus: [12, 3.2, 2.6],
};

export interface Car extends XZ {
  yaw: number;
  kind: CarKind;
  paint: number;
  wreck: boolean;
}
export interface Ramp extends Rect {
  /** Heights at z0 and z1. */
  from: number;
  to: number;
}
export type City = {
  seed: number;
  half: XZ;
  inner: XZ;
  centre: XZ;
  plaza: Rect;
  streets: Street[];
  blocks: Block[];
  /** South, east, north, west: clockwise by the wall. */
  gates: readonly [Gate, Gate, Gate, Gate];
  /** A second wall inside the first, with gates of its own. */
  keep?: Pick<City, 'gates' | 'half'>;
  /** The sunken freight line: its bed, the streets that bridge it and the two ways down. */
  cut: Rect & { depth: number; bridges: Rect[]; ramps: Ramp[] };
  /** The elevated line: its piers, its station and the span that fell. */
  line: { x: number; z0: number; z1: number; deck: number; piers: number[]; stop: [number, number]; gap: number };
  scar: XZ & { r: number };
  cars: Car[];
  rails: (XZ & { yaw: number })[];
};

export const storey = 3.76;
export const walk = 3;
export const width = { avenue: 22, collector: 15, lane: 11, wall: 13 } as const;
const cutWidth = 26,
  cutDepth = 7.5;

export const spanX = (r: Rect) => r.x1 - r.x0;
export const spanZ = (r: Rect) => r.z1 - r.z0;
export const middle = (r: Rect): XZ => ({ x: (r.x0 + r.x1) / 2, z: (r.z0 + r.z1) / 2 });
export const inside = (r: Rect, x: number, z: number, m = 0) =>
  x > r.x0 - m && x < r.x1 + m && z > r.z0 - m && z < r.z1 + m;
/** The building's footprint on the plan's own axes. */
export const footprint = (b: Building): Rect => {
  const [w, d] = b.spin % 2 ? [b.d, b.w] : [b.w, b.d];
  return { x0: b.x - w / 2, x1: b.x + w / 2, z0: b.z - d / 2, z1: b.z + d / 2 };
};
/** How far a point lies outside a rectangle of half extents `half`. */
export const outside = (half: XZ, x: number, z: number) =>
  Math.hypot(Math.max(0, Math.abs(x) - half.x), Math.max(0, Math.abs(z) - half.z));

/** Street level, or the bed of the freight cut. Below a bridge the height asked from picks the deck or the bed. */
export function cityGround({ cut, inner }: City, x: number, z: number, from = 0): number {
  if (x <= cut.x0 || x >= cut.x1 || Math.abs(z) >= inner.z) return 0;
  if (from > -1.4 && cut.bridges.some((b) => z > b.z0 && z < b.z1)) return 0;
  const ramp = cut.ramps.find((r) => inside(r, x, z));
  if (ramp) return ramp.from + ((ramp.to - ramp.from) * (z - ramp.z0)) / spanZ(ramp);
  return -cut.depth;
}

const kinds: Record<Ward, readonly Form[]> = {
  exchange: ['tower', 'office', 'tower'],
  housing: ['slab', 'slab', 'office', 'slab', 'row'],
  market: ['row', 'row', 'slab', 'row', 'office'],
  industry: ['shed', 'shed', 'office', 'shed'],
  freight: ['shed', 'shed', 'yard', 'office'],
};

function storeys(form: Form, ward: Ward, near: number, roll: number) {
  if (form === 'tower') return Math.round(9 + 13 * near + 6 * roll);
  if (form === 'office') return Math.round((ward === 'exchange' ? 6 + 5 * near : 3) + 3 * roll);
  if (form === 'slab') return Math.round((ward === 'housing' ? 6 : 4) + 4 * near + 3 * roll);
  if (form === 'row') return 3 + Math.floor(2.4 * roll);
  return 3;
}

/** The same seed and scale always give the same streets, lots and doors. */
export function planCity(seed: number, scale = 1): City {
  const r = random(seed ^ 0x735f307);
  const half = { x: Math.round(236 * scale), z: Math.round(204 * scale) },
    inner = { x: half.x - 17, z: half.z - 17 };
  const centre = { x: Math.round(4 + 20 * r()), z: Math.round((r() - 0.5) * 30) };
  const plaza = { x0: centre.x - 40, x1: centre.x + 40, z0: centre.z - 38, z1: centre.z + 38 };
  const side = width.collector,
    ax = width.avenue / 2;
  const west = plaza.x0 - side,
    east = plaza.x1 + side,
    north = plaza.z0 - side,
    south = plaza.z1 + side;
  const cut = { x0: west - cutWidth, x1: west, z0: -inner.z, z1: inner.z, depth: cutDepth };
  const jog = () => Math.round((r() - 0.5) * 16);
  const at = { north: centre.x + jog(), south: centre.x + jog(), east: centre.z + jog(), west: centre.z + jog() };

  const streets: Street[] = [];
  const street = (rank: Rank, along: 'x' | 'z', x0: number, x1: number, z0: number, z1: number) =>
    streets.push({ rank, along, x0, x1, z0, z1 });
  const lip = half.x - 4,
    foot = half.z - 4;
  street('wall', 'x', -lip, lip, -foot, -inner.z);
  street('wall', 'x', -lip, lip, inner.z, foot);
  street('wall', 'z', -lip, -inner.x, -inner.z, inner.z);
  street('wall', 'z', inner.x, lip, -inner.z, inner.z);
  street('collector', 'x', -inner.x, inner.x, north, plaza.z0);
  street('collector', 'x', -inner.x, inner.x, plaza.z1, south);
  for (const [x0, x1] of [
    [west, plaza.x0],
    [plaza.x1, east],
  ] as const) {
    street('collector', 'z', x0, x1, -inner.z, north);
    street('collector', 'z', x0, x1, plaza.z0, plaza.z1);
    street('collector', 'z', x0, x1, south, inner.z);
  }
  street('avenue', 'z', at.north - ax, at.north + ax, -inner.z, north);
  street('avenue', 'z', at.south - ax, at.south + ax, south, inner.z);
  street('avenue', 'x', east, inner.x, at.east - ax, at.east + ax);
  street('avenue', 'x', -inner.x, west, at.west - ax, at.west + ax);

  const blocks: Block[] = [];
  const split = (a: number, b: number) => Math.round(a + (b - a) * (0.42 + 0.16 * r()));
  // Halve a ward along its longer side until every block is a short walk round. Junctions stagger by themselves.
  function divide(rect: Rect, ward: Ward) {
    const w = spanX(rect),
      d = spanZ(rect);
    if (Math.max(w, d) < 86) {
      blocks.push({ ...rect, id: blocks.length, ward, alleys: [], buildings: [] });
      return;
    }
    const gap = width.lane / 2;
    if (w > d) {
      const x = split(rect.x0, rect.x1);
      street('lane', 'z', x - gap, x + gap, rect.z0, rect.z1);
      divide({ ...rect, x1: x - gap }, ward);
      divide({ ...rect, x0: x + gap }, ward);
    } else {
      const z = split(rect.z0, rect.z1);
      street('lane', 'x', rect.x0, rect.x1, z - gap, z + gap);
      divide({ ...rect, z1: z - gap }, ward);
      divide({ ...rect, z0: z + gap }, ward);
    }
  }
  const flip = r() < 0.5,
    turn = r() < 0.5;
  const [nw, sw]: Ward[] = flip ? ['industry', 'freight'] : ['freight', 'industry'];
  const [ne, se]: Ward[] = turn ? ['housing', 'market'] : ['market', 'housing'];
  divide({ x0: -inner.x, x1: cut.x0, z0: -inner.z, z1: north }, nw!);
  divide({ x0: -inner.x, x1: cut.x0, z0: south, z1: inner.z }, sw!);
  divide({ x0: east, x1: inner.x, z0: -inner.z, z1: north }, ne!);
  divide({ x0: east, x1: inner.x, z0: south, z1: inner.z }, se!);
  // The avenues' own frontages, one lot deep, step up towards the plaza.
  divide({ x0: plaza.x0, x1: at.north - ax, z0: -inner.z, z1: north }, 'exchange');
  divide({ x0: at.north + ax, x1: plaza.x1, z0: -inner.z, z1: north }, 'exchange');
  divide({ x0: plaza.x0, x1: at.south - ax, z0: south, z1: inner.z }, 'exchange');
  divide({ x0: at.south + ax, x1: plaza.x1, z0: south, z1: inner.z }, 'exchange');
  divide({ x0: east, x1: inner.x, z0: plaza.z0, z1: at.east - ax }, 'exchange');
  divide({ x0: east, x1: inner.x, z0: at.east + ax, z1: plaza.z1 }, 'exchange');
  divide({ x0: -inner.x, x1: cut.x0, z0: plaza.z0, z1: at.west - ax }, 'exchange');
  divide({ x0: -inner.x, x1: cut.x0, z0: at.west + ax, z1: plaza.z1 }, 'exchange');

  const reach = (b: Rect) => Math.hypot(middle(b).x - centre.x, middle(b).z - centre.z);
  const pick = (ward: Ward, far: boolean) =>
    blocks.filter((b) => b.ward === ward).sort((a, b) => (reach(a) - reach(b)) * (far ? -1 : 1))[0]!;
  // Each ward keeps one block for the thing it is known by. The scar takes the housing block furthest from the plaza.
  const whole = new Map<number, Form>([
    [pick('industry', true).id, 'plant'],
    [pick('market', false).id, 'hall'],
    [pick('freight', false).id, 'yard'],
    [pick('housing', false).id, 'park'],
    [pick('housing', true).id, 'crater'],
  ]);
  const ruin = middle(pick('housing', true));
  const scar = { x: ruin.x + (r() - 0.5) * 8, z: ruin.z + (r() - 0.5) * 8, r: 58 };

  let count = 0;
  function raise(b: Block, rect: Rect, sides: number[], form: Form): Building {
    const { x, z } = middle(rect);
    const best = Math.max(...sides);
    const fronts = ([0, 1, 2, 3] as Quarter[]).filter((k) => sides[k] === best);
    const spin = fronts[Math.floor(r() * fronts.length)]!;
    const w = spin % 2 ? spanZ(rect) : spanX(rect),
      d = spin % 2 ? spanX(rect) : spanZ(rect);
    const near = cl(1 - Math.hypot(x - centre.x, z - centre.z) / (250 * scale));
    const fall = Math.hypot(x - scar.x, z - scar.z) / scar.r;
    const hurt = fall < 0.78 ? 3 : fall < 1.12 ? 2 : fall < 1.6 || r() < 0.09 ? 1 : 0;
    return {
      id: ++count,
      x,
      z,
      w,
      d,
      spin,
      form,
      ward: b.ward,
      floors: storeys(form, b.ward, near, r()),
      seed: (seed + count * 7919) | 0,
      damage: hurt,
      open: [0, 3, 2, 1].map((k) => sides[(spin + k) % 4]!),
      dock: form === 'shed' && r() < 0.62,
    };
  }
  // Cut a block into lots. Every lot keeps a door on a street or an alley, so no building is landlocked.
  function parcel(b: Block, rect: Rect, sides: number[]) {
    const w = spanX(rect),
      d = spanZ(rect);
    const limit = b.ward === 'industry' || b.ward === 'freight' ? 42 : 29;
    if (Math.max(w, d) > limit && Math.max(w, d) > 30) {
      const [first, second] = [sides.slice(), sides.slice()];
      if (w > d) {
        const x = split(rect.x0, rect.x1);
        first[3] = second[1] = 0;
        parcel(b, { ...rect, x1: x }, first);
        parcel(b, { ...rect, x0: x }, second);
      } else {
        const z = split(rect.z0, rect.z1);
        first[0] = second[2] = 0;
        parcel(b, { ...rect, z1: z }, first);
        parcel(b, { ...rect, z0: z }, second);
      }
      return;
    }
    const near = cl(1 - reach(rect) / (250 * scale));
    const roll = r();
    let form = kinds[b.ward][Math.floor(r() * kinds[b.ward].length)]!;
    if (roll < 0.055) form = 'parking';
    if (form === 'tower' && (Math.min(w, d) < 17 || near < 0.2)) form = 'office';
    if (form === 'yard' && Math.min(w, d) < 18) form = 'shed';
    // Neighbours stand a hand apart. A terrace of shops shares its walls.
    const gap = form === 'row' ? 0.02 : 0.55;
    const edge = (k: number) => (sides[k] === 0 ? gap : sides[k] === 1 ? 0.35 : 0.2);
    b.buildings.push(
      raise(
        b,
        { x0: rect.x0 + edge(1), x1: rect.x1 - edge(3), z0: rect.z0 + edge(2), z1: rect.z1 - edge(0) },
        sides,
        form,
      ),
    );
  }
  for (const b of blocks) {
    const lot = { x0: b.x0 + walk, x1: b.x1 - walk, z0: b.z0 + walk, z1: b.z1 - walk };
    const form = whole.get(b.id);
    if (form) {
      const only = raise(b, lot, [2, 2, 2, 2], form);
      b.buildings.push({ ...only, damage: 0 });
      continue;
    }
    const w = spanX(lot),
      d = spanZ(lot);
    // A back alley halves a deep block, and gives a way through that no window of the avenue sees.
    if (Math.min(w, d) > 38) {
      if (w > d) {
        const x = split(lot.x0, lot.x1);
        b.alleys.push({ x0: x - 2.5, x1: x + 2.5, z0: b.z0, z1: b.z1 });
        parcel(b, { ...lot, x1: x - 2.5 }, [2, 2, 2, 1]);
        parcel(b, { ...lot, x0: x + 2.5 }, [2, 1, 2, 2]);
      } else {
        const z = split(lot.z0, lot.z1);
        b.alleys.push({ x0: b.x0, x1: b.x1, z0: z - 2.5, z1: z + 2.5 });
        parcel(b, { ...lot, z1: z - 2.5 }, [1, 2, 2, 2]);
        parcel(b, { ...lot, z0: z + 2.5 }, [2, 2, 1, 2]);
      }
    } else parcel(b, lot, [2, 2, 2, 2]);
  }
  // One frame still going up: its crane stands over the roofs and shows which way the exchange lies.
  const frames = blocks.flatMap((b) => b.buildings).filter((b) => b.form === 'office' && b.damage === 0);
  const crane = frames[Math.floor(r() * frames.length)];
  if (crane) Object.assign(crane, { form: 'crane', floors: Math.max(7, crane.floors) });
  const heart = blocks.length;
  const spire: Building = {
    id: ++count,
    ...centre,
    w: 30,
    d: 26,
    spin: 0,
    floors: Math.round(27 + 5 * r()),
    form: 'spire',
    ward: 'exchange',
    seed: (seed + 7919) | 0,
    damage: 0,
    open: [2, 2, 2, 2],
    dock: false,
  };
  blocks.push({ ...plaza, id: heart, ward: 'exchange', alleys: [], buildings: [spire] });

  const span = (z0: number, z1: number): Rect => ({ x0: cut.x0, x1: cut.x1, z0, z1 });
  const bridges = [span(north, plaza.z0), span(at.west - ax, at.west + ax), span(plaza.z1, south)];
  const drop = 54;
  const ramps: Ramp[] = [
    { x0: cut.x0, x1: cut.x0 + 6.5, z0: south, z1: south + drop, from: 0, to: -cutDepth },
    { x0: cut.x1 - 6.5, x1: cut.x1, z0: north - drop, z1: north, from: -cutDepth, to: 0 },
  ];

  const x = plaza.x1 + side / 2,
    z0 = -inner.z + 10,
    z1 = inner.z - 10;
  const clear = (z: number) =>
    Math.abs(z - at.east) > ax + 2.5 && ![north, plaza.z1].some((s) => z > s - 2 && z < s + side + 2);
  const piers: number[] = [];
  const bays = Math.round((z1 - z0) / 23);
  for (let i = 0; i <= bays; i++) {
    const z = z0 + ((z1 - z0) * i) / bays;
    const spot = [0, 5, -5, 9, -9, 13, -13].map((s) => z + s).find((s) => s >= z0 && s <= z1 && clear(s));
    if (spot !== undefined && (piers.at(-1) ?? -Infinity) < spot - 6) piers.push(spot);
  }
  let gap = 1;
  for (let i = 1; i < piers.length - 2; i++) {
    const off = (k: number) => Math.abs((piers[k]! + piers[k + 1]!) / 2 - scar.z);
    if (off(i) < off(gap)) gap = i;
  }
  const line = { x, z0, z1, deck: 9.6, piers, stop: [centre.z - 27, centre.z + 27] as [number, number], gap };

  const gates: City['gates'] = [
    { name: 'south', x: at.south, z: half.z, yaw: 0 },
    { name: 'east', x: half.x, z: at.east, yaw: -Math.PI / 2 },
    { name: 'north', x: at.north, z: -half.z, yaw: -Math.PI },
    { name: 'west', x: -half.x, z: at.west, yaw: Math.PI / 2 },
  ];
  const city: City = {
    seed,
    half,
    inner,
    centre,
    plaza,
    streets,
    blocks,
    gates,
    cut: { ...cut, bridges, ramps },
    line,
    scar,
    cars: [],
    rails: [],
  };
  park(city, r);
  return city;
}

const paints = [0x7b8583, 0x9c5a3c, 0x3f5b63, 0xb7aa8b, 0x5b5f52, 0x8b3f36, 0x2f3a40];
/** Abandoned traffic and the barricades across it. The lanes themselves always keep one clear way through. */
function park(city: City, r: () => number) {
  const { streets, scar, gates, cut, plaza, line } = city;
  for (const s of streets) {
    if (s.rank === 'wall') continue;
    const long = s.along === 'x' ? spanX(s) : spanZ(s),
      wide = s.along === 'x' ? spanZ(s) : spanX(s);
    const kerb = wide / 2 - (s.rank === 'avenue' ? 2.1 : 1.7);
    for (const hand of [-1, 1]) {
      // An alley of a lane has room for one row only.
      if (s.rank === 'lane' && hand < 0) continue;
      for (let t = 9 + 6 * r(); t < long - 9; t += 7.4 + 13 * r()) {
        if (r() < 0.36) continue;
        const roll = r();
        const kind: CarKind =
          roll < 0.56 ? 'car' : roll < 0.83 ? 'van' : roll < 0.95 || s.rank === 'lane' ? 'truck' : 'bus';
        const room = kind === 'bus' ? 6.6 : kind === 'truck' ? 4.6 : 2.9;
        if (t + room > long - 7) break;
        t += room;
        const { x, z } = middle(s);
        const p = s.along === 'x' ? { x: s.x0 + t, z: z + hand * kerb } : { x: x + hand * kerb, z: s.z0 + t };
        if (p.x > cut.x0 - 4 && p.x < cut.x1 + 2) continue;
        if (gates.some((g) => Math.hypot(g.x - p.x, g.z - p.z) < 32)) continue;
        if (streets.some((o) => o !== s && inside(o, p.x, p.z, room - 1))) continue;
        const near = Math.hypot(p.x - scar.x, p.z - scar.z);
        if (near < 24) continue;
        const spin = (r() - 0.5) * (near < 80 ? 0.9 : 0.07) + (hand > 0 ? 0 : Math.PI);
        city.cars.push({
          ...p,
          kind,
          yaw: (s.along === 'x' ? 0 : Math.PI / 2) + spin,
          paint: paints[Math.floor(r() * paints.length)]!,
          wreck: near < 90 || r() < 0.24,
        });
      }
    }
  }
  const rail = (x: number, z: number, yaw: number) => city.rails.push({ x, z, yaw });
  for (const g of gates) {
    const sin = Math.sin(g.yaw),
      cos = Math.cos(g.yaw);
    for (const s of [-1, 1]) {
      rail(g.x + s * 8.4 * cos - 10 * sin, g.z + s * 8.4 * sin + 10 * cos, g.yaw);
      rail(g.x + s * 5.6 * cos + 34 * sin, g.z + s * 5.6 * sin - 34 * cos, g.yaw);
      rail(g.x + s * 8.2 * cos + 78 * sin, g.z + s * 8.2 * sin - 78 * cos, g.yaw);
    }
  }
  for (const x of [plaza.x0 + 12, plaza.x1 - 12])
    for (const z of [plaza.z0 + 10, plaza.z1 - 10]) rail(x, z, r() < 0.5 ? 0 : Math.PI / 2);
  for (const b of cut.bridges)
    for (const s of [-1, 1]) rail(cut.x0 - 5, middle(b).z + s * (spanZ(b) / 2 - 3.2), Math.PI / 2);
  city.cars = city.cars.filter(
    (c) =>
      !(Math.abs(c.x - line.x) < 3 && line.piers.some((z) => Math.abs(c.z - z) < 6)) &&
      !city.rails.some((q) => Math.hypot(q.x - c.x, q.z - c.z) < 7),
  );
}
