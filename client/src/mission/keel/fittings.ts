// What a module's second and third levels add to the vessel: more of the ship's own parts, copied from its art and set
// where the hull and the hangar have room, so each keeps the texture and the light baked into it.
import { type Group, VERTEX_BYTES } from './frame.ts';

type Corner = readonly [number, number, number];
/** The hoists' trolleys run above this height, and their cables hang below it. */
const TROLLEY = 2;

/** A copy of the part `from`, scaled about its middle, which then stands at `at`. */
export interface Fitting {
  readonly from: string;
  readonly slot: 'bays' | 'drives' | 'bridge' | 'port' | 'starboard';
  readonly tier: 0 | 1 | 2 | 3;
  readonly at: readonly [number, number, number];
  readonly scale?: readonly [number, number, number];
  /** Only the part's triangles between these two corners. */
  readonly within?: readonly [Corner, Corner];
  /** How far a hoist's cables are wound up, metres: all that hangs under its trolley rises by it. */
  readonly wound?: number;
}

/** The hull's: a cargo bay fore and aft of the first, two pairs of outboard engines, and two more towers. */
export const hullFittings: readonly Fitting[] = [
  { from: 'BayExtended', slot: 'bays', tier: 2, at: [-4.75, -1.75, 0], scale: [0.95, 0.95, 0.95] },
  { from: 'BayExtended', slot: 'bays', tier: 3, at: [2.45, -1.7, 0], scale: [0.8, 0.95, 0.95] },
  { from: 'DriveSingle', slot: 'drives', tier: 2, at: [5.9, 0.1, 2.75], scale: [0.62, 0.45, 0.45] },
  { from: 'DriveSingle', slot: 'drives', tier: 2, at: [5.9, 0.1, -2.75], scale: [0.62, 0.45, 0.45] },
  { from: 'DriveSingle', slot: 'drives', tier: 3, at: [6.3, 2.2, 1.25], scale: [0.52, 0.4, 0.4] },
  { from: 'DriveSingle', slot: 'drives', tier: 3, at: [6.3, 2.2, -1.25], scale: [0.52, 0.4, 0.4] },
  { from: 'BridgeHigh', slot: 'bridge', tier: 2, at: [-1.1, 2.25, 0], scale: [0.62, 0.62, 0.62] },
  { from: 'BridgeHigh', slot: 'bridge', tier: 3, at: [1.75, 3.62, 0], scale: [0.6, 0.6, 0.6] },
];

/** One crate of the stores, by the corners round it. */
const crate: Omit<Fitting, 'at'> = {
  ...({ from: 'Stores', slot: 'bays', tier: 3 } as const),
  within: [
    [-7.1, -3.125, 29.3],
    [-5.5, -2.2, 30.6],
  ],
};
/** The hoists are wound up clear of the tallest vehicle under them. */
const hoist = { from: 'Transfer hoist', slot: 'bays', wound: 1.3 } as const;

/** The deck's: a hoist over the port lift, one over the starboard, then more crates; and the marking of a free lift. */
export const deckFittings: readonly Fitting[] = [
  { ...hoist, tier: 1, at: [-2.96, 1.37, 29.29] },
  { ...hoist, tier: 2, at: [2.96, 1.37, 29.29] },
  { ...crate, at: [-6.295, -2.685, 27.38] },
  { ...crate, at: [-6.295, -2.685, 28.68] },
  { ...crate, at: [6.295, -2.685, 27.38] },
  { ...crate, at: [6.295, -1.855, 28.72] },
  { ...crate, at: [6.295, -1.855, 29.96] },
  { from: 'Free berth', slot: 'port', tier: 0, at: [-2.97, -4.0565, 27.78] },
  { from: 'Free berth', slot: 'starboard', tier: 0, at: [2.97, -4.0565, 27.78] },
];

/** What of the prototype's deck stands no more: its own vehicles, as the lifts hold the commander's (`parked.ts`), and
 *  what the deck's fittings put elsewhere. */
const cleared = ['Six-wheel rover', 'Freight tug', 'Transfer hoist', 'Free berth'];
export const emptied = <Deck extends { groups: readonly Group[] }>(deck: Deck) => ({
  ...deck,
  groups: deck.groups.filter(({ name }) => !cleared.includes(name)),
});

/** `ship` with each of `fittings` as a part of its own. */
export function fitOut<Ship extends { groups: readonly Group[]; buffer: ArrayBuffer }>(
  ship: Ship,
  fittings: readonly Fitting[],
): Ship & { groups: Group[] } {
  const added = fittings.map((fitting) => copyOf(ship, fitting));
  const bytes = new Uint8Array(ship.buffer.byteLength + added.reduce((sum, { data }) => sum + data.byteLength, 0));
  bytes.set(new Uint8Array(ship.buffer));
  let at = ship.buffer.byteLength;
  const groups = added.map(({ data, group }) => {
    bytes.set(data, at);
    const first = at / VERTEX_BYTES;
    at += data.byteLength;
    return { ...group, first };
  });
  return { ...ship, buffer: bytes.buffer, groups: [...ship.groups, ...groups] };
}

function copyOf(
  { groups, buffer }: { readonly groups: readonly Group[]; readonly buffer: ArrayBuffer },
  { from, slot, tier, at, scale = [1, 1, 1], within, wound = 0 }: Fitting,
) {
  const part = groups.find(({ name }) => name === from);
  if (!part) throw new Error(`The vessel has no part named ${from}`);
  const start = part.first * VERTEX_BYTES;
  const whole = buffer.slice(start, start + part.count * VERTEX_BYTES);
  const data = new Uint8Array(within ? cropped(whole, within) : whole);
  const view = new DataView(data.buffer);
  for (let byte = 4; byte < data.length; byte += VERTEX_BYTES) {
    const height = view.getFloat32(byte, true);
    if (height < TROLLEY) view.setFloat32(byte, height + wound, true);
  }
  for (let axis = 0; axis < 3; axis++) {
    let [low, high] = [Infinity, -Infinity];
    for (let byte = axis * 4; byte < data.length; byte += VERTEX_BYTES) {
      const place = view.getFloat32(byte, true);
      [low, high] = [Math.min(low, place), Math.max(high, place)];
    }
    const middle = (low + high) / 2;
    for (let byte = axis * 4; byte < data.length; byte += VERTEX_BYTES)
      view.setFloat32(byte, (view.getFloat32(byte, true) - middle) * scale[axis]! + at[axis]!, true);
  }
  return { data, group: { ...part, name: `${from} ${tier}`, slot, tier, count: data.length / VERTEX_BYTES } };
}

/** The triangles of `whole` that lie between two corners. */
function cropped(whole: ArrayBuffer, [low, high]: readonly [Corner, Corner]): ArrayBuffer {
  const [triangle, view] = [3 * VERTEX_BYTES, new DataView(whole)];
  const kept: number[] = [];
  for (let from = 0; from < whole.byteLength; from += triangle) {
    const inside = [0, 1, 2].every((corner) =>
      [0, 1, 2].every((axis) => {
        const place = view.getFloat32(from + corner * VERTEX_BYTES + axis * 4, true);
        return place >= low[axis]! && place <= high[axis]!;
      }),
    );
    if (inside) kept.push(from);
  }
  const part = new Uint8Array(kept.length * triangle);
  for (const [index, from] of kept.entries()) part.set(new Uint8Array(whole, from, triangle), index * triangle);
  return part.buffer;
}
