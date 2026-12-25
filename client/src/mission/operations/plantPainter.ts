// Paints a plant as the herbarium's were painted: its leaves, stems and pods are laid out in depth, lit from high on
// the left, and brought down to a few tones of each part's own ramp. Pure numbers, so a test can look at one.
import type { Point } from '../render/g.ts';
import { random } from './land.ts';

/** A part's tones, darkest first. */
export type Ramp = readonly number[];
export interface Painted {
  readonly width: number;
  readonly height: number;
  readonly data: Uint8ClampedArray<ArrayBuffer>;
  /** How tall the picture is in the world, metres. */
  readonly meters: number;
}
export interface Leaf {
  /** Which way it leaves the stem: 0 to the right, a quarter turn toward the eye. */
  readonly turn: number;
  /** How steeply it climbs at its root and at its tip, radians. */
  readonly rise: number;
  readonly fall: number;
  readonly long: number;
  readonly wide: number;
  readonly ramp: Ramp;
  /** Where along it is widest, 0 its root. */
  readonly belly?: number;
  /** How much brighter it is than its place would have it. */
  readonly lift?: number;
}

const light: Point = [-0.52, 0.74, 0.43];
const dot = (a: Point, b: Point) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2];
const unit = (a: Point): Point => {
  const l = Math.hypot(...a) || 1;
  return [a[0] / l, a[1] / l, a[2] / l];
};
const cross = (a: Point, b: Point): Point => [
  a[1] * b[2] - a[2] * b[1],
  a[2] * b[0] - a[0] * b[2],
  a[0] * b[1] - a[1] * b[0],
];
export const add = (a: Point, b: Point, k = 1): Point => [a[0] + b[0] * k, a[1] + b[1] * k, a[2] + b[2] * k];
/** The order a pixel's rounding turns in, so that two tones meet in a weave and not along a line. */
const weave = [
  0, 0.5, 0.125, 0.625, 0.75, 0.25, 0.875, 0.375, 0.1875, 0.6875, 0.0625, 0.5625, 0.9375, 0.4375, 0.8125, 0.3125,
];

export class Painter {
  readonly random: () => number;
  private readonly wide: number;
  private readonly high: number;
  private readonly scale: number;
  private readonly near: Float32Array;
  private readonly tone: Float32Array;
  private readonly ink: (Ramp | undefined)[];

  /** A sheet `across` by `up` metres, its foot in the middle of its lower edge, at `scale` pixels a metre. */
  constructor(across: number, up: number, scale: number, seed: number) {
    [this.wide, this.high, this.scale] = [Math.ceil(across * scale), Math.ceil(up * scale), scale];
    this.near = new Float32Array(this.wide * this.high).fill(-1e9);
    this.tone = new Float32Array(this.wide * this.high);
    this.ink = Array<Ramp | undefined>(this.wide * this.high);
    this.random = random(seed);
  }

  /** A number from `a` to `b`. */
  between(a: number, b: number) {
    return a + (b - a) * this.random();
  }

  private dab([x, y, z]: Point, tone: number, ramp: Ramp) {
    const u = Math.floor(this.wide / 2 + x * this.scale),
      v = Math.floor(this.high - 1 - y * this.scale),
      k = v * this.wide + u;
    if (u < 0 || v < 0 || u >= this.wide || v >= this.high || z <= this.near[k]!) return;
    [this.near[k], this.tone[k], this.ink[k]] = [z, tone, ramp];
  }

  /** A blade that climbs, bows over and ends in a point, folded along its middle. Its tip is given back. */
  leaf(root: Point, { turn, rise, fall, long, wide, ramp, belly = 0.3, lift = 0 }: Leaf): Point {
    const steps = Math.max(3, Math.ceil(long * this.scale * 1.7)),
      side: Point = [-Math.sin(turn), 0, Math.cos(turn)];
    let at = root;
    for (let i = 0; i <= steps; i++) {
      const t = i / steps,
        climb = rise + (fall - rise) * t * (0.4 + 0.6 * t),
        way: Point = [Math.cos(turn) * Math.cos(climb), Math.sin(climb), Math.sin(turn) * Math.cos(climb)],
        out = t < belly ? 0.45 + 0.55 * Math.sin((t / belly) * 1.571) : Math.cos(((t - belly) / (1 - belly)) * 1.571),
        half = (wide / 2) * out,
        cuts = Math.max(1, Math.ceil(half * this.scale * 2.2));
      const face = cross(side, way);
      for (let j = -cuts; j <= cuts; j++) {
        const s = j / cuts,
          // Half turned to the eye: a blade is curled, and a clump lit from the left is not dark on its right.
          up = unit(add(add(face, side, Math.sign(s) * 0.5), [0, 0, 0.75])),
          lit = dot(up, light),
          // Light comes through a thin leaf from behind.
          shade = 0.4 + 0.42 * (lit > 0 ? lit : -0.42 * lit) + 0.2 * t - 0.26 * (1 - t) ** 3 + lift;
        this.dab(add(at, side, s * half), shade + 0.1 * Math.min(0, at[2] * 1.4), ramp);
      }
      at = add(at, way, long / steps);
    }
    return at;
  }

