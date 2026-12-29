// What is added to the vessel's own art: some of its parts copied to stand elsewhere, each with the texture and the
// light baked into it, and the pieces of the modules' higher levels, which are built here.
import { type Group, VERTEX_BYTES } from './frame.ts';
import type { Piece } from './hullPieces.ts';
import { type Bake, Kit, type Sheet, type Solid } from './kit.ts';

/** The hoists' trolleys run above this height, and their cables hang below it. */
const TROLLEY = 2;

/** A copy of the part `from` whose middle stands at `at`. */
export interface Fitting {
  readonly from: string;
  readonly slot: 'bays' | 'drives' | 'bridge' | 'port' | 'starboard';
  readonly tier: 0 | 1 | 2 | 3;
  readonly at: readonly [number, number, number];
  /** How far a hoist's cables are wound up, metres: all that hangs under its trolley rises by it. */
  readonly wound?: number;
}

/** The hoist is wound up by this, metres, clear of the tallest vehicle under it. */
const HOIST = 1.3;

/** The deck's: a hoist over the port lift, and the marking of a free lift. */
export const deckFittings: readonly Fitting[] = [
  { from: 'Transfer hoist', slot: 'bays', tier: 1, at: [-2.96, 1.37, 29.29], wound: HOIST },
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

/** `ship` with each of `pieces` built as a part of its own, in its own tiles and under the light of `bake`. */
export function built<Ship extends { groups: readonly Group[]; buffer: ArrayBuffer; atlas: Sheet }>(
  ship: Ship,
  pieces: readonly Piece[],
  bake: Bake,
): Ship & { groups: Group[] } {
  const defaultZone = ship.groups[0]?.zone ?? '';
  const around = ship.groups.filter(({ tier }) => tier === 0).map((group) => boundsOf(ship.buffer, group));
  return joined(
    ship,
    pieces.map(({ name, slot, tier, zone = defaultZone, draw, ...movement }) => {
      const kit = new Kit(ship.atlas, bake, around);
      draw(kit);
      const data = new Uint8Array(kit.finish());
      return { data, group: { name, slot, tier, zone, ...movement, first: 0, count: data.length / VERTEX_BYTES } };
    }),
  );
}

/** `ship` with a copy for each of `fittings` as a part of its own. */
export function fitOut<Ship extends { groups: readonly Group[]; buffer: ArrayBuffer }>(
  ship: Ship,
  fittings: readonly Fitting[],
): Ship & { groups: Group[] } {
  return joined(
    ship,
    fittings.map((fitting) => copyOf(ship, fitting)),
  );
}

function joined<Ship extends { groups: readonly Group[]; buffer: ArrayBuffer }>(
  ship: Ship,
  added: readonly { readonly data: Uint8Array; readonly group: Group }[],
): Ship & { groups: Group[] } {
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

/** The lowest and the highest corner of what `group` draws. */
function boundsOf(buffer: ArrayBuffer, { first, count }: Group): Solid {
  const view = new DataView(buffer, first * VERTEX_BYTES, count * VERTEX_BYTES);
  const [low, high] = [
    [Infinity, Infinity, Infinity],
    [-Infinity, -Infinity, -Infinity],
  ] as [[number, number, number], [number, number, number]];
  for (let byte = 0; byte < view.byteLength; byte += VERTEX_BYTES)
    for (const axis of [0, 1, 2] as const) {
      const place = view.getFloat32(byte + axis * 4, true);
      [low[axis], high[axis]] = [Math.min(low[axis], place), Math.max(high[axis], place)];
    }
  return [low, high];
}

function copyOf(
  { groups, buffer }: { readonly groups: readonly Group[]; readonly buffer: ArrayBuffer },
  { from, slot, tier, at, wound = 0 }: Fitting,
) {
  const part = groups.find(({ name }) => name === from);
  if (!part) throw new Error(`The vessel has no part named ${from}`);
  const start = part.first * VERTEX_BYTES;
  const data = new Uint8Array(buffer.slice(start, start + part.count * VERTEX_BYTES));
  const view = new DataView(data.buffer);
  for (let byte = 4; byte < data.length; byte += VERTEX_BYTES) {
    const height = view.getFloat32(byte, true);
    if (height < TROLLEY) view.setFloat32(byte, height + wound, true);
  }
  const [low, high] = boundsOf(data.buffer, { ...part, first: 0 });
  for (const axis of [0, 1, 2] as const)
    for (let byte = axis * 4; byte < data.length; byte += VERTEX_BYTES)
      view.setFloat32(byte, view.getFloat32(byte, true) - (low[axis] + high[axis]) / 2 + at[axis], true);
  return { data, group: { ...part, name: `${from} ${tier}`, slot, tier } };
}
