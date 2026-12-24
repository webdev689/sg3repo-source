// What a module's second and third levels add to the vessel: more of the ship's own parts, copied from its art and set
// where the hull and the hangar have room, so each keeps the texture and the light baked into it.
import { type Group, VERTEX_BYTES } from './frame.ts';

/** A copy of the part `from`, scaled about its middle, which then stands at `at`. */
export interface Fitting {
  readonly from: string;
  readonly slot: 'bays' | 'drives' | 'bridge';
  readonly tier: 2 | 3;
  readonly at: readonly [number, number, number];
  readonly scale?: readonly [number, number, number];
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

/** The deck's: a hoist over the rover's berth, then a second tug in the lane between the two. */
export const deckFittings: readonly Fitting[] = [
  { from: 'Transfer hoist', slot: 'bays', tier: 2, at: [2.96, 0.72, 29.29] },
  { from: 'Freight tug', slot: 'bays', tier: 3, at: [0, -2.69, 31.9] },
];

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
  { from, slot, tier, at, scale = [1, 1, 1] }: Fitting,
) {
  const part = groups.find(({ name }) => name === from);
  if (!part) throw new Error(`The vessel has no part named ${from}`);
  const start = part.first * VERTEX_BYTES;
  const data = new Uint8Array(buffer.slice(start, start + part.count * VERTEX_BYTES));
  const view = new DataView(data.buffer);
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
  return { data, group: { ...part, name: `${from} ${tier}`, slot, tier } };
}
