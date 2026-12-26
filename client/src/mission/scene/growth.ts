// What the Lattice grows out of a mission's ground, which its nests, its camps and its breaches are all made of: hooked
// crystal, roots that creep, soil that has split over them, and the plates it lifts. All of it follows the ground as
// that rises and falls, and none of it stops a body or a round.
import { scab, tendril } from '../field/infection.ts';
import { vein } from '../field/kit.ts';
import { lattice, shining } from '../operations/siteKit.ts';
import type { Colour, Point } from '../render/g.ts';
import { rgb } from '../render/geometry.ts';
import { field, g } from './frame.ts';
import { grade } from './level.ts';
import { groundStamp } from './groundStamp.ts';
import { abs, atan2, cos, hypot, max, min, pi, sin } from './shared.ts';
import { floorStamp, hashFloat } from './smoke.ts';

/** How alive a growth is: with a light in it, without one, or dead. */
export type Life = 'hot' | 'live' | 'dead';

/** Each from its foot to its point. */
const crystals: Readonly<Record<Life, readonly string[]>> = {
  hot: [vein[2]!, vein[3]!, vein[4]!, vein[5]!, vein[6]!, vein[7]!],
  live: [vein[0]!, vein[1]!, vein[2]!, vein[3]!, vein[4]!, vein[5]!],
  dead: ['#150f13', '#1d1519', '#261b20', '#302329', '#3a2b31', '#43333a'],
};
const withered = ['#1c1216', '#33232a', '#281a20', '#130d11'];
const seam = shining(0xfd5141),
  ember = shining(0xff8a5a);
/** Sides of a crystal. */
const facets = 5;

/** `colour` that many times as bright. */
export function shaded(colour: Colour, by: number): number {
  const part = (channel: number) => Math.round(255 * min(1, channel * by));
  const [r, gr, b] = rgb(colour);
  return (part(r) << 16) | (part(gr) << 8) | part(b);
}

/** The ground it has turned, `wide` metres across: black at the middle, and creeping out in threads at its rim. */
export function taint(x: number, z: number, wide: number, turn: number, up = 0.024) {
  const picture = floorStamp('latticeTaint', 144, 144, (b) => {
    for (let v = 0; v < 144; v++)
      for (let u = 0; u < 144; u++) {
        const [dx, dy] = [(u - 71.5) / 71.5, (v - 71.5) / 71.5],
          [r, a, grain] = [hypot(dx, dy), atan2(dy, dx), hashFloat(v * 144 + u)];
        const thread =
            abs(cos(a * 7.5 + 1.3 * sin(r * 8))) ** 16 + 0.7 * abs(cos(a * 5.5 + 2 - 1.7 * sin(r * 6))) ** 20,
          rim = 0.52 + 0.08 * cos(a * 5 + 1) + 0.06 * cos(a * 9 + 2.4) + 0.3 * min(1, thread);
        if (r > 0.99 || grain > (rim - r) * 7) continue;
        const web = abs(sin(a * 11 + 5 * sin(r * 13)) + 0.6 * sin(r * 41 + 3 * cos(a * 4)));
        const ink =
          web < 0.13 ? ['#6b1c2c', '#551726'] : r < rim * 0.55 ? ['#10080d', '#180b12'] : ['#1f1017', '#2a121c'];
        b.fillStyle = ink[(grain * 97) & 1]!;
        b.fillRect(u, v, 1, 1);
      }
  });
  groundStamp(picture, x, up, z, wide, wide, turn, true);
}

/** The soil here, turned over by what came through it. */
export const bed = (): number => field?.bed ?? 0x3f3a39;

/** A hooked crystal out of the ground at a point: `high` metres, its point `lean` metres out the way it faces, and
 *  `wide` at its middle. */
