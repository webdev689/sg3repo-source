import type { SharedLand, Survey } from './watershed.ts';
import type { Detail } from './rockRelief.ts';
import { cl, mix, sm } from '../field/kit.ts';
import type { Shape } from './geography.ts';
import type { Bedding } from './geology.ts';
import { sample, step, type landscape, type XZ } from './land.ts';
import type { Province, SiteKind } from './provinces.ts';
import type { CityPlace } from './cityPlace.ts';
import { roadWidth } from './highways.ts';
import { bankBlend, foundation } from './foundation.ts';

export interface Node extends XZ {
  y: number;
  id: number;
}
export interface Site extends Node {
  kind: SiteKind;
  angle: number;
  priority: 'Insertion' | 'Primary' | 'Optional' | 'Extraction';
}
export interface Station extends XZ {
  y: number;
  bridge: boolean;
  /** The original ridge above the lining of a bored road, in metres above the road grade. */
  roof?: number;
}
export interface Road {
  from: number;
  to: number;
  minor: boolean;
  line: Station[];
  length: number;
  /** Inside a city's walls. The city lays its own surface. */
  street?: true;
}
/** A piece of land as it was made: its ground, the roads and footpaths over it, and the sites a squad is sent to. */
export interface Operation {
  readonly detail?: Detail;
  readonly seed: number;
  readonly province: Province;
  readonly land: ReturnType<typeof landscape> & {
    readonly formation: Shape;
    readonly habitat?: (x: number, z: number) => number;
    readonly runoff?: SharedLand;
    readonly bedding?: Bedding;
    readonly survey?: Survey;
  };
  /** How high the land would lie with nothing built on it, past its edge as well. */
  readonly raw: (x: number, z: number) => number;
  readonly nodes: Node[];
  readonly roads: Road[];
  readonly sites: Site[];
  readonly trails: XZ[][];
  /** The sites in the order they are gone to. */
  readonly itinerary: Site[];
  /** The ground at each corner of a 4 m grid, and how far the nearest road is from it. */
  readonly heights: Float32Array;
  readonly lanes: Float32Array;
  readonly low: number;
  readonly high: number;
  readonly height: (x: number, z: number) => number;
  /** The ground under every deck: as `height`, but for a city's rail cutting, which goes on beneath its bridges. */
  readonly bed: (x: number, z: number) => number;
  readonly roadDistance: (x: number, z: number) => number;
  readonly water: number;
  /** Metres from its middle to its edge. */
  readonly radius: number;
}

// At each end the first six metres are solid footing. The banks meet the
// natural bed farther in. Across the span the bed continues out under both verges.
const footing = 6,
  ramp = 11,
  shore = 46;
// Preserve the complete valley under a raised span. Stopping at the water's
// edge leaves two long banks of artificial fill outside a viaduct's piers.
const channel = (along: number, across: number, run = ramp) => sm((along - footing) / run) * sm((shore - across) / 6);

