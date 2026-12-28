// What is left of the city's buildings: the bare frame where a top has gone, the ones the war brought down before the
// squad came, and the ones this mission does.
import { cos, sin } from '../field/kit.ts';
import type { Colour } from '../render/g.ts';
import { storey, type Building } from './cityPlan.ts';
import { char, type Colony } from './colony.ts';
import { tone } from './ecology.ts';
import { hash, volume, type Level, type Look } from './facades.ts';
import { cityRuin, kept, type Heap } from './ruin.ts';
import { castConcrete, rust, steel } from './siteKit.ts';

// Where a top has gone, the frame that held it still stands: columns, sagging plates and loose bars.
/** Columns no higher than `most`, on what stands about (x, z). */
export function torn(
  c: Colony,
  level: Level,
  hw: number,
  hd: number,
  y: number,
  look: Look,
  most = 2.2 * storey,
  x = 0,
  z = 0,
) {
  const { box, bar } = c;
  const n = Math.max(2, Math.round(hw / 3.4));
  for (let i = 0; i <= n; i++)
    for (const s of [-1, 1]) {
      const h = Math.min(most, storey * (0.5 + 1.7 * hash(look.seed, 70, i, s + 1)));
      const u = -hw + 0.4 + ((2 * hw - 0.8) * i) / n;
      box(x + u, y + h / 2, z + s * (hd - 0.4), 0.5, h, 0.5, tone(look.wall, 0x33302f, 0.4));
      if (level === 0)
        for (let k = 0; k < 3; k++) {
          const a = hash(look.seed, 71, i, k + s) * 6.28;
          bar(
            [x + u, y + h - 0.1, z + s * (hd - 0.4)],
            [x + u + cos(a) * 0.9, y + h + 0.7 + k * 0.4, z + s * (hd - 0.4) + sin(a) * 0.9],
            0.05,
            rust,
            3,
          );
        }
    }
  // Broken slabs sit on the surviving back and left roof strips. Keep the exposed corner open to the sky.
  const concrete = castConcrete(tone(look.wall, 0x3a3634, 0.45));
  const strips = level === 2 ? 2 : 5;
  for (let i = 0; i < strips; i++) {
    const left = i % 2 === 0;
    const span = left ? hd : hw;
    const n = Math.ceil((strips - (i % 2)) / 2);
    const along = ((Math.floor(i / 2) + 0.5) / n - 0.5) * 1.65 * span;
    const width = (1.47 * span) / n;
    const across = 0.22 + 0.16 * hash(look.seed, 72, i);
    const u = x + (left ? -hw * 0.74 : along);
    const v = z + (left ? along : -hd * 0.72);
    const tilt = 0.06 + 0.09 * hash(look.seed, 73, i);
    const part = Math.min(3.8, across * (left ? hw : hd));
    const lift = y + 0.17 + part * tilt * 0.5;
    box(u, lift, v, left ? part : width, 0.32, left ? width : part, concrete, 0, left ? 0 : tilt, left ? -tilt : 0);
    if (!level) {
      const a = left ? 1 : 0,
        b = 1 - a;
      const edge = part / 2;
      for (const sign of [-1, 1]) {
        const px = u + b * width * 0.28 * sign,
          pz = v + a * width * 0.28 * sign;
        bar([px, lift, pz], [px + a * (edge + 0.67), y + 0.25, pz + b * (edge + 0.67)], 0.037, rust, 4);
      }
    }
  }
}
/** Broken masonry banked against a wall. */
export function spill(
  c: Colony,
  level: Level,
  x: number,
  z: number,
  rx: number,
  rz: number,
  wall: number,
  seed: number,
) {
  if (level === 2) return;
  const n = level ? 9 : 26;
  for (let i = 0; i < n; i++) {
    const a = hash(seed, 80, i) * 6.28,
      k = Math.sqrt(hash(seed, 81, i));
    const size = (0.4 + 1.9 * hash(seed, 82, i) ** 2) * (1.3 - k * 0.8);
    c.box(
      x + cos(a) * rx * k,
      size * 0.22,
      z + sin(a) * rz * k,
      size * 1.5,
      size * 0.62,
      size,
      i % 4 === 0 ? rust : i % 3 === 0 ? char : tone(wall, 0x3a3634, 0.2 + 0.3 * hash(seed, 83, i)),
      a,
      (hash(seed, 84, i) - 0.5) * 0.9,
      (hash(seed, 85, i) - 0.5) * 0.9,
    );
  }
}