export function hook(
  ...[x, z, turn, high, lean, wide, life, seed, deck]: [
    ...at: [x: number, z: number, turn: number],
    ...size: [high: number, lean: number, wide: number],
    life: Life,
    seed: number,
    deck?: number,
  ]
) {
  const pen = lattice(g),
    ink = crystals[life],
    [c, s, y] = [cos(turn), sin(turn), deck ?? grade(x, z)];
  const ring = (f: number, r: number) =>
    Array.from({ length: facets }, (_, k): Point => {
      const a = turn + hashFloat(seed) + (k * 2 * pi) / facets,
        out = lean * f ** 2.1,
        up = f ? high * f * (1 + 0.09 * (hashFloat(seed + k * 7 + f) - 0.5)) : deck === undefined ? -0.3 : 0;
      return [x + c * out + cos(a) * r, y + up, z + s * out + sin(a) * r];
    });
  const [foot, waist, neck] = [ring(0, wide * 0.86), ring(0.27, wide), ring(0.66, wide * 0.6)],
    tip: Point = [x + c * lean, y + high, z + s * lean];
  for (let k = 0; k < facets; k++) {
    const n = (k + 1) % facets,
      shade = (k + Math.floor(seed)) % 3;
    pen.quad(foot[k]!, waist[k]!, waist[n]!, foot[n]!, ink[shade % 2]!);
    pen.tri(waist[k]!, neck[k]!, neck[n]!, ink[1 + shade]!);
    pen.tri(waist[k]!, neck[n]!, waist[n]!, ink[2 + (shade % 2)]!);
    pen.tri(neck[k]!, tip, neck[n]!, ink[3 + shade]!);
  }
  if (life !== 'hot') return;
  g.rod(waist[0]!, neck[0]!, wide * 0.07, seam, 3);
  g.rod(neck[0]!, tip, wide * 0.05, ember, 3);
}

/** A stand of crystal round a point, the tallest `high` metres and leaning out the way it faces. */
export function stand(
  ...[x, z, turn, high, life, seed]: [x: number, z: number, turn: number, high: number, Life, seed: number]
) {
  const many = 4 + Math.floor(3 * hashFloat(seed));
  for (let n = 0; n < many; n++) {
    const spread = n ? (hashFloat(seed + n) - 0.5) * 3.4 : 0,
      out = n ? high * (0.16 + 0.3 * hashFloat(seed + n + 11)) : 0,
      tall = high * (n ? 0.3 + 0.42 * hashFloat(seed + n + 23) : 1),
      a = turn + spread;
    hook(
      x + cos(a) * out,
      z + sin(a) * out,
      a,
      tall,
      tall * (0.26 + 0.3 * hashFloat(seed + n + 5)),
      0.05 + tall * 0.13,
      life,
      seed + n,
    );
  }
}

/** A root that creeps `long` metres over the ground from a point and rises off it here and there. */
export function root(
  ...[x, z, turn, long, thick, seed, dead = false]: [
    ...at: [x: number, z: number, turn: number],
    ...size: [long: number, thick: number],
    seed: number,
    dead?: boolean,
  ]
) {
  const parts = 8,
    bends = hashFloat(seed) * 6;
  const points = Array.from({ length: parts + 1 }, (_, i): Point => {
    const f = i / parts,
      a = turn + 0.5 * f * sin(bends + f * 4),
      [u, v] = [x + cos(a) * long * f, z + sin(a) * long * f],
      arch = thick * (0.35 + 2.4 * max(0, sin(bends + f * 7)) * (1 - f));
    return [u, grade(u, v) + arch, v];
  });
  tendril(g, points, thick, dead ? withered : scab);
}

/** A split in the ground `long` metres from a point, its lips pushed up and a light down in it, `share` of it open so
 *  far. It forks once on its way. */
