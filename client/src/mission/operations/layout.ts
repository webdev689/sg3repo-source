import { cl, mix, sm } from '../field/kit.ts';
import type { Shape } from './geography.ts';
import { sample, step, type landscape, type XZ } from './land.ts';
import type { Province, SiteKind } from './provinces.ts';
import { apron, type CityPlace } from './cityPlace.ts';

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
  readonly seed: number;
  readonly province: Province;
  readonly land: ReturnType<typeof landscape> & { readonly formation: Shape };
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

export function earthworks(
  roads: Road[],
  sites: (XZ & { y: number; radius?: number; city?: CityPlace })[],
  raw: (x: number, z: number) => number,
  extent: number,
) {
  const count = (2 * extent) / step + 1;
  const N = count * count,
    heights = new Float32Array(N),
    lanes = new Float32Array(N).fill(128);
  const deck = new Float32Array(N),
    causeway = new Float32Array(N);
  // Distance field is rasterised only within the right of way. Preserve the bed
  // below every bridge. Terrain and deck remain separate at the same x/z.
  for (const { line } of roads) {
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
          deck[id] = mix(a.y, b.y, t);
          causeway[id] = a.bridge && b.bridge ? Math.min(i - 1 + t - begin, finish - i + 1 - t) * Math.sqrt(q) : 0;
        }
    }
  }
  // How far each pad shapes the land round it. Past that, nothing of it is worked out.
  const pads = sites.map((pad) => {
    const { city, y } = pad,
      r = city ? apron + 6 : pad.radius ? pad.radius + 9 : 37,
      reach = city ? 60 : 24,
      most = r + reach + 58;
    return { pad, city, y, r, reach, most, far: most + (city ? pad.radius! : 0) + 1 };
  });
  const yards: { y: number; past: number; reach: number }[] = [];
  let low = Infinity,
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
      // Level a facility before cutting in its approach. Outside the flat pad
      // the road must still control the shoulder, not an average with the yard.
      let ground = base,
        padWeight = 0;
      yards.length = 0;
      for (const { pad, city, y, r, reach, most, far } of row) {
        if (Math.abs(x - pad.x) > far) continue;
        const gap = city ? city.gap(x, z) : Math.hypot(x - pad.x, z - pad.z);
        if (gap > most) continue;
        // The deeper the cut, the further back its face is laid, so a yard under a mountain is not left in a well.
        ground = mix(y, ground, sm((gap - r) / (reach + 58 * sm((Math.abs(base - y) - 12) / 70))));
        padWeight = Math.max(padWeight, 1 - sm((gap - (r - 6)) / 6));
        yards.push({ y, past: gap - r, reach });
      }
      // No yard's long face may cut into the floor of another.
      if (yards.length > 1) for (const { y, past, reach } of yards) ground = mix(y, ground, sm(past / reach));
      let val = mix(grade - 0.22, ground, sm((d - 12) / (16 + Math.min(20, Math.abs(ground - grade) * 0.55))));
      val = mix(val, ground, padWeight);
      // Reference the actual ends of the span, not a second shoreline estimate
      // on a different row. No part of the river bank may emerge through the deck.
      if (causeway[id]) val = mix(val, Math.min(base, val), sm((causeway[id] - 6) / 11) * sm((31 - d) / 13));
      heights[id] = val;
      low = Math.min(low, val);
      high = Math.max(high, val);
    }
  }
  const height = (x: number, z: number) => sample(heights, x, z, count);
  const roadDistance = (x: number, z: number) => sample(lanes, x, z, count);
  const field = { height, roadDistance, water: 0, radius: extent };
  return { heights, lanes, low, high, field };
}
