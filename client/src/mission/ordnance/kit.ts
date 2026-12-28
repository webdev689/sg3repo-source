// The strikes' shared kit: points and directions, a seeded generator, the colours of what is thrown, and the brush
// that lays cards and shards into the strikes' layer, sized and faced for the eye.
import type { Point } from '../render/g.ts';
import type { StrikeLayer } from '../render/strikeLayer.ts';

export type V = Point;
export const { min, max, abs, sin, cos, sqrt, floor, ceil, hypot, exp, PI } = Math;

export const UP: V = [0, 1, 0];
export const clamp = (v: number, a = 0, b = 1) => min(b, max(a, v));
export const mix = (a: number, b: number, t: number) => a + (b - a) * t;
export const add = (a: V, b: V): V => [a[0] + b[0], a[1] + b[1], a[2] + b[2]];
export const sub = (a: V, b: V): V => [a[0] - b[0], a[1] - b[1], a[2] - b[2]];
export const mul = (a: V, t: number): V => [a[0] * t, a[1] * t, a[2] * t];
export const along = (a: V, d: V, t: number): V => [a[0] + t * d[0], a[1] + t * d[1], a[2] + t * d[2]];
export const dot = (a: V, b: V) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2];
export const cross = (a: V, b: V): V => [
  a[1] * b[2] - a[2] * b[1],
  a[2] * b[0] - a[0] * b[2],
  a[0] * b[1] - a[1] * b[0],
];
export const norm = (p: V): V => mul(p, 1 / (hypot(...p) || 1));

/** Numbers in [0, 1) from `seed`: the same ones each frame, so that a burst keeps its shape as it ages. */
export function rng(seed: number): () => number {
  let s = seed | 0;
  return () => (s = (Math.imul(s, 1664525) + 1013904223) >>> 0) / 4294967296;
}

/** The three axes of a thing whose nose points along `d`, rolled about it: its right, its up and its nose. */
export function heading(d: V, roll = 0): [V, V, V] {
  const z = norm(d);
  const x = norm(cross(UP, z));
  const y = cross(z, x);
  const [c, s] = [cos(roll), sin(roll)];
  return [add(mul(x, c), mul(y, s)), add(mul(y, c), mul(x, -s)), z];
}

/** The colours of light, smoke, soil and flesh. */
export const TONE = {
  white: [1, 1, 1],
  gold: [1, 0.55, 0.144],
  orange: [1, 0.29, 0.046],
  smoke: [0.31, 0.29, 0.27],
  soot: [0.19, 0.18, 0.18],
  vapor: [0.6, 0.56, 0.49],
  dirt: [0.54, 0.344, 0.235],
  sand: [0.83, 0.61, 0.413],
  rock: [0.263, 0.19, 0.16],
  ash: [0.235, 0.2, 0.17],
  coal: [0.14, 0.123, 0.111],
  ochre: [0.68, 0.47, 0.33],
  ember: [1, 0.092, 0.058],
  ruby: [0.55, 0.084, 0.114],
  blood: [0.295, 0.055, 0.056],
} as const satisfies Record<string, V>;

/** How a card is painted: `strikeShader.ts` names each in its own words. */
export const STYLE = {
  smoke: 0,
  glow: 1,
  jet: 2,
  streak: 3,
  fire: 5,
  shock: 7,
  arc: 9,
  line: 10,
  plume: 11,
  soot: 12,
  hole: 13,
  tyre: 14,
  belt: 15,
} as const;

/** Lays cards and shards into `layer`, for the eye it holds. */
export class Brush {
  readonly layer: StrikeLayer;
  /** Horizontal bearing of the weather front. Undefined under a roof. */
  wind: V | undefined;
  constructor(layer: StrikeLayer) {
    this.layer = layer;
  }
  /** How far ahead of the eye a point is, and how much a pixel spans there. */
  depth = (c: V) => dot(sub(c, this.layer.view.eye), this.layer.view.ahead);
  pixel = (c: V) => max(0.0001, this.depth(c) * this.layer.view.pixel);

  quad(c: V, x: V, y: V, tint: V, a: number, style: number, seed = 0, k = 0): void {
    if (a > 0.008) this.put(this.layer.dust, c, x, y, tint, a, style, seed, k);
  }
  /** A shard of rock, metal or flesh (`kind` 0 plain, 1 flesh, 2 metal, 3 stone), `thick` through. */
  shard(c: V, x: V, y: V, tint: V, kind: number, thick: number): void {
    this.put(this.layer.shards, c, x, y, tint, 1, 0, kind, thick);
  }
  private put(
    cards: StrikeLayer['dust'],
    c: V,
    x: V,
    y: V,
    tint: V,
    a: number,
    style: number,
    seed: number,
    k: number,
  ): void {
    const at = cards.next();
    if (at < 0) return;
    const { data } = cards;
    data.set(c, at);
    data.set(x, at + 3);
    data.set(y, at + 6);
    data.set(tint, at + 9);
    data[at + 12] = a;
    data[at + 13] = style;
    data[at + 14] = seed;
    data[at + 15] = k;
  }
  /** A card that faces the eye, fading as the eye walks into it. */
  haze(c: V, w: number, h: number, tint: V, a: number, seed: number, k = 0, style: number = STYLE.smoke): void {
    const far = this.depth(c);
    if (far < 0.18) return;
    const { right, up } = this.layer.view;
    this.quad(c, mul(right, w), mul(up, h), tint, a * clamp((far - 0.18) / max(0.18, w * 0.86)), style, seed, k);
  }
  glow(c: V, r: number, tint: V, a: number): void {
    this.haze(c, r, r, tint, a, 0, 0, STYLE.glow);
  }
  /** A card stretched from `a` to `b`, `r` to each side of it, turned to the eye. */
  streak(a: V, b: V, r: number, alpha: number, style: number = STYLE.streak, seed = 0, k = 1, tint: V = TONE.white) {
    const c = mul(add(a, b), 0.5);
    const d = sub(b, a);
    if (this.depth(c) < 0.04) return;
    const side = norm(cross(d, sub(c, this.layer.view.eye)));
    this.quad(
      c,
      mul(d, 0.5),
      mul(side, style === STYLE.streak ? max(r, 0.65 * this.pixel(c)) : r),
      tint,
      alpha,
      style,
      seed,
      k,
    );
  }
  /** A ribbon of light from `a` to `b`, `w` wide to each side where it starts and `wide` where it ends; `plume` burns
   *  out along the way, as an engine's does. */
  ribbon(a: V, b: V, w: number, wide: number, tint: V, alpha: number, plume = false): void {
    const c = mul(add(a, b), 0.5);
    const d = sub(b, a);
    const side = norm(add(cross(d, sub(c, this.layer.view.eye)), [0.000001, 0, 0]));
    const most = max(w, wide);
    this.quad(c, mul(d, 0.5), mul(side, most), tint, alpha, plume ? STYLE.plume : STYLE.line, w / most, wide / most);
  }
}
