// The walls every city building is made of. One volume is a box of floors with a window order on each side that has
// something to look at. All three levels of detail read the same hash, so a lit window stays lit as the eye comes near.
import type { Colour, Point } from '../render/g.ts';
import { char, glass, type Colony } from './colony.ts';
import { storey } from './cityPlan.ts';
import { tone } from './ecology.ts';
import { castConcrete, bone, coal, frame, rust, steel, trim, glazed, shining } from './siteKit.ts';
import type { Terrain } from './provinces.ts';

/** 0 near, 1 across a few blocks, 2 the skyline. */
export type Level = 0 | 1 | 2;
export type Order = 'ribbon' | 'grid' | 'punched' | 'fins';
export interface Look {
  wall: number;
  metal: Colour;
  accent: Colour;
  order: Order;
  /** The share of windows with a light on. */
  lit: number;
  damage: number;
  seed: number;
}

/** Each terrain's masonry, light to dark, so a street is never one colour. */
export const masonry: Record<Terrain, readonly number[]> = {
  spore: [0xb9ad8c, 0x8f9a7d, 0x6f7f74, 0xa58a6a, 0x5c6a62],
  ocean: [0x9fb0a0, 0x5f8583, 0x7c8f86, 0xb49a74, 0x4b6a6c],
  frost: [0xaebcc2, 0x7f93a5, 0x5d7188, 0x94877c, 0x66707a],
  cinder: [0x7d6a5c, 0x5a4a45, 0x8f5a41, 0x6b5f58, 0x473d3d],
  desert: [0xd0b083, 0xb98f62, 0xa67a55, 0x8d8a74, 0x6f6a5f],
  crystal: [0x9a8d88, 0x77697a, 0x5f5666, 0x8a7468, 0x524c5a],
  storm: [0x98a2ae, 0x6c7a8c, 0x55617a, 0x857a68, 0x454d5c],
};

export function hash(seed: number, a: number, b = 0, c = 0): number {
  let t = Math.imul(seed ^ Math.imul(a + 11, 0x1f123bb5), 0x5f356495) ^ Math.imul(b + 7, 0x7feb352d) ^ (c * 0x846ca6b);
  t = Math.imul(t ^ (t >>> 15), 0x846ca68b);
  return ((t ^ (t >>> 13)) >>> 0) / 4294967296;
}

/** A box's four sides round (ox, oz): front, right, back, left. `u` runs left to right as seen from outside. */
export function walls(c: Colony, hw: number, hd: number, ox = 0, oz = 0) {
  const at = (s: number, u: number, y: number, out = 0): Point =>
    s === 0
      ? [ox + u, y, oz + hd + out]
      : s === 1
        ? [ox + hw + out, y, oz - u]
        : s === 2
          ? [ox - u, y, oz - hd - out]
          : [ox - hw - out, y, oz + u];
  const len = (s: number) => (s % 2 ? hd : hw);
  const pane = (s: number, u0: number, u1: number, y0: number, y1: number, out: number, col: Colour) =>
    c.quad(at(s, u0, y0, out), at(s, u1, y0, out), at(s, u1, y1, out), at(s, u0, y1, out), col);
  const slab = (s: number, u: number, y: number, out: number, l: number, h: number, t: number, col: Colour) => {
    const [x, , z] = at(s, u, y, out);
    if (s % 2) c.box(x, y, z, t, h, l, col);
    else c.box(x, y, z, l, h, t, col);
  };
  return { at, len, pane, slab };
}
export type Walls = ReturnType<typeof walls>;

const panes = [glass, 0x2b444a, 0x3b5055, 0x1d3036, 0x34474a].map(glazed);
const lights = [0xffe7a0, 0xe9c98a, 0xffd99a, 0x8fc4c2].map(shining);

