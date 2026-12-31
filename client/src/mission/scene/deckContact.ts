// The slab immediately under a mark or a corpse. Keep where the floors are, never whether they stand: one can
// disappear during a collapse without a new Field or a replacement solids array.
import type { Spot } from '../run.ts';
import type { Field } from './frame.ts';

const binsFor = new WeakMap<Field['solids'], Map<number, number[]>>();
const cell = (v: number) => Math.floor(v / 16);
const key = (i: number, j: number) => i + 65536 * j;

/** The parts that `keeps` picks, by the squares of the ground they reach into. */
function squares(parts: Field['solids'], keeps: (part: Field['solids'][number], index: number) => unknown) {
  const bins = new Map<number, number[]>();
  parts.forEach((p, index) => {
    if (!keeps(p, index)) return;
    const reach = Math.hypot(p.w, p.d) / 2;
    for (let i = cell(p.x - reach); i <= cell(p.x + reach); i++)
      for (let j = cell(p.z - reach); j <= cell(p.z + reach); j++) {
        const at = key(i, j);
        const bucket = bins.get(at);
        if (bucket) bucket.push(index);
        else bins.set(at, [index]);
      }
  });
  return bins;
}

// Keep the wider index separate from the sight-line test. A shot can leave a mark on
// freestanding cover and props as well as on the slabs that occlude a player.
const all = new WeakMap<Field['solids'], Map<number, number[]>>();
const empty: readonly number[] = [];
export function solidsAt(parts: Field['solids'], x: number, z: number): readonly number[] {
  let bins = all.get(parts);
  if (!bins) {
    bins = squares(parts, () => true);
    all.set(parts, bins);
  }
  return bins.get(key(cell(x), cell(z))) ?? empty;
}

function indexOf(parts: Field['solids']) {
  const known = binsFor.get(parts);
  if (known) return known;
  const bins = squares(parts, (p) => p.building || p.ceiling || p.stair);
  binsFor.set(parts, bins);
  return bins;
}

/** A roof that nothing marks as one, such as a fort's: flat, and held up with room for a body under it. The rules know
 *  every roof so (`Land::roof`). */
const roof = (field: Field, { kind, x, y, z, w, h, d }: Field['solids'][number]) =>
  kind !== 'deck' && h < Math.min(1.8, w / 2, d / 2) && y - h / 2 > field.height(x, z, -Infinity) + 1.8;

/** A floor or a flight of stairs, ready to be asked for its height at a point: its middle, half its size, how it is
 *  turned, the heights it lies between, how it climbs along its length, and whether it is a `slab`: a ground floor,
 *  which lies on the soil, or an unmarked roof. */
function deckOf({ x, y, z, w, h, d, yaw, ceiling, stair }: Field['solids'][number], id: number) {
  const top = y + h / 2,
    [low, middle] = stair ? [y - h / 2, y] : [top, top],
    [c, s, climb] = [Math.cos(yaw), Math.sin(yaw), ((stair ?? 0) * h) / d];
  return { id, x, z, w: w / 2, d: d / 2, c, s, top, low, middle, climb, slab: !ceiling && !stair };
}
const decksFor = new WeakMap<Field['solids'], Map<number, ReturnType<typeof deckOf>[]>>();

/** The floors and flights that reach into each square, the highest first. */
function decksOf(field: Field) {
  const parts = field.solids,
    known = decksFor.get(parts);
  if (known) return known;
  const floor = (p: (typeof parts)[number]) => p.ceiling || p.stair || (p.building && p.h < 0.15) || roof(field, p);
  const made = parts.map((p, id) => (floor(p) ? deckOf(p, id) : undefined));
  const decks = new Map<number, ReturnType<typeof deckOf>[]>();
  for (const [at, near] of squares(parts, (_, id) => made[id]))
    decks.set(
      at,
      near.map((id) => made[id]!).sort((a, b) => b.top - a.top),
    );
  decksFor.set(parts, decks);
  return decks;
}

/** `slabs` counts the ground floors as well, which lie on the soil, and the roofs that nothing marks. */
export function deckAt(field: Field | undefined, x: number, z: number, below: number, slabs = false) {
  if (!field?.solids?.length) return;
  let y: number | undefined;
  for (const p of decksOf(field).get(key(cell(x), cell(z))) ?? []) {
    if (y !== undefined && p.top <= y) break;
    if (p.low > below + 0.05 || (p.slab && !slabs)) continue;
    const [dx, dz] = [x - p.x, z - p.z];
    const along = dx * p.s + dz * p.c;
    if (Math.abs(dx * p.c - dz * p.s) > p.w || Math.abs(along) > p.d) continue;
    const top = p.middle + p.climb * along;
    if (top <= below + 0.05 && (y === undefined || top > y) && field.stands(p.id)) y = top;
  }
  return y;
}

/** Keep a mark only while its original support still exists. */
export function supported(field: Field | undefined, x: number, z: number, y: number, slabs = false) {
  const deck = deckAt(field, x, z, y, slabs);
  return deck !== undefined && Math.abs(deck - y) < 0.07;
}

/** Candidate building parts for the sight line to an enemy or hit marker. */
export function* between(field: Field, from: Spot, to: Spot) {
  if (!field.solids?.length) return;
  const bins = indexOf(field.solids);
  const count = Math.max(1, Math.ceil(Math.hypot(to.x - from.x, to.z - from.z) / 16));
  let a = cell(from.x),
    b = cell(from.z);
  for (let n = 1; n <= count; n++) {
    const u = cell(from.x + ((to.x - from.x) * n) / count),
      v = cell(from.z + ((to.z - from.z) * n) / count);
    for (let i = Math.min(a, u); i <= Math.max(a, u); i++)
      for (let j = Math.min(b, v); j <= Math.max(b, v); j++) {
        const candidates = bins.get(key(i, j));
        if (candidates) yield* candidates;
      }
    a = u;
    b = v;
  }
}

/** Different hills can both be outdoors. Hide a contact only when a deck separates the two levels. */
export function onFloor(field: Field, player: Spot, feet: number, target: Spot, lift: number) {
  return (
    Math.abs(feet - lift) < 1.5 ||
    (deckAt(field, player.x, player.z, feet) === undefined && deckAt(field, target.x, target.z, lift) === undefined)
  );
}
