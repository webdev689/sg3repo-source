// The sides a building does not show the street: service doors, meters, pipes and ducts along an alley, and the clad
// flanks of a shed with its number painted large enough to steer by.
import { storey, type Building } from './cityPlan.ts';
import type { Colony } from './colony.ts';
import { tone } from './ecology.ts';
import { fireStair, hash, type Look, type Walls } from './facades.ts';
import { bone, coal, frame, lamp, rust, steel, trim, yellow } from './siteKit.ts';
import type { Colour } from '../render/g.ts';

/** Three by five cells to a figure, top row first. */
const cells = [
  [7, 5, 5, 5, 7],
  [2, 6, 2, 2, 7],
  [7, 1, 7, 4, 7],
  [7, 1, 3, 1, 7],
  [5, 5, 7, 1, 1],
  [7, 4, 7, 1, 7],
  [7, 4, 7, 5, 7],
  [7, 1, 2, 2, 2],
  [7, 5, 7, 5, 7],
  [7, 5, 7, 1, 7],
];
/** A stencilled number on side `s`, its left foot at (u, y) and `size` tall. */
export function figures(f: Walls, s: number, u: number, y: number, size: number, value: number, col: Colour, hand = 1) {
  const cell = size / 5;
  [...String(value)].forEach((digit, i) =>
    cells[Number(digit)]!.forEach((bits, j) => {
      // One pane to a run of cells, so a figure is a dozen faces at the most.
      for (let k = 0; k < 3; k++) {
        if (!(bits & (4 >> k))) continue;
        const from = k;
        while (k < 2 && bits & (4 >> (k + 1))) k++;
        const at = u + i * cell * 4;
        f.pane(
          s,
          hand * (at + from * cell),
          hand * (at + (k + 1) * cell),
          y + (4 - j) * cell,
          y + (5 - j) * cell + 0.01,
          0.075,
          col,
        );
      }
    }),
  );
}

const posters = [0x9c4a38, 0xb79a5c, 0x3f7f80, 0xa8a08c, 0x5b4a63];