  /** A round stem from one point to another, bowed `bow` metres to its side. */
  stem(from: Point, to: Point, thick: number, thin: number, ramp: Ramp, bow = 0, rough = 0) {
    const span = Math.hypot(to[0] - from[0], to[1] - from[1], to[2] - from[2]),
      steps = Math.max(2, Math.ceil(span * this.scale * 1.7)),
      flat = Math.hypot(to[0] - from[0], to[1] - from[1]) || 1,
      across: Point = [-(to[1] - from[1]) / flat, (to[0] - from[0]) / flat, 0];
    for (let i = 0; i <= steps; i++) {
      const t = i / steps,
        r = Math.max(0.4 / this.scale, thick + (thin - thick) * t),
        at = add(add(from, add(to, from, -1), t), across, bow * Math.sin(t * Math.PI)),
        cuts = Math.max(1, Math.ceil(r * this.scale * 2));
      for (let j = -cuts; j <= cuts; j++) {
        const s = j / cuts,
          front = Math.sqrt(1 - s * s),
          up: Point = [across[0] * s, across[1] * s + 0.15, front],
          bark = rough * (Math.sin(t * span * 23 + s * 5) * 0.5 + this.random() - 0.5);
        this.dab(add(add(at, across, s * r), [0, 0, front * r]), 0.36 + 0.5 * dot(up, light) + bark, ramp);
      }
    }
  }

  /** A pod, a cap or a stone: an egg `x` by `y` by `z` metres from its middle, whole or from `floor` up. */
  egg(at: Point, [x, y, z]: Point, ramp: Ramp, { floor = -1, lift = 0, rough = 0 } = {}) {
    const [cols, rows] = [Math.ceil(x * this.scale * 1.6), Math.ceil(y * this.scale * 1.6)];
    for (let j = -rows; j <= rows; j++)
      for (let i = -cols; i <= cols; i++) {
        const [u, v] = [i / cols, j / rows],
          left = 1 - u * u - v * v;
        if (left < 0 || v < floor) continue;
        const w = Math.sqrt(left),
          up = unit([u / x, v / y, w / z]);
        const shade = 0.34 + 0.56 * dot(up, light) + lift + rough * (this.random() - 0.5);
        this.dab(add(at, [u * x, v * y, w * z]), shade, ramp);
      }
  }

  /** A crystal: a spike with a lit face, a dark one and a bright edge between them. */
  shard(root: Point, to: Point, wide: number, ramp: Ramp, lift = 0) {
    const long = Math.hypot(to[0] - root[0], to[1] - root[1]) || 1,
      steps = Math.ceil(long * this.scale * 1.7),
      across: Point = [(to[1] - root[1]) / long, -(to[0] - root[0]) / long, 0],
      edge = this.between(-0.35, 0.15);
    for (let i = 0; i <= steps; i++) {
      const t = i / steps,
        half = (wide / 2) * (t < 0.62 ? 0.8 + 0.32 * t : (1 - t) / 0.38),
        cuts = Math.max(1, Math.ceil(half * this.scale * 2.2));
      for (let j = -cuts; j <= cuts; j++) {
        const s = j / cuts,
          ridge = Math.abs(s - edge) * half * this.scale < 0.6;
        const shade = (ridge ? 0.92 : s < edge ? 0.66 : 0.3) + 0.2 * (t - 0.5) + lift;
        const at = add(add(root, add(to, root, -1), t), across, s * half);
        this.dab(add(at, [0, 0, (1 - Math.abs(s - edge)) * half]), shade, ramp);
      }
    }
  }

  /** The picture, cut to what was painted. A lone edge toward the light is a tone brighter, one away a tone darker. */
  done(): Painted {
    const { wide, high, ink } = this;
    let [left, top, right] = [wide, high, 0];
    ink.forEach((ramp, k) => {
      if (!ramp) return;
      left = Math.min(left, k % wide);
      right = Math.max(right, k % wide);
      top = Math.min(top, Math.floor(k / wide));
    });
    // Both sides keep the same margin, so that the foot stays in the middle.
    left = Math.max(0, Math.min(left, wide - 1 - right));
    const [width, height] = [wide - 2 * left, high - top],
      data = new Uint8ClampedArray(width * height * 4);
    for (let y = 0; y < height; y++)
      for (let x = 0; x < width; x++) {
        const k = (y + top) * wide + x + left,
          ramp = ink[k];
        if (!ramp) continue;
        const open = (u: number, v: number) =>
          x + left + u < 0 || x + left + u >= wide || y + top + v < 0 || y + top + v >= high || !ink[k + u + v * wide];
        const rim = open(-1, 0) || open(0, -1) ? 0.07 : open(1, 0) || open(0, 1) ? -0.11 : 0,
          step = (this.tone[k]! + rim) * (ramp.length - 1) + (weave[(y % 4) * 4 + (x % 4)]! - 0.5) * 0.34 + 0.5;
        const color = ramp[Math.max(0, Math.min(ramp.length - 1, Math.floor(step)))]!;
        data.set([color >> 16, (color >> 8) & 255, color & 255, 255], (y * width + x) * 4);
      }
    return { width, height, data, meters: height / this.scale };
  }
}
