// Keel Yard, ChatGPT's seeded material generator, and its adapter onto the pixel library, as The Hollow Orbit's
// `assets/keel.js` vendors them (`installKeel`). The yard's own samplers for its stage (`hull`, `coat`, `sidePlate`,
// `native`) and its scree, ice and treads are left out: nothing the mission draws reaches them.
import { schemes } from './pixels.ts';

const { max, min, abs, round, floor } = Math;
// Source colors use the stage's packed ABGR convention.
const rgb = (h: string) => (0xff000000 | parseInt(h.slice(4) + h.slice(2, 4) + h.slice(0, 2), 16)) >>> 0;
const ramp = (s: string) => s.split(' ').map(rgb);
const mod = (x: number, n: number) => x - floor(x / n) * n;
const iron = ramp('0e131d 141d28 1b2734 263545 344654 425664 506572 627580 7a8a8f 96a09e b1b6a9 d0c9ac');
const rust = ramp('392731 593634 7d4c39 9c613e be7b49 e69954 faba67 fcd782 ffeeb9 fff9d8');
const ice = ramp('1d4252 3a6f7e 5ca3a8 88d4c6 c5f4d8 e9faff');
const deck = ramp('1d2733 263542 354857 405460 4a606a 5d7279 6b8082 7e8d8c 969f95 b0b9aa cfc9aa');

/** One texel of the rail's 64-pixel band. */
function rail(u: number, v: number): number {
  const a = rust,
    m = iron,
    k = mod(u, 44),
    b = mod(u, 14);
  if (v === 0 || v === 7) return m[1]!;
  if (v === 1) return m[8]!;
  if (v === 2 || v === 6) return m[3]!;
  if (v < 6) return mod(b - round(v * 1.38), 14) < 7 ? a[v === 3 ? 6 : 5]! : m[2]!;
  if (v === 8) return m[5]!;
  if (k === 0 || v === 15) return m[0]!;
  if (k < 4 || k > 39) return m[k === 1 ? 5 : 2]!;
  if (k > 8 && k < 30 && v >= 10 && v < 14) return m[k % 4 === 2 ? 3 : 0]!;
  if (k >= 32 && k <= 37 && v === 11) return ice[k === 33 ? 5 : 2]!;
  return m[2]!;
}

// All public texture buffers below are RGBA, independent of GPU endianness.
const sizes: Readonly<Record<string, number>> = {
  deck: 256,
  wall: 256,
  lip: 32,
  rail: 64,
  grate: 64,
};
function mix(a: number, b: number, f: number): number {
  const c = (s: number) => round(((a >>> s) & 255) * (1 - f) + ((b >>> s) & 255) * f);
  return (0xff000000 | c(0) | (c(8) << 8) | (c(16) << 16)) >>> 0;
}

/** A yard material: its size and its colours (RGBA). */
export interface YardTile {
  w: number;
  h: number;
  base: Uint8ClampedArray;
}