/** What still stands where a building fell: its lowest floors, its plates in a heap and its lift shaft. */
export function fallen(c: Colony, b: Building, level: Level, look: Look) {
  const { box, bar } = c;
  const hw = b.w / 2,
    hd = b.d / 2,
    lean = hash(b.seed, 30) < 0.5 ? -1 : 1,
    keep = 1 + Math.floor(hash(b.seed, 31) * 2.6);
  const wall = tone(look.wall, 0x2f2b2b, 0.3);
  const y = keep * storey;
  const [x, z] = [-lean * hw * 0.3, -hd * 0.2];
  volume(c, level, [x, z], [hw * 0.66, hd * 0.76], [0, y], { ...look, wall, damage: 3 }, b.open);
  box(-lean * hw * 0.62, y * 0.5 + 4.6, -hd * 0.5, 3.4, y + 9.2, 3.2, tone(wall, 0x5b5450, 0.4));
  torn(c, level, hw * 0.62, hd * 0.7, y, { ...look, wall }, 2.2 * storey, x, z);
  const plates = level === 2 ? 3 : 6;
  for (let i = 0; i < plates; i++) {
    const t = i / plates;
    box(
      lean * hw * (0.34 + t * 0.2),
      0.7 + i * (level === 2 ? 1.7 : 0.94),
      hd * (0.1 + (hash(b.seed, 32, i) - 0.5) * 0.4),
      hw * (1.2 - t * 0.4),
      0.42,
      hd * (1.7 - t * 0.5),
      i % 2 ? steel : wall,
      (hash(b.seed, 33, i) - 0.5) * 0.5,
      (hash(b.seed, 34, i) - 0.5) * 0.24,
      -lean * (0.1 + t * 0.26),
    );
  }
  spill(c, level, lean * hw * 0.3, hd * 0.5, hw * 1.02, hd * 0.8, wall, b.seed);
  spill(c, level, -lean * hw * 0.2, hd * 0.9, hw * 0.8, 3.4, wall, b.seed + 5);
  if (level) return;
  for (let i = 0; i < 12; i++) {
    const u = (hash(b.seed, 35, i) - 0.5) * hw * 1.7,
      v = (hash(b.seed, 36, i) - 0.5) * hd * 1.6,
      a = hash(b.seed, 37, i) * 6.28;
    bar([u, 0, v], [u + cos(a) * 2.6, 2.6 + 3 * hash(b.seed, 38, i), v + sin(a) * 2.6], 0.07, rust, 3);
  }
}

/** A building brought down in this mission: a stump of its lowest floors, what slid off them banked low beside it, and
 *  open ground past that. It stands exactly where `cityRuin` says it is in the way. */
