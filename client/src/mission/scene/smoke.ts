// Shared stamp cache and world-space impact effects. No bound mission frame is required.
import type { G, Picture, Point } from '../render/g.ts';
import { fill, repainted } from '../render/repainted.ts';
import { clamp, cos, ease, hypot, max, mix, pi, sin } from './shared.ts';

/** A 2D context a stamp is painted with. */
export type Brush = OffscreenCanvasRenderingContext2D;

const stamps = new Map<string, Picture>();
/** The picture `key`, `w`×`h`, painted by `paint` the first time it is asked for. */
export function floorStamp(key: string, w: number, h: number, paint: (b: Brush) => void): Picture {
  if (!stamps.has(key)) {
    const c = new OffscreenCanvas(w, h);
    const b = c.getContext('2d')!;
    b.imageSmoothingEnabled = false;
    paint(b);
    stamps.set(key, c);
  }
  return stamps.get(key)!;
}
/** A repeatable pseudo-random number in [0, 1) for `j`. */
export function hashFloat(j: number) {
  const l = sin(j * 761.49 + 71092.7) * 11221.544;
  return l - Math.floor(l);
}
/** The sparks of an impact at `[x, y, z]`, `age` seconds after it. Each goes out as it meets the `floor`. */
export function drawSparks(g: G, [x, y, z]: Point, floor: number, age: number, steady: boolean, seed = 0) {
  if (age < 0 || age > 0.24) return;
  const t = age,
    k = 1 - t / 0.24,
    b = hashFloat(seed) * 2 * pi;
  const count = steady ? 3 : 7;
  for (let i = 0; i < count; i++) {
    const a = b + i * 2.4,
      u = 0.34 + hashFloat(11 * i + seed) * 1.1,
      v = 1 + hashFloat(37 * i + seed) * 2;
    const p = (s: number): Point => [x + v * s * cos(a), y + 0.012 + s * (u - 6.6 * s), z + v * s * sin(a)];
    const point = p(t);
    if (point[1] <= floor + 0.015) continue;
    g.rod(p(max(t - 0.026, 0)), point, 0.006 + 0.005 * k, i % 3 ? '#f69239' : '#ffd981', 3);
    g.glow(...point, 0.078, '#ff8730', k * 0.76);
  }
  if (!steady && age < 0.061) g.glow(x, y + 0.04, z, 0.32, '#ffbc60', 0.78 * (1 - age / 0.061));
}

// The renderer uses cutout materials. Ordered holes break up smoke instead of
// a semitransparent quad; the same noise sample is followed as each puff cools.
/** A puff of the frag's smoke: its noise `variant`, how hot and how faded, each cut to the stamps' steps. The first
 *  shell of a barrage shows some sixty at once, so they are painted and sent from memory. */
export const fragCloud = (() => {
  /** Colours as the pixels of a picture hold them. */
  const inks = (...colours: string[]) =>
    colours.map((c) => (0xff000000 | parseInt(c.slice(5) + c.slice(3, 5) + c.slice(1, 3), 16)) >>> 0);
  const puffs = new Map<number, Picture>();
  const ember = inks(
    '#151724',
    '#2a2529',
    '#403032',
    '#593331',
    '#823725',
    '#b7491e',
    '#e4641c',
    '#ff8a21',
    '#ffae3c',
    '#ffd671',
    '#ffefa7',
    '#fff6cf',
    '#fffff1',
  );
  const ash = inks('#10161f', '#1e222c', '#252935', '#30333b', '#3e4146', '#4d4d4d', '#686560', '#88796a');
  // Light the curled lower edges from the fire pocket below them. Keep the very same
  // coverage, temperature bins and cached textures as the cold ash. A world lamp still
  // reaches these cutouts through the same shader as nearby soldiers.
  const bank = inks('#17151d', '#2b2226', '#392b30', '#503836', '#64463c', '#795744', '#986f50', '#b99770');
  const noise = (x: number, y: number, s: number) => {
    const u = Math.floor(x),
      v = Math.floor(y),
      f = ease(x - u),
      t = ease(y - v);
    const h = (i: number, j: number) => hashFloat((u + i) * 137 + (v + j) * 73 + s);
    return mix(mix(h(0, 0), h(1, 0), f), mix(h(0, 1), h(1, 1), f), t);
  };
  const grain: Float32Array[] = [],
    N = 40;
  function field(id: number) {
    if (grain[id]) return grain[id];
    const map = (grain[id] = new Float32Array(N * N * 3));
    for (let i = 0; i < N * N; i++) {
      const x = ((i % N) + 0.5) / N,
        y = (Math.floor(i / N) + 0.5) / N,
        s = 917 * id;
      const body = noise(x * 5, y * 5, s),
        curl = noise(x * 12, y * 12, s + 9),
        grit = noise(x * 27, y * 27, s + 27);
      map[i * 3] =
        1 - hypot(x - 0.5, y - 0.5) * 2.5 + (body - 0.54) * 0.58 + (curl - 0.47) * 0.22 + (grit - 0.5) * 0.13;
      map[i * 3 + 1] = 0.55 * body + 0.32 * curl + 0.13 * grit;
      map[i * 3 + 2] = hashFloat(i + 98371 + id * 13);
    }
    return map;
  }
  return (variant: number, heat: number, fade: number) => {
    const id = variant % 4,
      H = Math.round(clamp(heat) * 9),
      D = Math.round(clamp(fade) * 7);
    const key = id + 4 * (H + 10 * D),
      known = puffs.get(key);
    if (known) return known;
    const puff = repainted(N, N, true);
    puffs.set(key, puff);
    fill(puff, (pixels) => {
      const map = field(id);
      for (let i = 0; i < N * N; i++) {
        const d = map[3 * i]!,
          n = map[3 * i + 1]!,
          a = map[3 * i + 2]!,
          y = Math.floor(i / N);
        if (d <= 0 || a > clamp(d * 3.6 + 0.075) * (1 - D / 7)) continue;
        const lit = H / 9,
          up = 1 - y / N;
        const coal = clamp((d - 0.2) * 0.42 + (n - 0.5) * 0.97 - up * 0.29 + (lit - 0.24) * 1.26);
        if (coal > 0 && H > 0) pixels[i] = ember[Math.round(1 + 11 * coal)]!;
        else {
          const ring = H > 0 && up + d * 0.46 < 0.41 + lit * 0.73 ? bank : ash;
          pixels[i] = ring[Math.round(7 * clamp(n * 0.95 + 0.37 * up - 0.34 * d - 0.13 + H * 0.014))]!;
        }
      }
    });
    return puff;
  };
})();
