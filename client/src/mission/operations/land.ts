import type { SharedLand } from './watershed.ts';
import { mix, sm } from '../field/kit.ts';
import type { Bedding } from './geology.ts';
import type { Survey } from './watershed.ts';
/** Metres between two corners of the ground's grid. */
export const step = 4;
export interface XZ {
  x: number;
  z: number;
}
export const distance = (a: XZ, b: XZ) => Math.hypot(a.x - b.x, a.z - b.z);
export function random(seed: number) {
  let state = seed | 0;
  return () => {
    state = (state + 0x6d2b79f5) | 0;
    let t = Math.imul(state ^ (state >>> 15), state | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}
/** The same items in an order `r` gives. */
export function shuffled<T>(from: readonly T[], r: () => number): T[] {
  const deck = from.map((item) => [r(), item] as const);
  return deck.sort((a, b) => a[0] - b[0]).map(([, item]) => item);
}
export function noise(seed: number) {
  function hash(x: number, z: number, s: number) {
    let t = Math.imul(x ^ seed, 0x1f123bb5) ^ Math.imul(z, 0x5f356495) ^ s;
    t = Math.imul(t ^ (t >>> 16), 0x7feb352d);
    t = Math.imul(t ^ (t >>> 15), 0x846ca68b);
    return ((t ^ (t >>> 16)) >>> 0) / 4294967296;
  }
  return (x: number, z: number, scale: number, salt = 0) => {
    const u = x / scale,
      v = z / scale,
      a = Math.floor(u),
      b = Math.floor(v),
      p = sm(u - a),
      q = sm(v - b);
    return mix(
      mix(hash(a, b, salt), hash(a + 1, b, salt), p),
      mix(hash(a, b + 1, salt), hash(a + 1, b + 1, salt), p),
      q,
    );
  };
}
/** Sample the same value noise along the regular survey grid. Reuse the two lattice rows for all
 *  intervening heights. Interpolate across first, just like noise(), to preserve every placement bit. */
export function band(
  n: ReturnType<typeof noise>,
  count: number,
  scale: number,
  salt: number,
  pitch: number = step,
  extent = ((count - 1) * pitch) / 2,
) {
  const start = Math.floor(-extent / scale),
    length = Math.floor(((count - 1) * pitch - extent) / scale) - start + 2;
  const left = new Uint16Array(count),
    weight = new Float64Array(count),
    row = new Float64Array(count);
  for (let i = 0; i < count; i++) {
    const x = (i * pitch - extent) / scale;
    left[i] = Math.floor(x) - start;
    weight[i] = sm(x - Math.floor(x));
  }
  let north = new Float64Array(count),
    south = new Float64Array(count),
    last = -Infinity;
  const lattice = new Float64Array(length);
  const fill = (to: Float64Array, z: number) => {
    for (let i = 0; i < length; i++) lattice[i] = n((start + i) * scale, z * scale, scale, salt);
    for (let i = 0; i < count; i++) {
      const k = left[i]!;
      to[i] = mix(lattice[k]!, lattice[k + 1]!, weight[i]!);
    }
  };
  return (z: number) => {
    const v = z / scale,
      b = Math.floor(v),
      q = sm(v - b);
    if (last !== b) {
      if (last === b - 1) [north, south] = [south, north];
      else fill(north, b);
      fill(south, b + 1);
      last = b;
    }
    for (let i = 0; i < count; i++) row[i] = mix(north[i]!, south[i]!, q);
    return row;
  };
}

// Ground structure is the same at an individual root and in a survey scanline.
const grainOf = (broad: number, medium: number, fine: number) => broad * 0.6 + medium * 0.3 + fine * 0.1;
export function grainBand(n: ReturnType<typeof noise>, count: number) {
  const broad = band(n, count, 56, 508),
    medium = band(n, count, 17, 12),
    fine = band(n, count, 8, 15);
  return (z: number) => {
    const a = broad(z),
      b = medium(z),
      c = fine(z);
    for (let i = 0; i < count; i++) a[i] = grainOf(a[i]!, b[i]!, c[i]!);
    return a;
  };
}

/** What a seed's land is shaped and coloured by: its noise, and the grain of its soil. */
export function landscape(seed: number): {
  n: ReturnType<typeof noise>;
  grain: (x: number, z: number) => number;
  habitat?: (x: number, z: number) => number;
  runoff?: SharedLand;
  bedding?: Bedding;
  survey?: Survey;
} {
  const n = noise(seed);
  const grain = (x: number, z: number) => grainOf(n(x, z, 56, 508), n(x, z, 17, 12), n(x, z, 8, 15));
  return { n, grain };
}
// Match the two triangles used by the SG3 mission renderer, including on the diagonal.
export const gridOf = (op: { heights: Float32Array }) => {
  const count = Math.sqrt(op.heights.length);
  return { count, extent: ((count - 1) * step) / 2 };
};
export function sample(grid: Float32Array, x: number, z: number, count: number) {
  const extent = ((count - 1) * step) / 2;
  const a = Math.max(0, Math.min(count - 1, (x + extent) / step)),
    b = Math.max(0, Math.min(count - 1, (z + extent) / step));
  const i = Math.min(count - 2, Math.floor(a)),
    j = Math.min(count - 2, Math.floor(b)),
    idx = i + j * count,
    u = a - i,
    v = b - j;
  return u + v <= 1
    ? (1 - u - v) * grid[idx]! + u * grid[idx + 1]! + v * grid[idx + count]!
    : (u + v - 1) * grid[idx + count + 1]! + (1 - v) * grid[idx + 1]! + (1 - u) * grid[idx + count]!;
}
