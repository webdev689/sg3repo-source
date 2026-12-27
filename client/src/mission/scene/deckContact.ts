// The slab immediately under a mark or a corpse. Cache only the broad phase: a standing
// floor can disappear during a collapse without a new Field or a replacement solids array.
import type { Spot } from '../run.ts';
import type { Field } from './frame.ts';

const binsFor = new WeakMap<Field['solids'], Map<number, number[]>>();
const cell = (v: number) => Math.floor(v / 16);
const key = (i: number, j: number) => i + 65536 * j;

function indexOf(parts: Field['solids']) {
  const known = binsFor.get(parts);
  if (known) return known;
  const bins = new Map<number, number[]>();
  parts.forEach((p, index) => {
    if (!p.building && !p.ceiling && !p.stair) return;
    const reach = Math.hypot(p.w, p.d) / 2;
    for (let i = cell(p.x - reach); i <= cell(p.x + reach); i++)
      for (let j = cell(p.z - reach); j <= cell(p.z + reach); j++) {
        const at = key(i, j);
        const bucket = bins.get(at);
        if (bucket) bucket.push(index);
        else bins.set(at, [index]);
      }
  });
  binsFor.set(parts, bins);
  return bins;
}

export function deckAt(field: Field | undefined, x: number, z: number, below: number) {
  if (!field?.solids?.length) return;
  const nearby = indexOf(field.solids).get(key(cell(x), cell(z)));
  if (!nearby) return;
  let y: number | undefined;
  for (const i of nearby) {
    const p = field.solids[i]!;
    if (!p.ceiling && !p.stair) continue;
    const [c, s, dx, dz] = [Math.cos(p.yaw), Math.sin(p.yaw), x - p.x, z - p.z];
    const along = dx * s + dz * c;
    if (Math.abs(dx * c - dz * s) > p.w / 2 || Math.abs(along) > p.d / 2) continue;
    const top = p.y + (p.stair ? (p.stair * p.h * along) / p.d : p.h / 2);
    if (top <= below + 0.05 && (y === undefined || top > y) && field.stands(i)) y = top;
  }
  return y;
}

/** Keep a mark only while its original support still exists. */
export function supported(field: Field | undefined, x: number, z: number, y: number) {
  const deck = deckAt(field, x, z, y);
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