/** A box of whole floors from `y0` to `y1`, dressed on the sides `open` says anyone can see. */
export function volume(
  c: Colony,
  level: Level,
  [x, z]: readonly [number, number],
  [hw, hd]: readonly [number, number],
  [y0, y1]: readonly [number, number],
  look: Look,
  open: readonly number[] = [2, 2, 2, 2],
): void {
  const { box } = c;
  const f = walls(c, hw, hd, x, z);
  const { wall, metal, accent, order, seed, damage } = look;
  const floors = Math.max(1, Math.round((y1 - y0) / storey)),
    rise = (y1 - y0) / floors;
  box(x, (y0 + y1) / 2, z, 2 * hw, y1 - y0, 2 * hd, castConcrete(wall));
  const lip = order === 'fins' ? 0.1 : 0.19,
    band = order === 'ribbon' ? 0.52 : 0.3;
  const pale = tone(wall, 0xffffff, 0.16),
    deep = tone(wall, 0x14191c, 0.42);
  for (let s = 0; s < 4; s++) {
    const L = f.len(s);
    if (open[s] === -1) continue; // The two wings of a tower share this interior passage.
    if (!open[s]) {
      // A party wall: bare, patched, with the outline of whatever once stood against it.
      // Its patches stand clear of the real rooms' outer wall, which is laid 3 cm out from a row's own.
      if (level < 2 && y1 - y0 > 9) {
        const u = (hash(seed, s, 3) - 0.5) * L,
          h = 5 + hash(seed, s, 4) * 6;
        f.pane(s, u - L * 0.42, u + L * 0.36, y0 + 0.1, Math.min(y1 - 1, y0 + h), 0.04, tone(wall, 0x3a3330, 0.3));
        f.pane(s, -L * 0.9, -L * 0.62, y0 + 1, y1 - 1.4, 0.045, tone(wall, 0x22272a, 0.17));
      }
      continue;
    }
    // A ledge at every floor, round the corners too.
    if (level < 2 && order !== 'punched')
      for (let j = 1; j < floors; j++) {
        const y = y0 + j * rise,
          long = L + (s % 2 ? 0 : lip),
          col = j % 5 === 0 ? metal : tone(wall, 0x20262a, 0.28);
        if (level) f.pane(s, -long, long, y - band / 2, y + band / 2, 0.08, col);
        else f.slab(s, 0, y, lip / 2, 2 * long, band, lip, col);
      }
    const bays = Math.max(2, Math.round((2 * L - 1) / (order === 'punched' ? 3.1 : order === 'fins' ? 2.3 : 3.5))),
      wide = (2 * L - 1) / bays;
    const sill = order === 'fins' ? 0.42 : order === 'ribbon' ? 1.02 : 0.96,
      head = rise - (order === 'fins' ? 0.3 : 0.62);
    const from = (k: number) => -L + 0.5 + k * wide;
    for (let j = 0; j < floors; j++) {
      const y = y0 + j * rise;
      const plant = floors > 8 && j % 9 === 7;
      if (plant) {
        // Plant floors break a tall shaft into a base, a body and a head.
        f.pane(s, -L + 0.3, L - 0.3, y + 0.4, y + rise - 0.4, 0.045, coal);
        if (level === 0)
          for (let k = 0; k < 4; k++)
            f.pane(s, -L + 0.5, L - 0.5, y + 0.8 + k * 0.62, y + 1.05 + k * 0.62, 0.07, steel);
        continue;
      }
      if (order !== 'punched' || level === 2)
        f.pane(
          s,
          -L + 0.45,
          L - 0.45,
          y + sill,
          y + head,
          0.03,
          level === 2 ? glazed(tone(0x2b444a, wall, order === 'punched' ? 0.55 : 0.22)) : char,
        );
      for (let k = 0; k < bays; k++) {
        const roll = hash(seed, s, j, k);
        const lit = roll < look.lit && hash(seed, s + 9, j >> 1) < 0.62;
        if (level === 2 && !lit) continue;
        const broken = damage > 0 && hash(seed, s + 5, j, k) < 0.24 + damage * 0.16;
        if (broken && level > 0) continue;
        const inset = order === 'punched' ? wide * 0.21 : order === 'fins' ? 0.13 : 0.1;
        const a = from(k) + inset,
          b = from(k + 1) - inset;
        const col = broken ? char : lit ? lights[Math.floor(roll * 997) & 3]! : panes[Math.floor(roll * 1999) % 5]!;
        f.pane(s, a, b, y + sill, y + head, 0.055, col);
        if (level > 0) continue;
        if (order === 'punched') {
          f.pane(s, a - 0.14, b + 0.14, y + sill - 0.22, y + sill, 0.1, pale);
          f.pane(s, a - 0.08, b + 0.08, y + head, y + head + 0.17, 0.08, deep);
        }
        const blind = hash(seed, s + 2, j, k);
        if (!broken && blind < 0.3)
          f.pane(
            s,
            a,
            b,
            y + head - 0.3 - blind * 4.2,
            y + head,
            0.075,
            blind < 0.14 ? bone : tone(wall, 0x54595a, 0.6),
          );
        if (broken && blind < 0.5) f.pane(s, a - 0.1, b + 0.2, y + head, y + head + 0.5 + blind * 1.4, 0.065, 0x241f20);
        else if (order !== 'fins' && blind > 0.93) f.slab(s, (a + b) / 2, y + sill + 0.22, 0.32, 0.86, 0.56, 0.5, trim);
      }
    }
    if (level === 2) continue;
    // Uprights run the whole height, so a wall of floors reads as one building.
    const step = order === 'fins' ? 1 : order === 'grid' ? 1 : bays;
    if (order !== 'punched')
      for (let k = 0; k <= bays; k += step) {
        const end = k === 0 || k === bays;
        if (level === 1 && !end) continue;
        f.slab(
          s,
          from(k),
          (y0 + y1) / 2,
          order === 'fins' ? 0.2 : 0.12,
          end ? 0.62 : order === 'fins' ? 0.14 : 0.3,
          y1 - y0,
          order === 'fins' ? 0.46 : 0.32,
          end ? metal : tone(wall, 0x2a3134, 0.4),
        );
      }
    if (level === 0 && look.damage < 2) {
      const out = order === 'punched' ? 0.09 : 0.3;
      f.slab(s, L - 0.42, (y0 + y1) / 2, out, 0.16, y1 - y0 - 0.4, 0.18, s % 2 ? rust : accent);
    }
  }
}