/** What an alley wall collects from the ground to the second floor, and the ducts and pipes that climb past it. */
export function back(c: Colony, b: Building, f: Walls, look: Look): void {
  const top = b.floors * storey;
  for (let s = 0; s < 4; s++) {
    if (b.open[s] !== 1) continue;
    const L = f.len(s),
      roll = (k: number, j = 0) => hash(b.seed, 90 + s, k, j);
    const dark = tone(look.wall, 0x1d2325, 0.5);
    f.slab(s, 0, 0.62, 0.05, 2 * L - 0.1, 1.24, 0.12, dark);
    f.slab(s, 0, 1.28, 0.08, 2 * L - 0.1, 0.08, 0.18, look.metal);
    fireStair(c, f, s, -L * 0.4, Math.min(b.floors, 7));
    // Every bay of the wall has a use. No two neighbours have the same one.
    const n = Math.max(2, Math.floor((2 * L - 1) / 3.6)),
      wide = (2 * L - 1) / n;
    let last = -1;
    for (let k = 0; k < n; k++) {
      const u = -L + 0.5 + wide * (k + 0.5);
      let kind = Math.floor(roll(k) * 6);
      if (kind === last) kind = (kind + 1) % 6;
      last = kind;
      if (kind === 0) {
        f.slab(s, u, 1.24, 0.08, 1.5, 2.5, 0.16, coal);
        f.pane(s, u - 0.6, u + 0.6, 0.12, 2.34, 0.18, look.metal);
        f.pane(s, u - 0.42, u + 0.42, 1.5, 1.96, 0.2, tone(look.wall, 0x1d2325, 0.7));
        f.slab(s, u + 0.44, 1.12, 0.24, 0.08, 0.3, 0.08, trim);
        f.slab(s, u, 2.66, 0.42, 1.9, 0.1, 0.86, look.metal);
        f.slab(s, u, 2.88, 0.2, 0.5, 0.2, 0.24, look.damage || roll(k, 1) < 0.3 ? rust : lamp);
        f.slab(s, u, 0.24, 0.5, 1.7, 0.16, 0.9, steel);
      } else if (kind === 1) {
        for (let i = 0; i < 4; i++) {
          f.slab(s, u - 1.05 + i * 0.7, 1.66, 0.16, 0.5, 0.74, 0.24, i === 2 ? look.accent : steel);
          f.slab(s, u - 1.05 + i * 0.7, 2.7, 0.1, 0.07, 1.4, 0.07, frame);
        }
        f.slab(s, u, 3.4, 0.12, 2.6, 0.12, 0.14, frame);
      } else if (kind === 2) {
        f.pane(s, u - 1.3, u + 1.3, 0.14, 2.7, 0.14, coal);
        for (let i = 0; i < 6; i++) f.pane(s, u - 1.2, u + 1.2, 0.24 + i * 0.41, 0.56 + i * 0.41, 0.17, steel);
        f.slab(s, u, 2.86, 0.2, 2.9, 0.34, 0.36, look.metal);
        f.pane(s, u - 1.2, u + 1.2, 0.02, 0.2, 0.2, yellow);
      } else if (kind === 3) {
        // A duct from the kitchen floor turns up the wall and ends above the roof line.
        const rise = Math.min(top, storey * 6);
        f.slab(s, u, 2.3, 0.4, 1.1, 0.9, 0.7, trim);
        f.slab(s, u, (2.6 + rise) / 2, 0.42, 0.74, rise - 2.6, 0.66, trim);
        for (let y = 4; y < rise; y += 3.4) f.slab(s, u, y, 0.42, 0.88, 0.14, 0.8, frame);
        f.slab(s, u, 0.72, 0.62, 2.1, 1.3, 1, b.seed % 2 ? 0x3f5a50 : 0x6a4334);
        f.slab(s, u, 1.42, 0.62, 2.2, 0.12, 1.1, coal);
      } else if (kind === 4) {
        for (let i = 0; i < 5; i++) {
          const x = u - 1.3 + i * 0.52,
            y = 1.46 + roll(k, 3 + i) * 0.4;
          if (roll(k, 9 + i) < 0.76)
            f.pane(s, x, x + 0.46, y, y + 0.66, 0.05 + i * 2e-3, posters[Math.floor(roll(k, 15 + i) * 5)]!);
        }
        f.pane(s, u - 1.5, u + 1.5, 2.9, 3.3, 0.05, dark);
      } else {
        for (let i = 0; i < 2; i++) {
          f.pane(s, u - 1.2 + i * 1.3, u - 0.1 + i * 1.3, 1.6, 2.7, 0.05, coal);
          for (let j = 0; j < 4; j++)
            f.pane(s, u - 1.14 + i * 1.3, u - 0.16 + i * 1.3, 1.66 + j * 0.26, 1.8 + j * 0.26, 0.09, look.metal);
        }
        f.slab(s, u, 3.1, 0.34, 1.3, 0.76, 0.6, trim);
        f.pane(s, u - 0.4, u + 0.4, 2.84, 3.36, 0.66, coal);
      }
      if (k && roll(k, 30) < 0.6) {
        const x = u - wide / 2,
          bent = roll(k, 31) < 0.3 ? 0.5 : 1;
        f.slab(s, x, (top * bent) / 2 + 0.2, 0.18, 0.2, top * bent - 0.4, 0.2, roll(k, 32) < 0.5 ? rust : frame);
        f.slab(s, x, 0.36, 0.34, 0.24, 0.24, 0.44, frame);
      }
    }
    if (roll(40) < 0.6) figures(f, s, L * 0.5, 3.9, 1.4, 1 + (b.id % 98), bone);
  }
}

/** Ribbed sheeting between the frames of a shed, a door band, and the shed's number under the eaves. */
export function cladding(b: Building, f: Walls, s: number, h: number, wall: number, look: Look): void {
  const L = f.len(s),
    pale = tone(wall, 0xffffff, 0.09),
    deep = tone(wall, 0x1a2022, 0.16);
  const n = Math.round((2 * L) / 1.3);
  for (let i = 0; i < n; i++) {
    const u = -L + ((i + 0.5) * 2 * L) / n;
    if (!s && b.dock && Math.abs(u) < 3.9) continue;
    f.pane(s, u - 0.17, u + 0.17, 1.42, h - 2.7, 0.045, i % 2 ? deep : pale);
  }
  const size = Math.min(3, h - 6);
  if (L > 7) {
    f.pane(s, -L + 0.9, -L + 7.2, h - 3.5 - size, h - 2.9, 0.06, look.accent);
    figures(f, s, -L + 1.5, h - 3.2 - size, size, 10 + (b.id % 89), bone);
  }
}
