// Raum's shared kit, as ChatGPT's `field/field.in.js` opens: its maths, its seeded generator, its palettes, the
// herbarium's species and the flora and convoy cut-outs the atlases fill.
import type { Picture, Point } from '../render/g.ts';

/** Math's own, by the reference's short names, and a full turn. */
export const { sin, cos, PI, abs, floor, min, max, round, hypot, atan2, pow } = Math,
  tau = 2 * PI;

/** A point that is built in place: the reference shifts a corner after making it. */
export type V = [number, number, number];

/** Linear blend, clamp to [0, 1], and smoothstep over [0, 1]. */
export const mix = (a: number, b: number, t: number): number => a + (b - a) * t,
  cl = (t: number): number => max(0, min(1, t)),
  sm = (v: number): number => {
    v = cl(v);
    return v * v * (3 - 2 * v);
  };
let seed = 175841;
/** Starts the generator over, as the cached batch does each time it is built. */
export function reseed(): void {
  seed = 175841;
}
/** The next number of the generator, in [0, 1). */
export function rand(): number {
  return (seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0) / 4294967296;
}
/** A number in [a, b), and an item of `a`, each by the generator's next number. */
export const R = (a: number, b: number): number => mix(a, b, rand()),
  pick = <T>(a: readonly T[]): T => a[floor(rand() * a.length)]!;
/** The point `t` of the way from `a` to `b`. */
export const lerpPoint = (a: Point, b: Point, t: number): V => [
  mix(a[0], b[0], t),
  mix(a[1], b[1], t),
  mix(a[2], b[2], t),
];
/** A blank picture `size` wide and `w` tall, for the 2D context to paint. */
export const rgba = (size: number, w = size): OffscreenCanvas => new OffscreenCanvas(size, w);
/** The palettes: peat, stone, the red growth's veins, and iron. */
export const ground = ['#5b5149', '#675a4f', '#60564a', '#524a44', '#706054', '#625548', '#564e45'];
export const stone = ['#423d3d', '#544b47', '#473f3c', '#594f48', '#60524b', '#413e40', '#615953'];
export const vein = ['#260f1b', '#3a1323', '#511727', '#742037', '#922238', '#bd2a37', '#db383c', '#fa584d'];
export const iron = ['#272f33', '#3b4344', '#474b48', '#465355', '#625b53', '#676b5f'];

/** The herbarium's twelve plants (`field/herbarium.json`, packed into the reference): each one's cell of the atlas,
 *  `[left, top, width, height]`, and its height in metres. The three trees are drawn from a sheet of their own. Rows of
 *  four: arch tree, lantern reed, bracken, sedge; living, dry, then Axis-transformed. */
export const species: readonly { id: string; rect: readonly [number, number, number, number]; meters: number }[] = [
  { id: 'green-arch', rect: [1, 10, 158, 182], meters: 6.5 },
  { id: 'green-lantern', rect: [175, 69, 130, 123], meters: 1.8 },
  { id: 'green-bracken', rect: [332, 95, 136, 97], meters: 1.08 },
  { id: 'green-sedge', rect: [490, 149, 140, 43], meters: 0.39 },
  { id: 'ash-arch', rect: [14, 217, 132, 167], meters: 6.2 },
  { id: 'ash-lantern', rect: [175, 231, 130, 153], meters: 1.55 },
  { id: 'ash-bracken', rect: [333, 287, 134, 97], meters: 1.11 },
  { id: 'ash-sedge', rect: [493, 333, 134, 51], meters: 0.45 },
  { id: 'axis-arch', rect: [14, 399, 132, 177], meters: 7.5 },
  { id: 'axis-lantern', rect: [175, 428, 130, 148], meters: 1.95 },
  { id: 'axis-bracken', rect: [333, 485, 134, 91], meters: 1.65 },
  { id: 'axis-sedge', rect: [489, 528, 142, 48], meters: 0.58 },
];
/** The three arch species share a sheet. Raum loads the plants and the 24 convoy headings together. */
export const flora: Picture[] = [],
  panthers: Picture[] = [];

/** Build a seeded Operations tile without consuming any of the Raum scene's random sequence. */
export function withFieldSeed(key: number, build: () => void): void {
  const saved = seed;
  seed = key >>> 0;
  try {
    build();
  } finally {
    seed = saved;
  }
}