/** A yard seeded by `seed`, worn by `wear` (0 to 100), in a faction's interior pigments; each tile made once. */
export function createYard({ seed = 62049, wear = 43, faction = 'steel' } = {}): { tile(id: string): YardTile } {
  if (!Number.isInteger(seed) || seed < 0 || seed > 4294967295 || !Number.isFinite(wear) || wear < 0 || wear > 100)
    throw new RangeError('Expected a uint32 seed and wear 0..100');
  if (!Object.hasOwn(schemes, faction)) throw new RangeError('Unknown interior palette ' + faction);
  // The yard takes dark, base, stripe in packed ABGR order.
  const [base, dark, stripe] = schemes[faction]!;
  const paint = [dark!, base!, stripe!].map((pigment) => rgb(pigment.slice(1)));
  const cache = new Map<string, YardTile>();
  function tile(id: string): YardTile {
    if (!Object.hasOwn(sizes, id)) throw new RangeError('Unknown yard material ' + id);
    if (!cache.has(id)) cache.set(id, generate(id));
    return cache.get(id)!;
  }
  function generate(id: string): YardTile {
    let state = seed >>> 0;
    for (const c of id) state = Math.imul(state ^ c.charCodeAt(0), 16777619) >>> 0;
    function rand(n: number) {
      let a = (state = (state + 0x6d2b79f5) >>> 0);
      a = Math.imul(a ^ (a >>> 15), 1 | a);
      a ^= a + Math.imul(a ^ (a >>> 7), 61 | a);
      return floor((((a ^ (a >>> 14)) >>> 0) * n) / 4294967296);
    }
    /** Where the yard drew a roughness, which nothing here shows: every draw after it keeps its place. */
    const skip = () => rand(1);
    const w = sizes[id]!,
      h = w,
      mask = w - 1,
      count = w * w,
      at = (x: number, y: number) => (y & mask) * w + (x & mask);
    const base = new Uint8ClampedArray(count * 4),
      height = new Uint8Array(count),
      lamps = new Uint8Array(count);
    function dot(x: number, y: number, c: number, z = 14, lamp = false) {
      const k = at(x, y),
        i = k * 4;
      height[k] = z;
      base[i] = c & 255;
      base[i + 1] = (c >>> 8) & 255;
      base[i + 2] = (c >>> 16) & 255;
      base[i + 3] = 255;
      if (lamp) lamps[k] = 1;
    }
    function rect(x: number, y: number, w: number, h: number, c: number, z?: number, lamp?: boolean) {
      for (let j = 0; j < h; j++) for (let i = 0; i < w; i++) dot(x + i, y + j, c, z, lamp);
    }
    function rivet(x: number, y: number) {
      rect(x - 1, y - 1, 3, 4, iron[2]!, 10);
      rect(x, y - 2, 1, 5, iron[2]!, 10);
      rect(x - 1, y + 2, 3, 1, iron[7]!, 14);
      rect(x, y - 1, 1, 2, iron[6]!, 13);
    }
    const wall = id === 'wall';
    if (wall || id === 'deck') {
      // Long floor plates and service hatches. The latter repeat the vent,
      // diamond stamp and twin catches of the original 41-pixel cargo face.
      const W = wall ? 64 : 128,
        H = 64;
      for (let y = 0; y < h; y += H)
        for (let x = 0; x < w; x += W) {
          const level = rand(3),
            p = wall ? iron : deck;
          skip();
          const warm = level === 1,
            metal = mix(p[wall ? 4 : 6]!, warm ? p[8]! : p[2]!, level === 0 ? 0.09 : 0.12);
          const enamel = mix(metal, paint[1]!, wall ? 0.35 : 0.09);
          const flip = rand(3);
          for (let j = 0; j < H; j++)
            for (let i = 0; i < W; i++) {
              const a = min(i, W - 1 - i),
                b = min(j, H - 1 - j),
                d = min(a, b, a + b - 5);
              const edge = i < a + 1 || j < b + 1;
              const z = d < 0 ? 5 : d === 0 ? 8 : d === 1 ? 12 : d === 2 ? 15 : 14;
              const c =
                d < 0
                  ? p[1]!
                  : d === 0
                    ? p[2]!
                    : d === 1
                      ? p[edge ? 6 : 3]!
                      : d === 2
                        ? p[edge ? 8 : 4]!
                        : a < 7 || b < 5
                          ? mix(enamel, p[2]!, 0.23)
                          : enamel;
              dot(x + i, y + j, c, z);
            }
          for (const i of [8, W - 9]) for (const j of [8, H - 9]) rivet(x + i, y + j);
          // First row also wraps the sub-metre front of a freight case. Keep
          // those vents intact. Above it, alternate blank doors and access bays.
          const service = wall && (y === 0 || ((x / 64 + (2 * y) / 64) & 3) === 1);
          if (wall && !service) {
            rect(x + 10, y + 13, 44, 37, mix(enamel, iron[1]!, 0.55), 11);
            rect(x + 11, y + 14, 42, 35, mix(enamel, iron[5]!, 0.25), 13);
            rect(x + 12, y + 15, 40, 1, mix(enamel, iron[7]!, 0.45), 14);
            rect(x + 15, y + 22, 4, 18, iron[2]!, 9);
            rect(x + 16, y + 25, 2, 12, iron[6]!, 15);
            rect(x + 20, y + 40, 28, 1, mix(enamel, iron[2]!, 0.4), 12);
            if (flip !== 1) {
              rect(x + 36, y + 21, 10, 6, paint[0]!, 13);
              rect(x + 37, y + 22, 8, 1, paint[2]!, 13);
              for (let j = 0; j < 3; j++) rect(x + 37 + j * 3, y + 24, 1 + ((level + j) & 1), 2, iron[7]!, 13);
            } else for (let j = 0; j < 3; j++) rect(x + 37, y + 22 + j * 4, 11, 2, iron[3]!, 11);
            rect(x + 11, y + 50, 42, 1, iron[5]!, 14);
            rect(x + 27, y + 54, 10, 2, iron[3]!, 12);
          } else if (wall) {
            rect(x + 14, y + 9, 36, 13, iron[6]!, 13);
            rect(x + 14, y + 8, 36, 13, iron[2]!, 10);
            for (let j = 0; j < 8; j++) {
              rect(x + 17 + j * 4, y + 10, 3, 9, iron[0]!, 4);
              rect(x + 16 + j * 4, y + 10, 1, 9, iron[5]!, 13);
            }
            for (let j = -8; j <= 8; j++) {
              const a = 8 - abs(j);
              rect(x + 32 - a, y + 37 + j, 1 + 2 * a, 1, paint[0]!, 13);
              if (a > 1) rect(x + 33 - a, y + 37 + j, 2 * a - 1, 1, mix(paint[1]!, metal, 0.38), 14);
            }
            rect(x + 30, y + 34, 4, 6, paint[0]!, 11);
            rect(x + 31, y + 35, 2, 3, paint[2]!, 14);
            rect(x + 13, y + 50, 38, 7, iron[2]!, 10);
            rect(x + 13, y + 57, 38, 1, iron[6]!, 13);
            rect(x + 15, y + 52, 16, 2, iron[0]!, 6);
            for (let i = 0; i < 3; i++) rect(x + 36 + i * 4, y + 52, 3, 2, i <= flip ? rust[5]! : iron[4]!, 13);
            if (flip === 0) {
              rect(x + 17, y + 52, 11, 2, ice[2]!, 11, true);
              rect(x + 18, y + 52, 5, 1, ice[4]!, 11, true);
            }
          } else {
            for (const j of [4, 52]) {
              rect(x + 52, y + j, 24, 8, deck[8]!, 14);
              rect(x + 52, y + j, 24, 7, deck[3]!, 10);
              rect(x + 55, y + j + 1, 18, 4, deck[1]!, 5);
              rect(x + 58, y + j + 2, 12, 3, deck[5]!, 11);
            }
            // Punched registration lines and stepped corner brackets.
            for (const i of [12, 99])
              for (const j of [6, 57]) {
                rect(x + i, y + j, 17, 1, deck[4]!, 12);
                rect(x + i, y + j + 1, 17, 1, deck[7]!, 14);
              }
            for (let i = 0; i < 3; i++) rect(x + 13 + i * 4, y + 50, 2, 4, flip === 2 ? paint[2]! : deck[4]!, 14);
            if (flip === 0) for (let i = 0; i < 2; i++) rect(x + 106 + i * 5, y + 10, 3, 4, paint[0]!, 14);
          }
          for (let i = 0; i < 34; i++) {
            const a = rand(W - 28) + 11,
              b = rand(31) + 15;
            if (wall && a > 12 && a < 51) continue;
            rect(x + a, y + b, 2 + rand(6), 1, mix(enamel, p[rand(2) ? 2 : 9]!, 0.14), 14);
          }
        }
    } else {
      for (let y = 0; y < w; y++)
        for (let x = 0; x < w; x++) {
          const t = y % 16,
            b = x % 16;
          if (id === 'lip') {
            const amber = ((x - y) & 15) < 8;
            const c =
              y === 0 || y === 31
                ? iron[1]!
                : y === 1 || y === 23
                  ? iron[8]!
                  : y === 2 || y === 22
                    ? iron[3]!
                    : y < 14
                      ? amber
                        ? rust[y < 5 ? 6 : 5]!
                        : iron[2]!
                      : y === 14
                        ? iron[1]!
                        : y === 15
                          ? iron[5]!
                          : y < 22
                            ? iron[1]!
                            : iron[4]!;
            const lamp = y >= 17 && y < 20 && x > 5 && x < 25 && x % 8 !== 0;
            const led = lamp ? ice[y === 17 ? 4 : 2]! : 0;
            dot(x, y, led || c, y < 2 ? 9 : y < 14 ? 16 : y < 22 ? 7 : 13, lamp);
          } else if (id === 'rail') {
            const band = y < 32,
              si = floor((x * (y < 16 ? 42 : 44)) / 64);
            const c = band
              ? rail(si, y >> 1)
              : y === 32
                ? iron[6]!
                : y === 60
                  ? iron[1]!
                  : b < 3
                    ? iron[2]!
                    : b === 3
                      ? iron[6]!
                      : iron[4]!;
            dot(x, y, c, band ? (y < 16 ? 17 : 9) : b < 3 ? 10 : 14, band && y >> 1 === 11 && si >= 32 && si <= 37);
          } else {
            const bars = x & 7,
              cross = y % 32;
            const c =
              cross < 2
                ? iron[3]!
                : cross === 2
                  ? iron[7]!
                  : cross === 3
                    ? iron[5]!
                    : bars === 0
                      ? iron[2]!
                      : bars === 1
                        ? iron[7]!
                        : bars < 4
                          ? iron[5]!
                          : t === 1
                            ? iron[3]!
                            : iron[1]!;
            dot(x, y, c, cross < 4 ? 16 : bars < 4 ? 14 : 4);
          }
        }
      if (id === 'rail') {
        for (const i of [8, 56]) rivet(i, 45);
      }
    }
    // Marks continue past tile edges. Prefix-stable wear only adds marks as it
    // increases. Lamps, open slots and caution contrast are protected.
    for (let n = 0; n < round((count * wear) / 21000); n++) {
      const a = rand(w),
        b = rand(w),
        len = 1 + rand(12),
        s = rand(3) - 1;
      const rusted = rand(5) === 0,
        high = rand(2);
      for (let j = 0; j < len; j++) {
        const x = a + j,
          y = b + round(s * j * 0.32) + rand(2),
          k = at(x, y),
          i = k * 4;
        if (height[k]! < 11 || lamps[k]) continue;
        let c = base[i]! | (base[i + 1]! << 8) | (base[i + 2]! << 16);
        c = mix(c, rusted ? rust[2]! : iron[high ? 10 : 2]!, rusted ? 0.57 : 0.43);
        dot(x, y, c, max(10, height[k]! - 1));
      }
    }
    return { w, h, base };
  }
  return { tile };
}
