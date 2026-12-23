// A place a smaller mission is held in: walled, 200 m across, with a second wall round its middle. A stand-in until the
// owner says which places a smaller mission is held in.
import type { Block, Building, City, Form, Gate, Quarter, Rect, Street, Ward } from './cityPlan.ts';
import { random, shuffled, type XZ } from './land.ts';
import type { Region } from './regions.ts';

/** Half the outer wall, the open ground inside it, and half the inner wall. */
const half = { x: 100, z: 92 },
  inner = { x: half.x - 17, z: half.z - 17 },
  keep = { x: 40, z: 38 };
/** The street round the inner wall, and half a street to a gate. */
const ring = { x: 54, z: 51 },
  way = 9;
const nowhere = 1e4,
  forms: Form[] = ['shed', 'yard', 'office', 'shed', 'row', 'parking', 'yard', 'slab', 'shed', 'office', 'yard', 'row'],
  storeys: Partial<Record<Form, number>> = { office: 4, slab: 5 };

/** A walled place, in the terms the city's own painters, walls and roads read. The same seed always makes the same. */
export function planHold(seed: number): City {
  const r = random(seed ^ 0x1d0f3),
    jog = () => (r() < 0.5 ? -1 : 1) * Math.round(14 + 12 * r());
  const ringed = (name: string, size: XZ, off: () => number): City['gates'] => [
    { name: name + 'south', x: off(), z: size.z, yaw: 0 },
    { name: name + 'east', x: size.x, z: off(), yaw: -Math.PI / 2 },
    { name: name + 'north', x: off(), z: -size.z, yaw: -Math.PI },
    { name: name + 'west', x: -size.x, z: off(), yaw: Math.PI / 2 },
  ];
  // No outer gate faces an inner one, so nothing sees straight through.
  const gates = ringed('', half, jog),
    [south, east, north, west] = gates,
    doors = ringed('inner ', keep, () => 0),
    plaza = { x0: 0.5 - keep.x, x1: keep.x - 0.5, z0: 0.5 - keep.z, z1: keep.z - 0.5 };
  const street = (rank: Street['rank'], along: 'x' | 'z', x0: number, x1: number, z0: number, z1: number): Street => ({
    ...{ rank, along, x0, x1, z0, z1 },
  });
  const [lip, foot] = [half.x - 4, half.z - 4];
  const streets = [
    street('wall', 'x', -lip, lip, -foot, -inner.z),
    street('wall', 'x', -lip, lip, inner.z, foot),
    street('wall', 'z', -lip, -inner.x, -inner.z, inner.z),
    street('wall', 'z', inner.x, lip, -inner.z, inner.z),
    street('collector', 'x', -inner.x, inner.x, -ring.z, plaza.z0),
    street('collector', 'x', -inner.x, inner.x, plaza.z1, ring.z),
    street('collector', 'z', -ring.x, plaza.x0, plaza.z0, plaza.z1),
    street('collector', 'z', plaza.x1, ring.x, plaza.z0, plaza.z1),
    street('avenue', 'z', north.x - way, north.x + way, -inner.z, -ring.z),
    street('avenue', 'z', south.x - way, south.x + way, ring.z, inner.z),
    street('avenue', 'x', ring.x, inner.x, east.z - way, east.z + way),
    street('avenue', 'x', -inner.x, -ring.x, west.z - way, west.z + way),
  ];

  const deck = shuffled(forms, r),
    blocks: Block[] = [];
  let count = 0;
  const raise = (rect: Rect, spin: Quarter, ward: Ward): Building => {
    const [w, d] = [rect.x1 - rect.x0, rect.z1 - rect.z0],
      form = deck[count % deck.length]!,
      roll = r();
    return {
      id: ++count,
      ...{ x: (rect.x0 + rect.x1) / 2, z: (rect.z0 + rect.z1) / 2, spin, form, ward },
      ...(spin % 2 ? { w: d, d: w } : { w, d }),
      floors: storeys[form] ?? 3,
      seed: (seed + count * 7919) | 0,
      damage: roll < 0.12 ? 3 : roll < 0.4 ? 1 : 0,
      open: [2, 1, 2, 1],
      dock: form === 'shed',
    };
  };
  /** A block whose front is the street round the inner wall. A long one has an alley through its middle, and one that
   * a gate's street has left too narrow to build on stays open. */
  const block = (rect: Rect, spin: Quarter, ward: Ward) => {
    const lot = { x0: rect.x0 + 3, x1: rect.x1 - 3, z0: rect.z0 + 3, z1: rect.z1 - 3 },
      made: Block = { ...rect, id: blocks.length, ward, alleys: [], buildings: [] };
    if (lot.x1 - lot.x0 > 46) {
      const x = Math.round(lot.x0 + (lot.x1 - lot.x0) * (0.42 + 0.16 * r()));
      made.alleys.push({ x0: x - 3, x1: x + 3, z0: rect.z0, z1: rect.z1 });
      made.buildings.push(raise({ ...lot, x1: x - 3 }, spin, ward), raise({ ...lot, x0: x + 3 }, spin, ward));
    } else if (lot.x1 - lot.x0 > 9 && lot.z1 - lot.z0 > 9) made.buildings.push(raise(lot, spin, ward));
    blocks.push(made);
  };
  for (const [z0, z1, gate, spin, ward] of [
    [-inner.z, -ring.z, north, 0, 'industry'],
    [ring.z, inner.z, south, 2, 'freight'],
  ] as const) {
    block({ x0: -inner.x, x1: gate.x - way, z0, z1 }, spin, ward);
    block({ x0: gate.x + way, x1: inner.x, z0, z1 }, spin, ward);
  }
  for (const [x0, x1, gate, spin] of [
    [-inner.x, -ring.x, west, 3],
    [ring.x, inner.x, east, 1],
  ] as const) {
    block({ x0, x1, z0: plaza.z0, z1: gate.z - way }, spin, 'market');
    block({ x0, x1, z0: gate.z + way, z1: plaza.z1 }, spin, 'market');
  }
  blocks.push({ ...plaza, id: blocks.length, ward: 'exchange', alleys: [], buildings: [] });

  // Cover: two barricades outside each outer gate, two where its street meets the ring, and two behind each inner gate.
  const rails: City['rails'] = [];
  const cover = (g: Gate, side: number, back: number) =>
    rails.push({
      x: g.x + side * Math.cos(g.yaw) + back * Math.sin(g.yaw),
      z: g.z + side * Math.sin(g.yaw) - back * Math.cos(g.yaw),
      yaw: g.yaw,
    });
  for (const s of [-1, 1]) {
    for (const g of gates) {
      cover(g, s * 8.4, -10);
      cover(g, s * 5.4, 30);
    }
    for (const g of doors) cover(g, s * 5.2, 14);
  }
  return {
    ...{ seed, half, inner, centre: { x: 0, z: 0 }, plaza, streets, blocks, gates, keep: { gates: doors, half: keep } },
    // No cutting, no elevated line and no scar.
    cut: { x0: nowhere, x1: nowhere, z0: 0, z1: 0, depth: 0, bridges: [], ramps: [] },
    line: { x: nowhere, z0: 0, z1: 0, deck: 9.6, piers: [], stop: [0, 0], gap: 0 },
    scar: { x: nowhere, z: nowhere, r: 1 },
    cars: [],
    rails,
  };
}

/** The walled place a region's mission is held in, where it has one. */
export const heldPlace = ({ landmarks }: Region) => landmarks.find(({ city }) => city?.plan.keep)?.city;