/** Platforms and flights down an alley wall, a landing on each floor. */
export function fireStair(c: Colony, f: Walls, s: number, u: number, floors: number): void {
  const { bar } = c;
  for (let j = 1; j < floors; j++) {
    const y = j * storey;
    f.slab(s, u, y, 0.72, 4.4, 0.1, 1.3, steel);
    f.slab(s, u, y + 1.02, 1.34, 4.4, 0.08, 0.08, frame);
    f.slab(s, u, y + 0.52, 1.34, 4.4, 0.05, 0.05, frame);
    for (const e of [-2.15, 2.15]) f.slab(s, u + e, y + 0.5, 0.74, 0.07, 1.04, 1.24, frame);
    const e = j % 2 ? 1 : -1;
    if (j > 1)
      for (const out of [0.45, 1.05])
        bar(f.at(s, u - e * 1.7, y - storey, out), f.at(s, u + e * 1.5, y, out), 0.07, steel, 3);
  }
}

/** Balconies in stacks. A few are glazed in, hung with washing or gone. */
export function balconies(level: Level, f: Walls, s: number, floors: number, look: Look): void {
  const L = f.len(s),
    n = Math.max(1, Math.floor((2 * L - 2) / 6.4));
  for (let k = 0; k < n; k++) {
    const u = -L + (2 * L * (k + 0.5)) / n;
    for (let j = 1; j < floors; j++) {
      const y = j * storey,
        roll = hash(look.seed, s + 20, j, k);
      if (look.damage > 0 && roll < 0.2) continue;
      f.slab(s, u, y + 0.06, 0.8, 4.4, 0.22, 1.6, tone(look.wall, 0x30363a, 0.35));
      if (level === 2) continue;
      const front = k % 2 ? look.metal : tone(look.wall, 0xffffff, 0.1);
      if (level === 1) {
        f.pane(s, u - 2.2, u + 2.2, y + 0.16, y + 1.2, 1.5, front);
        continue;
      }
      f.slab(s, u, y + 0.68, 1.54, 4.4, 1.04, 0.1, front);
      for (const e of [-1, 1]) f.slab(s, u + e * 2.15, y + 0.68, 0.8, 0.08, 1.04, 1.5, frame);
      f.slab(s, u, y + 1.24, 1.54, 4.5, 0.08, 0.16, trim);
      if (roll > 0.82) f.slab(s, u - 0.4, y + 0.84, 1.54, 2.2, 0.92, 0.18, roll > 0.91 ? look.accent : bone);
      else if (roll > 0.7) f.slab(s, u + 1.3, y + 0.6, 0.62, 0.9, 0.8, 0.7, roll > 0.76 ? 0x5a6a45 : steel);
    }
  }
}