export function earthworks(
  roads: Road[],
  sites: (XZ & { y: number; angle: number; radius?: number; city?: CityPlace })[],
  raw: (x: number, z: number) => number,
  extent: number,
  grain: (x: number, z: number) => number,
) {
  const count = (2 * extent) / step + 1;
  const N = count * count,
    heights = new Float32Array(N),
    lanes = new Float32Array(N).fill(128);
  const deck = new Float32Array(N),
    causeway = new Float32Array(N),
    core = new Float32Array(N);
  // Distance field is rasterised only within the right of way. Preserve the bed
  // below every bridge. Terrain and deck remain separate at the same x/z.
  for (const road of roads) {
    const { line } = road;
    // No corner of a terrain triangle under the paved edge may leave the
    // grade. A spur needs less clearance than a freight road or a highway.
    const flat = road.street ? 12 : roadWidth({ roads }, road) + step * Math.SQRT2 + 0.27;
    const begin = line.findIndex((v) => v.bridge),
      finish = line.findLastIndex((v) => v.bridge);
    for (let i = 1; i < line.length; i++) {
      const a = line[i - 1]!,
        b = line[i]!,
        dx = b.x - a.x,
        dz = b.z - a.z,
        q = dx * dx + dz * dz;
      const u = Math.round((a.x + extent) / step),
        v = Math.round((a.z + extent) / step);
      for (let j = Math.max(0, v - 12); j <= Math.min(count - 1, v + 12); j++)
        for (let l = Math.max(0, u - 12); l <= Math.min(count - 1, u + 12); l++) {
          const x = l * step - extent - a.x,
            z = j * step - extent - a.z,
            t = cl((x * dx + z * dz) / q);
          const dist = Math.sqrt((x - t * dx) ** 2 + (z - t * dz) ** 2),
            id = j * count + l;
          if (dist >= lanes[id]!) continue;
          lanes[id] = dist;
          core[id] = flat;
          deck[id] = mix(a.y, b.y, t);
          causeway[id] = a.bridge && b.bridge ? Math.min(i - 1 + t - begin, finish - i + 1 - t) * Math.sqrt(q) : 0;
        }
    }
  }
  // How far each pad shapes the land round it. Past that, nothing of it is worked out.
  const pads = sites.map(foundation);
  const yards: { y: number; past: number }[] = [];
  let deepest = 0,
    low = Infinity,
    high = -Infinity;
  for (let j = 0; j < count; j++) {
    const row = pads.filter(({ pad, far }) => Math.abs(j * step - extent - pad.z) <= far);
    for (let i = 0; i < count; i++) {
      const x = i * step - extent,
        z = j * step - extent,
        id = j * count + i;
      const base = raw(x, z),
        d = lanes[id]!,
        grade = deck[id]!;
      // Keep the carriageway and buildings level. Beyond their foundations let the
      // banks vary with the exposed material, using the same grain as the ground cover.
      let soil: number | undefined;
      // Level a facility before cutting in its approach. Outside the flat pad
      // the road must still control the shoulder, not an average with the yard.
      let ground = base,
        padWeight = 0;
      yards.length = 0;
      for (const { pad, y, r, reach, most, far, gap: setback } of row) {
        if (Math.abs(x - pad.x) > far) continue;
        const gap = setback(x, z);
        if (gap > most) continue;
        // The deeper the cut, the further back its face is laid, so a yard under a mountain is not left in a well.
        const cut = base - y;
        soil ??= grain(x, z);
        ground = mix(y, ground, bankBlend(gap - r, reach, soil, cut));
        const core = pad.radius ? gap : Math.hypot(x - pad.x, z - pad.z);
        padWeight = Math.max(padWeight, 1 - sm((core - (r - 6)) / 6));
        yards.push({ y, past: gap - r });
      }
      // Reassert each floor in a narrow strip. The old switch at the second pad's
      // outer radius could cut a ledge into the first even when the second had no weight.
      for (const { y, past } of yards) if (past < 12) ground = mix(y, ground, sm(past / 12));
      let val = ground;
      if (d < 46) {
        const bank = ground - grade;
        const shoulder = Math.min(33, 8 + 9 * (soil ?? grain(x, z)) + Math.abs(bank) * (bank < 0 ? 1.18 : 0.81));
        val = mix(grade - 0.22, ground, sm((d - core[id]!) / shoulder));
        // Swales form on the uphill side only. Taper them into level ground at
        // junctions, pads and decks. Their beds use the same triangles as tyres.
        const past = d - core[id]!;
        if (bank > 0 && past > 0 && past < 7 && !causeway[id] && grade > 1.5) {
          const channel = 1 - Math.abs(past - 3.5) / 3.5;
          val -= sm(channel) * sm(bank / 4) * (0.32 + 0.17 * (soil ?? grain(x, z)));
        }
        val = mix(val, ground, padWeight);
      }
      // Reference the actual ends of the span, not a second shoreline estimate
      // on a different row. No part of the river bank may emerge through the deck.
      if (causeway[id]) val = mix(val, Math.min(ground, val), channel(causeway[id], d));
      deepest = Math.max(deepest, Math.abs(base - val));
      heights[id] = val;
      low = Math.min(low, val);
      high = Math.max(high, val);
    }
  }
  const height = (x: number, z: number) => sample(heights, x, z, count);
  const roadDistance = (x: number, z: number) => sample(lanes, x, z, count);
  // When both banks meet on one triangle and bury an entire stream, fit
  // the two slopes to the stream's original width. Leave the deck and the
  // approaches alone, including their level footings.
  for (const { line } of roads) {
    const span = line.filter((p) => p.bridge);
    if (!span.length || span.some((p) => height(p.x, p.z) < 0)) continue;
    let run = ramp;
    const cells = new Set<number>();
    for (const [i, { x, z }] of span.entries()) {
      if (raw(x, z) < 0) {
        const bank = Math.min(i, span.length - 1 - i) * step;
        run = Math.min(run, Math.max(step, bank - footing - step / 2));
      }
      // A ground vertex whose closest road is this span lies within half
      // a station of either end of its nearest road segment along the deck.
      const u = Math.round((x + extent) / step),
        v = Math.round((z + extent) / step);
      const reach = Math.ceil(shore / step);
      for (let j = Math.max(0, v - reach); j <= Math.min(count - 1, v + reach); j++)
        for (let l = Math.max(0, u - reach); l <= Math.min(count - 1, u + reach); l++) {
          const k = j * count + l;
          if (causeway[k]! <= footing || lanes[k]! >= shore) continue;
          const d2 = (l * step - extent - x) ** 2 + (j * step - extent - z) ** 2;
          if (d2 <= lanes[k]! ** 2 + step ** 2 / 4 + 0.001) cells.add(k);
        }
    }
    for (const k of cells) {
      const old = channel(causeway[k]!, lanes[k]!);
      const weight = channel(causeway[k]!, lanes[k]!, run);
      if (weight <= old) continue;
      // Only undo the part of the bank still present after the first blend.
      const natural = raw((k % count) * step - extent, Math.floor(k / count) * step - extent);
      const y = heights[k]!;
      heights[k] = mix(y, Math.min(y, natural), (weight - old) / (1 - old));
      low = Math.min(low, heights[k]);
    }
  }
  const field = { height, roadDistance, water: 0, radius: extent };
  return { heights, lanes, low, high, field, deepest };
}
