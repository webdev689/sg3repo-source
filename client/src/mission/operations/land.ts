import type { Province } from './provinces.ts';
import { cl, mix, sm, tau } from '../field/kit.ts';
export const extent = 768,
  step = 4,
  count = (2 * extent) / step + 1;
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
/** Which way the prevailing wind blows over a seed's land. */
export function windAt(seed: number): XZ {
  const heading = (((seed * 137) % 359) / 359) * tau;
  return { x: Math.cos(heading), z: Math.sin(heading) };
}
// A canyon collects runoff. Its bends, freshwater terraces and width belong to the seed.
// Local relief is added before cutting the banks so no random ridge can dam the channel.
export function landscape(p: Province, seed: number) {
  const n = noise(seed),
    r = random(seed ^ 168377);
  // The millions digit group selects the formation. The full seed drives local relief.
  const region = Math.floor(seed / 1000000) % 3;
  const formation = ['Valley', 'Divide', 'Fault'][region]!;
  const dip = seed % 2 === 0 ? 1 : -1;
  // Longitudinal shear fades to zero before the first bank road. The same
  // mapping bends the bridge and its bed without displacing an approach pad.
  const offsetZ = (x: number) =>
    region === 0
      ? 0
      : region === 1
        ? dip * 118 * sm(1 - Math.abs(x) / 211)
        : dip * 68 * Math.sin(x * 0.021) * sm((211 - Math.abs(x)) / 113);
  const offset = r() * 6,
    bend = 35 + r() * 42,
    fold = r() * 3.14,
    k = Math.cos(fold),
    l = Math.sin(fold);
  const channel = (z: number) =>
    Math.sin(z / 247 + offset) * bend + Math.sin(z / 102 - offset) * 32 + Math.sin(z / 58 + offset) * 9;
  const width = (z: number) =>
    (p.terrain === 'ocean'
      ? 80
      : p.terrain === 'frost'
        ? 51
        : p.terrain === 'cinder'
          ? 16
          : p.terrain === 'spore'
            ? 31
            : 21) *
    (0.65 + 0.68 * n(z, 5, 108, 97));
  const basins = Array.from({ length: 6 }, () => ({ x: r() * 1300 - 650, z: r() * 1300 - 650, r: 85 + r() * 181 }));
  const grain = (x: number, z: number) => n(x, z, 56, 508) * 0.6 + n(x, z, 17, 12) * 0.3 + n(x, z, 8, 15) * 0.1;
  function raw(x: number, z: number) {
    const d = Math.abs(x - channel(z)),
      shore = d - width(z) + (n(x, z, 34, 177) - 0.5) * 9 + (n(x, z, 94, 147) - 0.5) * 12;
    const u = x * k + z * l + 58 * n(x, z, 129, 61),
      v = z * k - x * l + 45 * n(x, z, 118, 41);
    const base = n(u, v, 290, 57),
      b = n(u, v, 116, 281),
      a = n(u, v, 55, 63);
    const crag = 1 - Math.abs(2 * n(u * 1.5, v * 0.66, 160, 51) - 1);
    const cuts = 0.82 * crag * crag + 0.18 * a;
    const bank = sm((shore + 12) / 155),
      peaks = sm((Math.max(Math.abs(x), Math.abs(z)) - 575) / 405);
    const fine = (n(x, z, 22, 93) - 0.5) * 3.5 + (n(x, z, 8, 76) - 0.5) * 1.4;
    let h = 0;
    switch (p.terrain) {
      case 'frost': {
        const spine = Math.pow(cuts, 2) * 112;
        h = 10 + 65 * base * base + spine * (0.2 + base) + 19 * b + 12 * a;
        h += 16 * sm((shore - 5) / 33) - 16;
        break;
      }
      case 'spore': {
        const valley = 34 * base + 15 * b + 7 * a + 57 * cuts * base;
        h = 3 + valley * 0.63 + 17 * sm((valley - 45) / 14) + 12 * sm((valley - 64) / 7);
        break;
      }
      case 'ocean': {
        const marsh = base * 27 + 13 * b + 9 * a + 5 * cuts;
        h = marsh - 23 + sm((marsh - 26) / 9) * (12 + 25 * cuts) + 44 * sm((marsh - 35) / 8);
        break;
      }
      case 'cinder': {
        const rim = Math.hypot(x + 95 * Math.sin(offset), z + 100 * Math.cos(offset)) + 85 * (b - 0.5);
        h =
          12 +
          base * 29 +
          cuts * 35 +
          a * 6 +
          Math.max(0, 1 - Math.abs(rim - 410) / 124) ** 1.3 * (56 + b * 39) -
          24 * sm((315 - rim) / 151);
        break;
      }
      case 'desert': {
        let rings = 0;
        for (const c of basins) {
          const radius = Math.hypot(x - c.x, z - c.z) + (a - 0.5) * 16;
          rings += Math.max(0, 1 - Math.abs(radius - c.r) / 42) * 21 - 7 * cl((c.r - radius) / 58);
        }
        const mesa = 41 * base + 33 * b + 14 * a + 15 * cuts;
        h = 4 + rings + mesa * 0.44 + 28 * sm((mesa - 52) / 6) + 31 * sm((mesa - 69) / 5);
        break;
      }
      case 'storm': {
        // Long backs of rock, scoured down one way by a wind that never drops.
        const scour = 1 - Math.abs(Math.sin(u * 0.021 + 1.6 * b));
        h = 9 + base * 34 + 13 * b + 9 * a + scour * scour * (14 + 40 * base) + 18 * cuts;
        break;
      }
      case 'crystal': {
        const fins = sm((Math.sin(u * 0.033 + v * 0.007 + 3 * b) - 0.18) / 0.8);
        h = 12 + base * 27 + 14 * b + fins * (8 + 77 * a) + 27 * cuts + 25 * sm((cuts - 0.65) / 0.14);
        break;
      }
    }
    if (region === 1) {
      // A serrated high divide, interrupted by saddles. The road engineer
      // must choose between cutting a flank and contouring a spur.
      const ridge = Math.abs(Math.abs(x) - 371 - 81 * Math.sin(z * 0.009 + offset) - 60 * (a - 0.5));
      h += Math.max(0, 1 - ridge / 108) ** 1.65 * (41 + 71 * b) * sm((n(x, z, 162, 741) - 0.2) / 0.43);
    }
    if (region === 2) {
      // Subsidence forms an enclosed second basin away from the active fault,
      // with collapsed shelves and detached islands.
      const floor =
        Math.hypot((x - dip * 407) * 1.21, z * 0.68 + 90 * Math.cos(fold)) + (b - 0.5) * 107 + (a - 0.5) * 26;
      h =
        mix(4 + 7 * b + 36 * sm((b - 0.51) * 2.7), h, sm((floor - 159) / 64)) +
        37 * Math.max(0, 1 - Math.abs(floor - 241) / 62);
    }
    const lip =
      p.terrain === 'ocean'
        ? 1.6
        : p.terrain === 'frost'
          ? 15
          : p.terrain === 'crystal'
            ? 18
            : p.terrain === 'spore'
              ? 6
              : 9;
    const bed = mix(-9, lip, sm((shore + 14) / 29));
    const islets = p.terrain === 'ocean' ? 16 * sm((n(x, z, 54, 82) - 0.55) / 0.33) * sm((-shore - 18) / 28) : 0;
    const crest = (30 + base * 108 + cuts * 166 + b * 61) * peaks;
    const terrain =
      mix(bed, Math.max(p.terrain === 'ocean' ? -7 : 3, h), bank) +
      fine * (0.4 + bank * 0.7) +
      crest * sm((shore + 48) / 97) +
      islets;
    if (region !== 1 || p.terrain === 'crystal') return terrain;
    // The divide separates two inlets. A low, winding saddle between the crags
    // connects the banks for infantry. Its ends merge into the higher shore.
    const centre = Math.sin(x * 0.011 + offset) * 37 + 23 * (b - 0.5);
    const delta = Math.abs(z - centre);
    const saddle = 14 + 22 * base + 7 * b + 11 * sm((delta - 22) / 40) + 4 * a;
    const shelf = sm((161 - delta) / 90) * sm((354 - Math.abs(x)) / 125);
    return mix(terrain, Math.max(terrain, saddle + fine * 0.5), shelf);
  }
  return { raw, n, channel, width, grain, offsetZ, formation, region };
}
// Match the two triangles used by the SG3 mission renderer, including on the diagonal.
export const gridOf = (op: { heights: Float32Array }) => {
  const count = Math.sqrt(op.heights.length);
  return { count, extent: ((count - 1) * step) / 2 };
};
export function sample(grid: Float32Array, x: number, z: number, size = count) {
  const count = size,
    extent = ((size - 1) * step) / 2;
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