/** Shops along the pavement: roll-down doors, glazing and a run of signs, no two together the same. */
export function shopfront(c: Colony, level: Level, f: Walls, s: number, look: Look, height = 3.5): void {
  const L = f.len(s);
  f.pane(s, -L + 0.2, L - 0.2, 0.1, height - 0.2, 0.04, coal);
  if (level === 2) return;
  const n = Math.max(1, Math.round((2 * L - 0.8) / 4.6)),
    wide = (2 * L - 0.8) / n;
  for (let k = 0; k < n; k++) {
    const u = -L + 0.4 + (k + 0.5) * wide,
      roll = hash(look.seed, s + 40, k),
      half = wide / 2 - 0.3;
    const sign = [look.accent, look.metal, 0x9c4a38, 0x3f7f80, 0xc09a52][Math.floor(roll * 991) % 5]!;
    if (level === 1) {
      f.pane(s, u - wide / 2 + 0.15, u + wide / 2 - 0.15, height - 0.54, height + 0.18, 0.1, sign);
      continue;
    }
    f.slab(s, u, height - 0.18, 0.2, wide - 0.3, 0.72, 0.3, sign);
    for (let i = 0; i < 4; i++)
      if (hash(look.seed, s + 41, k, i) < 0.8)
        f.pane(
          s,
          u - half * 0.7 + i * half * 0.38,
          u - half * 0.7 + i * half * 0.38 + 0.44,
          height - 0.36,
          height,
          0.37,
          bone,
        );
    if (roll < 0.42) {
      f.pane(s, u - half, u + half, 0.14, height - 0.62, 0.09, look.damage && roll < 0.2 ? rust : steel);
      for (let i = 0; i < 6; i++) f.pane(s, u - half, u + half, 0.4 + i * 0.44, 0.47 + i * 0.44, 0.11, frame);
    } else {
      const lit = roll > 0.84 && !look.damage;
      f.pane(
        s,
        u - half,
        u + half * 0.24,
        0.72,
        height - 0.66,
        0.08,
        lit ? shining(0xd9b87c) : look.damage && roll < 0.7 ? char : glazed(0x35575a),
      );
      f.slab(s, u - half * 0.38, 0.42, 0.13, half * 1.24, 0.56, 0.2, look.metal);
      f.pane(s, u + half * 0.36, u + half * 0.92, 0.14, height - 0.8, 0.09, tone(look.wall, 0x1d2427, 0.62));
      f.slab(s, u + half * 0.82, 1.2, 0.14, 0.07, 0.42, 0.08, trim);
    }
    f.slab(s, u + wide / 2, height / 2, 0.14, 0.34, height, 0.28, look.metal);
    if (roll > 0.3 && roll < 0.78) {
      const [ax, ay, az] = f.at(s, u, height - 0.62, 0.1),
        [bx, by, bz] = f.at(s, u, height - 1.16, 1.9);
      const turn = (e: number, p: readonly [number, number, number]): Point => {
        const a = f.at(s, u + e * (half + 0.1), p[1], 0),
          m = f.at(s, u, p[1], 0);
        return [p[0] + a[0] - m[0], p[1], p[2] + a[2] - m[2]];
      };
      const back: Point = [ax, ay, az],
        lip: Point = [bx, by, bz];
      c.quad(turn(-1, back), turn(1, back), turn(1, lip), turn(-1, lip), sign);
      c.quad(turn(-1, lip), turn(1, lip), turn(1, [bx, by - 0.3, bz]), turn(-1, [bx, by - 0.3, bz]), bone);
    }
  }
}

/** A flat roof: its parapet, and the plant, tanks, hatches and masts that every roof collects. Its stair head stands at
 *  the back unless a taller part of the building rises there. */
