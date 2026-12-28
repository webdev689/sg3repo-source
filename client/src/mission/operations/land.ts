import type { SharedLand } from './watershed.ts';
import { mix, sm } from '../field/kit.ts';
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
/** What a seed's land is shaped and coloured by: its noise, and the grain of its soil. */
export function landscape(seed: number): {
  n: ReturnType<typeof noise>;
  grain: (x: number, z: number) => number;
  habitat?: (x: number, z: number) => number;
  runoff?: SharedLand;
} {
  const n = noise(seed);
  const grain = (x: number, z: number) => n(x, z, 56, 508) * 0.6 + n(x, z, 17, 12) * 0.3 + n(x, z, 8, 15) * 0.1;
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
