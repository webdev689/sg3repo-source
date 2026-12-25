// A local metre grid for the road end of a site. Keep the ironwork and growth in the same palette as the Raum field.
import { cos, iron, sin, tau } from '../field/kit.ts';
import { random } from './land.ts';
import type { Colour, G, Point } from '../render/g.ts';
import { FINISH } from '../render/geometry.ts';

/** Glass takes the sky at a glancing angle. A shining face keeps its colour in shade, storm and haze. */
export const glazed = (colour: number) => colour | (FINISH.glass << 24);
export function shining(colour: number) {
  return colour | (FINISH.light << 24);
}

/** Rock is drawn in the beds and joints of the land's own cliffs. */
export const stony = (colour: Colour) => finished(colour, FINISH.stone);
const finished = (colour: Colour, finish: number) =>
  (typeof colour === 'number' ? colour : parseInt(colour.slice(1), 16)) | (finish << 24);

export const coal = '#151c22',
  steel = iron[3]!,
  frame = iron[0]!,
  trim = '#81928f',
  bone = '#c4c3ae',
  rust = '#9b492d',
  orange = '#e37338',
  yellow = '#ecb451',
  lamp = shining(0xffe7a0),
  signal = shining(0x90ffec);

export function siteFrame(x: number, y: number, z: number, angle: number, seed: number) {
  // A site owns its stream. Building one on demand never consumes a plant or another site's random number.
  const rnd = random(seed ^ 0x4219bac5);
  const mirror = rnd() < 0.5 ? -1 : 1;
  const c = cos(angle),
    s = sin(angle);
  const p = (u: number, v: number, w: number): Point => [x + c * u * mirror - s * w, y + v, z + s * u * mirror + c * w];
  return { p, mirror, rnd };
}

type Frame = ReturnType<typeof siteFrame>;
export function siteKit(g: G, x: number, y: number, z: number, angle: number, seed: number) {
  return kitOn(g, siteFrame(x, y, z, angle, seed), angle, seed);
}
/** A kit for one thing that stands in another's frame at (x, z), turned by `spin`, with its own random stream. */
export function insetKit(
  kit: SiteKit,
  x: number,
  z: number,
  spin: number,
  seed: number,
  y = 0,
  through?: (raw: Raw) => Raw,
): SiteKit {
  const c = cos(spin),
    s = sin(spin);
  const p = (u: number, v: number, w: number): Point => kit.p(x + u * c - w * s, y + v, z + u * s + w * c);
  return kitOn(kit.g, { p, mirror: kit.mirror, rnd: random(seed) }, kit.angle + kit.mirror * spin, seed, through);
}

/** The four calls everything a kit draws is made of, in its own frame. */
export interface Raw {
  readonly tri: (a: Point, b: Point, d: Point, col: Colour) => void;
  readonly quad: (a: Point, b: Point, d: Point, e: Point, col: Colour) => void;
  readonly box: (...at: [...Six, col: Colour, spin?: number, pitch?: number, roll?: number]) => void;
  readonly bar: (a: Point, b: Point, r: number, col: Colour, sides?: number) => void;
}
type Six = [u: number, v: number, w: number, width: number, height: number, depth: number];