export function felled(c: Colony, b: Building, level: Level, look: Look) {
  const { box, bar } = c;
  const { lean, stump, bank } = cityRuin(b, storey);
  const wall = tone(look.wall, 0x2f2b2b, 0.3),
    dust = tone(look.wall, 0x6b6259, 0.5);
  const [x, z, w, d, y] = stump,
    [bx, bz, bw, bd, high] = bank;
  const own = { ...look, wall, damage: 3 };
  // Its floor plate is all that is left of the side that went.
  c.mat(0, 0, b.w, b.d, tone(wall, 0x1f1d1c, 0.35));
  volume(c, level, [x, z], [w / 2, d / 2], [0, y], own, b.open);
  // The lift shaft stands on past the floors it served.
  if (kept(b) + 1 < b.floors) box(x - lean * w * 0.24, y + 1.9, z - d * 0.2, 3.2, 3.8, 3, tone(wall, 0x5b5450, 0.4));
  // The broken edge on the open side: every floor ends in the air, sagging toward the heap.
  const edge = x + (lean * w) / 2;
  for (let j = 1; j <= kept(b); j++) {
    const out = 0.9 + 1.5 * hash(b.seed, 40, j);
    box(edge + (lean * out) / 2, j * storey - 0.3, z, out + 0.4, 0.34, d * 0.9, wall, 0, 0, -lean * 0.2);
    if (level === 2) continue;
    box(
      edge - lean * 0.1,
      (j - 0.5) * storey,
      z,
      0.3,
      storey - 0.5,
      d * 0.94,
      j % 2 ? char : tone(wall, 0x141414, 0.6),
    );
    if (level) continue;
    const n = Math.max(3, Math.round(d / 2.4));
    for (let i = 0; i <= n; i++) {
      const at = z + (i / n - 0.5) * d * 0.88,
        droop = 0.5 + 1.1 * hash(b.seed, 41, i, j);
      box(edge, (j - 0.5) * storey, at, 0.42, storey, 0.42, tone(wall, 0x6b6560, 0.3));
      bar(
        [edge + lean * out, j * storey - 0.5, at],
        [edge + lean * (out + 0.5), j * storey - 0.5 - droop, at],
        0.045,
        rust,
        3,
      );
    }
  }
  if (level < 2) torn(c, level, w / 2, d / 2, y, own, storey, x, z);
  // Plates that slid off it, one on another, under the height a soldier fires over.
  const plates = level === 2 ? 2 : 6;
  for (let i = 0; i < plates; i++)
    box(
      bx + (hash(b.seed, 42, i) - 0.5) * bw * 0.3,
      0.16 + (i / plates) * (high - 0.3),
      bz + ((i % 3) - 1) * bd * 0.29,
      bw * (0.95 - 0.06 * i),
      0.3,
      bd * 0.36,
      i % 2 ? dust : wall,
      (hash(b.seed, 43, i) - 0.5) * 0.3,
      (hash(b.seed, 44, i) - 0.5) * 0.1,
      -lean * (0.04 + 0.1 * hash(b.seed, 45, i)),
    );
  if (level === 2) return;
  heapOf(c, b.seed, bank, level ? 12 : 34, [wall, dust, char, rust]);
  if (level) return;
  // Crumbs over the open strip and the pavement, none of them above a boot.
  for (let i = 0; i < 46; i++) {
    const size = 0.1 + 0.32 * hash(b.seed, 46, i) ** 2;
    box(
      lean * b.w * (0.28 + 0.3 * hash(b.seed, 47, i)),
      size * 0.3,
      b.d * 1.15 * (hash(b.seed, 48, i) - 0.5),
      size * 1.6,
      size * 0.6,
      size,
      i % 5 ? (i % 2 ? dust : wall) : rust,
      hash(b.seed, 49, i) * 6.28,
    );
  }
}
/** Broken masonry filling a bank, highest along its middle and never over its height. */
export function heapOf(c: Colony, seed: number, [x, z, w, d, high]: Heap, n: number, tones: readonly Colour[]) {
  for (let i = 0; i < n; i++) {
    const [u, v] = [hash(seed, 50, i) * 2 - 1, hash(seed, 51, i) * 2 - 1];
    const size = 0.35 + 0.75 * hash(seed, 52, i);
    const y = (high - size * 0.3) * (1 - 0.7 * Math.abs(u)) * (0.45 + 0.55 * hash(seed, 53, i));
    c.box(
      x + (u * (w - size)) / 2,
      Math.max(size * 0.2, y - size * 0.2),
      z + (v * (d - size)) / 2,
      size * 1.5,
      size * 0.55,
      size,
      tones[i % tones.length]!,
      hash(seed, 54, i) * 6.28,
      (hash(seed, 55, i) - 0.5) * 0.8,
      (hash(seed, 56, i) - 0.5) * 0.8,
    );
  }
}