export function roof(
  c: Colony,
  level: Level,
  [x, z]: readonly [number, number],
  [hw, hd]: readonly [number, number],
  y: number,
  look: Look,
  back = true,
): void {
  const { box, drum, bar, terrain } = c;
  const { seed } = look;
  const top =
    terrain === 'frost' ? 0xcbd9de : terrain === 'desert' ? 0xa08a66 : terrain === 'cinder' ? 0x3a3231 : 0x4b4f4e;
  // One stands on the slab itself, so the covering is no higher.
  box(x, y - 0.09, z, 2 * hw + 0.24, 0.22, 2 * hd + 0.24, top);
  if (level < 2)
    for (const s of [-1, 1]) {
      box(x + s * (hw - 0.02), y + 0.52, z, 0.34, 1.06, 2 * hd + 0.34, castConcrete(look.wall));
      box(x, y + 0.52, z + s * (hd - 0.02), 2 * hw + 0.34, 1.06, 0.34, castConcrete(look.wall));
      if (level) continue;
      box(x + s * (hw + 0.02), y + 1.08, z, 0.5, 0.12, 2 * hd + 0.5, look.metal);
      box(x, y + 1.08, z + s * (hd + 0.02), 2 * hw + 0.5, 0.12, 0.5, look.metal);
    }
  if (look.damage > 1) return;
  const pick = hash(seed, 60);
  const hx = x + (hash(seed, 61) - 0.5) * hw * 0.9,
    hz = z + hd * (back ? -0.42 : 0.5);
  // The stair head stands on every roof, so there is always one door up there.
  box(hx, y + 1.45, hz, Math.min(5.2, hw), 2.9, Math.min(4.4, hd * 0.8), castConcrete(look.wall));
  box(hx, y + 2.98, hz, Math.min(5.6, hw + 0.4), 0.24, Math.min(4.8, hd * 0.8 + 0.4), look.metal);
  if (level === 2) return;
  const cx = x + (hx > x ? -1 : 1) * hw * 0.46,
    cz = z + hd * 0.34;
  if (pick < 0.34) {
    drum(cx, cz, y + 1.5, y + 4.5, Math.min(1.9, hw * 0.3), look.metal, level ? 6 : 9);
    drum(cx, cz, y + 4.5, y + 5, Math.min(1.5, hw * 0.24), frame, level ? 6 : 9);
    for (const s of [-1, 1])
      for (const e of [-1, 1])
        bar([cx + s * 1.2, y, cz + e * 1.2], [cx + s * 0.9, y + 1.6, cz + e * 0.9], 0.12, frame, 3);
  } else if (pick < 0.72) {
    for (let i = 0; i < 2; i++) {
      const v = cz - i * Math.min(3.6, hd * 0.55);
      box(cx, y + 0.85, v, Math.min(3.7, hw * 0.7), 1.7, 2.2, trim);
      if (!level) {
        drum(cx - 0.8, v, y + 1.7, y + 1.86, 0.66, coal, 8);
        drum(cx + 0.8, v, y + 1.7, y + 1.86, 0.66, coal, 8);
      }
    }
    if (!level) box(cx, y + 0.5, (cz + hz) / 2, 0.74, 0.6, Math.abs(cz - hz), steel);
  } else if (terrain === 'spore' || terrain === 'ocean') {
    box(cx, y + 0.34, cz, hw * 0.8, 0.66, hd * 0.8, 0x4c5637);
    box(cx, y + 0.72, cz, hw * 0.7, 0.3, hd * 0.7, 0x5d7043);
  } else if (terrain === 'desert' || terrain === 'frost') {
    const wide = Math.min(5.2, hw * 0.9);
    for (let i = 0; i < 3; i++) {
      box(cx, y + 0.98, cz - i * 1.9, wide, 0.1, 1.5, 0x203b53, 0, 0.42);
      box(cx, y + 0.48, cz - i * 1.9, wide * 0.8, 0.96, 0.1, frame);
    }
  } else {
    box(cx, y + 0.8, cz, Math.min(4, hw * 0.8), 1.6, Math.min(3, hd * 0.6), steel);
    box(cx, y + 1.7, cz, Math.min(4.3, hw * 0.86), 0.2, Math.min(3.3, hd * 0.66), frame);
  }
  if (hash(seed, 63) < 0.55) {
    const u = x - hw * 0.78,
      v = z - hd * 0.72,
      h = 4 + hash(seed, 64) * 7;
    bar([u, y, v], [u, y + h, v], 0.1, frame, 4);
    if (!level) {
      box(u, y + h * 0.74, v, 1.9, 0.09, 0.09, trim);
      box(u, y + h * 0.88, v, 1.3, 0.09, 0.09, trim);
      box(u, y + h, v, 0.26, 0.3, 0.26, 0xe37338);
    }
  }
}