export function fissure(
  ...[x, z, turn, long, wide, share, seed, dead = false]: [
    ...at: [x: number, z: number, turn: number],
    ...size: [long: number, wide: number, share: number],
    seed: number,
    dead?: boolean,
  ]
) {
  const steps = Math.ceil((long * share) / 0.42);
  if (!steps) return;
  const soil = bed();
  let [u, v, a] = [x, z, turn];
  const edges = Array.from({ length: steps + 1 }, (_, i) => {
    const gone = (i * 0.42) / (long * share),
      half = wide * 0.5 * (1 - gone) ** 0.7 * (0.75 + 0.5 * hashFloat(seed + i)) + 0.004,
      [px, pz] = [-sin(a), cos(a)];
    const at = (side: number, up: number): Point => {
      const [e, w] = [u + px * side, v + pz * side];
      return [e, grade(e, w) + up, w];
    };
    const lip = 0.02 + half * 0.36;
    const across = { half, out: [at(-half - lip * 2.4, 0.006), at(half + lip * 2.4, 0.006)] as const };
    const made = {
      ...across,
      lips: [at(-half, lip), at(half, lip)] as const,
      deep: [at(-half * 0.55, 0.02), at(half * 0.55, 0.02)],
    };
    a += (hashFloat(seed + i * 3 + 50) - 0.5) * 1.25 + 0.4 * (turn - a);
    [u, v] = [u + cos(a) * 0.42, v + sin(a) * 0.42];
    if (i === Math.floor(steps * 0.45) && long > 1.6 && steps > 3)
      fissure(u, v, a + (hashFloat(seed + 9) < 0.5 ? -0.8 : 0.8), long * 0.42, wide * 0.55, share, seed + 31, dead);
    return made;
  });
  for (let i = 1; i <= steps; i++) {
    const [from, to] = [edges[i - 1]!, edges[i]!],
      heat = 1 - i / (steps + 1);
    for (const side of [0, 1] as const) {
      g.quad(from.out[side], from.lips[side], to.lips[side], to.out[side], shaded(soil, side ? 0.62 : 0.8));
      g.quad(from.lips[side], from.deep[side]!, to.deep[side]!, to.lips[side], dead ? '#120d10' : '#2b0f18');
    }
    const core = dead ? '#0d090c' : shining(shaded(heat > 0.55 ? 0xff7a4a : 0xe03440, 0.5 + 0.6 * heat));
    g.quad(from.deep[0]!, from.deep[1]!, to.deep[1]!, to.deep[0]!, core);
  }
}

/** A plate of the ground, `out` from a point the way it lies, whose near edge something has lifted by `lift`. */
export function plate(
  ...[x, z, turn, out, deep, half, lift, seed]: [
    ...at: [x: number, z: number, turn: number],
    ...size: [out: number, deep: number, half: number],
    lift: number,
    seed: number,
  ]
) {
  const soil = shaded(bed(), 0.92 + 0.3 * hashFloat(seed));
  const at = (r: number, side: number, up: number): Point => {
    const [u, v] = [x + cos(turn) * r - sin(turn) * side, z + sin(turn) * r + cos(turn) * side];
    return [u, grade(u, v) + up, v];
  };
  const jut = 0.16 + 0.3 * hashFloat(seed + 1),
    thick = 0.13 + 0.12 * hashFloat(seed + 2),
    tilt = (hashFloat(seed + 3) - 0.5) * 0.4 * lift;
  const near = [at(out, -half, lift - tilt), at(out - jut, half * 0.1, lift), at(out + 0.1, half * 0.92, lift + tilt)],
    far = [
      at(out + deep, half * 0.8, -0.04),
      at(out + deep * 1.12, 0, -0.04),
      at(out + deep * 0.94, -half * 0.86, -0.04),
    ];
  const middle = at(out + deep * 0.42, 0, lift * 0.66 + 0.03),
    rim = [...near, ...far];
  for (const [i, corner] of rim.entries()) {
    const next = rim[(i + 1) % rim.length]!;
    g.tri(corner, next, middle, i % 2 ? soil : shaded(soil, 1.12));
    // Its broken edge, and its underside in the light of what lifted it.
    const [low, below] = [corner, next].map(([u, y, v]): Point => [u, max(grade(u, v) - 0.05, y - thick), v]) as [
      Point,
      Point,
    ];
    g.quad(corner, next, below, low, i < 2 ? '#4a1822' : shaded(soil, 0.62));
  }
}