function kitOn(
  g: G,
  { p, mirror, rnd }: Frame,
  angle: number,
  seed: number,
  /** Changes what is drawn on its way, as for a wall that has come down. */
  through: (raw: Raw) => Raw = (raw) => raw,
) {
  const { tri, quad, box, bar } = through({
    tri: (a, b, d, col) => g.tri(p(...a), p(...b), p(...d), col),
    quad: (a, b, d, e, col) => g.quad(p(...a), p(...b), p(...d), p(...e), col),
    box: (u, v, w, width, height, depth, col, spin = 0, pitch = 0, roll = 0) =>
      g.box(...p(u, v, w), width, height, depth, col, -angle - spin * mirror, pitch, roll * mirror),
    bar: (a, b, r, col, sides = 4) => g.rod(p(...a), p(...b), r, col, sides),
  });
  const drum = (u: number, w: number, bottom: number, top: number, r: number, col: Colour, n = 10) =>
    bar([u, bottom, w], [u, top, w], r, col, n);

  // Open, tapered sheet metal around a machine, wound so all bands share the same clocking.
  function skin(
    u: number,
    w: number,
    low: number,
    high: number,
    a: number,
    b: number,
    col: Colour,
    alt: Colour = col,
    n = 10,
  ) {
    const point = (i: number, h: number, r: number): Point => [
      u + r * sin((i * tau) / n),
      h,
      w + r * cos((i * tau) / n),
    ];
    for (let i = 0; i < n; i++) {
      quad(point(i, low, a), point(i + 1, low, a), point(i + 1, high, b), point(i, high, b), i % 3 ? col : alt);
    }
  }

  function stripe(u: number, v: number, w: number, width: number, tint: Colour = yellow) {
    const n = Math.floor(width / 0.48);
    for (let i = 0; i < n; i++) {
      const l = u + (i - n / 2) * 0.48;
      quad([l, v, w], [l + 0.23, v, w], [l + 0.42, v + 0.24, w], [l + 0.19, v + 0.24, w], tint);
    }
  }

  // Bearing pads and dunnage anchor the structures to the rock without any camera-dependent stamps.
  function mat(u: number, w: number, width: number, depth: number, col: Colour = frame) {
    box(u, -0.17, w, width, 0.4, depth, col);
  }
  /** A freight case on runners: posts at its corners, ribbed sides, clasps under its lid and a plate that says what
   *  is in it. */
  function crate(u: number, w: number, col: Colour, base = 0) {
    box(u, base + 0.47, w, 1.56, 0.94, 1.21, col);
    box(u, base + 0.87, w, 1.68, 0.11, 1.32, coal);
    box(u, base + 0.95, w, 1.3, 0.07, 0.94, col);
    for (const side of [-1, 1]) {
      box(u + 0.53 * side, base + 0.49, w, 0.12, 1, 1.27, frame);
      box(u + 0.5 * side, base + 0.05, w, 0.24, 0.12, 1.3, coal);
      for (const end of [-1, 1]) {
        box(u + 0.75 * side, base + 0.46, w + 0.575 * end, 0.14, 0.92, 0.14, steel);
        box(u + 0.24 * side, base + 0.76, w + 0.63 * end, 0.1, 0.2, 0.06, trim);
      }
      box(u + 0.79 * side, base + 0.44, w, 0.03, 0.5, 0.8, frame);
      box(u + 0.81 * side, base + 0.56, w, 0.05, 0.07, 0.42, trim);
      box(u, base + 0.3, w + 0.61 * side, 0.9, 0.05, 0.04, frame);
    }
    box(u - 0.18, base + 0.6, w + 0.62, 0.43, 0.13, 0.035, bone);
    box(u + 0.2, base + 0.6, w + 0.62, 0.13, 0.13, 0.035, orange);
  }

  /** A road barrier: a wide foot, faces that slope up to a rail, and a lamp at each end. */
  function wall(u: number, w: number) {
    box(u, 0.16, w, 4.6, 0.4, 1.23, frame);
    box(u, 0.7, w, 4.2, 0.86, 0.73, iron[5]!);
    box(u, 1.03, w, 4.29, 0.3, 0.78, coal);
    stripe(u, 0.91, w + 0.398, 4);
    for (const face of [-1, 1]) {
      const [low, high] = [w + face * 0.46, w + face * 0.37];
      quad([u - 2.1, 0.36, low], [u + 2.1, 0.36, low], [u + 2.1, 0.68, high], [u - 2.1, 0.68, high], iron[4]!);
      for (const at of [-1.05, 0, 1.05]) box(u + at, 0.42, w + face * 0.5, 0.16, 0.34, 0.2, steel);
    }
    for (const side of [-1, 1]) {
      box(u + side * 1.91, 0.5, w, 0.23, 1.25, 0.86, steel);
      box(u + side * 1.91, 1.17, w, 0.31, 0.1, 0.5, coal);
      box(u + side * 1.91, 1.24, w, 0.14, 0.08, 0.24, side < 0 ? lamp : signal);
      box(u + side * 2.24, 0.3, w, 0.12, 0.2, 0.3, trim);
      bar([u + side * 0.7, 1.2, w - 0.14], [u + side * 0.7, 1.2, w + 0.14], 0.035, trim);
    }
  }

  /** A site office: ribbed walls on a plinth, a door with a step, a lamp and a hood over it, a window behind slats, and
   *  its plant on the roof. */
  function cabin(u: number, w: number, paint: Colour) {
    mat(u, w, 7.7, 5.7);
    box(u, 1.54, w, 6.8, 3, 4.7, steel);
    box(u, 0.58, w, 6.86, 0.94, 4.8, frame);
    box(u, 3.1, w, 7.46, 0.34, 5.2, coal);
    box(u, 3.36, w, 7.12, 0.22, 5.1, paint);
    for (let i = 0; i < 7; i++) {
      if (Math.abs(i - 1.2) > 1) box(u - 2.94 + i * 0.98, 1.98, w + 2.37, 0.09, 1.86, 0.06, frame);
      box(u - 2.94 + i * 0.98, 1.98, w - 2.37, 0.09, 1.86, 0.06, frame);
    }
    box(u, 1.09, w - 2.42, 6.7, 0.08, 0.05, trim);
    box(u - 1.88, 1.23, w + 2.41, 1.64, 2.46, 0.2, coal);
    box(u - 1.88, 1.2, w + 2.54, 1.31, 2.27, 0.08, iron[2]!);
    for (const at of [0.62, 1.3, 1.98]) box(u - 1.88, at, w + 2.585, 1.02, 0.5, 0.03, iron[3]!);
    box(u - 1.38, 1.24, w + 2.62, 0.07, 0.34, 0.06, trim);
    box(u - 1.88, 0.09, w + 2.62, 1.5, 0.16, 0.36, trim);
    box(u - 1.88, 2.65, w + 2.45, 1.44, 0.14, 0.23, lamp);
    box(u - 1.88, 2.82, w + 2.52, 1.7, 0.07, 0.34, paint);
    box(u + 1.27, 1.89, w + 2.39, 3.01, 1.17, 0.13, coal);
    for (let i = 0; i < 3; i++) {
      box(u + 0.39 + 0.88 * i, 1.94, w + 2.47, 0.77, 0.63, 0.08, glazed(i === 1 ? 0x52716e : 0x30464b));
      box(u + 0.39 + 0.88 * i, 2.16, w + 2.53, 0.77, 0.04, 0.05, trim);
    }
    box(u + 1.27, 2.52, w + 2.44, 3.1, 0.07, 0.2, paint);
    box(u + 1.27, 1.32, w + 2.44, 3.06, 0.08, 0.2, trim);
    for (const side of [-1, 1]) {
      for (const end of [-1, 1]) box(u + side * 3.32, 1.55, w + end * 2.25, 0.32, 3.17, 0.41, frame);
      box(u + side * 3.4, 2.73, w, 0.12, 0.32, 3.96, paint);
      // A louvred vent in each end wall, and the pipe that runs up past it.
      box(u + side * 3.42, 1.7, w - 0.6, 0.08, 0.8, 1.2, coal);
      for (const at of [1.46, 1.62, 1.78, 1.94]) box(u + side * 3.47, at, w - 0.6, 0.05, 0.05, 1.1, trim);
      bar([u + side * 3.5, 0.1, w + 1.2], [u + side * 3.5, 2.9, w + 1.2], 0.07, trim, 6);
    }
    box(u + 1.44, 3.73, w, 2.4, 0.53, 1.9, frame);
    for (let i = 0; i < 5; i++) box(u + 0.6 + 0.4 * i, 4.06, w, 0.22, 0.16, 1.61, trim);
    drum(u + 0.94, w + 0.02, 3.98, 4.1, 0.42, coal, 10);
    box(u - 1.7, 3.58, w - 1.1, 0.7, 0.26, 0.7, coal);
    bar([u - 1.7, 3.6, w - 1.1], [u - 1.7, 5.3, w - 1.1], 0.04, trim);
  }

  // Five spans with sag between fixed endpoints. Supports are drawn separately.
  function cable(a: Point, b: Point, sag: number, r = 0.055) {
    let prev = a;
    for (let i = 1; i <= 5; i++) {
      const t = i / 5;
      const q: Point = [
        a[0] + (b[0] - a[0]) * t,
        a[1] + (b[1] - a[1]) * t - 4 * sag * t * (1 - t),
        a[2] + (b[2] - a[2]) * t,
      ];
      bar(prev, q, r, coal, 3);
      prev = q;
    }
  }
  return { g, angle, seed, p, mirror, tri, quad, box, bar, drum, skin, stripe, mat, crate, wall, cabin, cable, rnd };
}

export type SiteKit = ReturnType<typeof kitOn>;

/** Whatever is drawn through this has the lattice's own finish: clear at its edges, with a light inside. */
export function lattice(g: Pick<G, 'quad' | 'tri' | 'rod'>): Pick<G, 'quad' | 'tri' | 'rod'> {
  const grown = (colour: Colour) => finished(colour, FINISH.crystal);
  return {
    quad: (a, b, c, d, col) => g.quad(a, b, c, d, grown(col)),
    tri: (a, b, c, col) => g.tri(a, b, c, grown(col)),
    rod: (a, b, r, col, n) => g.rod(a, b, r, grown(col), n),
  };
}
