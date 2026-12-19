// Windowed pressure cabinets sit on the face of an existing hull wall.
// Dimensions are in that wall's frame. Only a thin lip extends beyond
// the post so the aisle remains clear at eye and boot height.
import type { G, Point, Picture } from '../render/g.ts';
import { spike } from './crystal.ts';
import { black, dark, iron, edge, steel, copper, seed, cold, warm, wire } from './kit.ts';
import { skin, tiles } from './skins.ts';
import { stamp } from './stamps.ts';

type At = (u: number, y: number, depth: number) => Point;
type Bar = (u: number, y: number, depth: number, w: number, h: number, d: number, tone: string) => void;

function panel(g: G, at: At, image: Picture, u: number, y: number, w: number, h: number, depth: number) {
  g.tile(
    image,
    at(u - w / 2, y + h / 2, depth),
    at(u + w / 2, y + h / 2, depth),
    at(u + w / 2, y - h / 2, depth),
    at(u - w / 2, y - h / 2, depth),
  );
}

// The last contact smeared down the inspection glass. A fixed transfer:
// even at a grazing angle the print stays on the inside of the hatch.
function smear() {
  const key = 'isolation-glass';
  const cached = tiles.get(key);
  if (cached) return cached;
  const image = new OffscreenCanvas(64, 128),
    brush = image.getContext('2d')!,
    random = seed(471);
  const mark = (x: number, y: number, w: number, h: number) => {
    for (let k = 0; k < w * h * 3; k++) {
      const u = 2 * random() - 1,
        v = 2 * random() - 1;
      if (u * u + v * v > 1) continue;
      brush.fillStyle = k % 7 === 0 ? '#902333' : k % 3 ? '#551321' : '#3b1420';
      brush.fillRect(Math.floor(x + u * w), Math.floor(y + v * h), 2, 2);
    }
  };
  mark(26, 46, 17, 11);
  mark(24, 55, 13, 10);
  for (const [x, y, dx, dy] of [
    [9, 16, 6, 21],
    [22, 5, 2, 30],
    [34, 9, -3, 26],
    [46, 17, -9, 19],
    [56, 37, -15, 15],
  ] as const) {
    for (let i = 0; i < 6; i++) mark(x + (i * dx) / 5, y + (i * dy) / 5, 3, 4);
  }
  for (let i = 0; i < 37; i++) {
    const x = 12 + Math.floor(random() * 30),
      end = 16 + random() * 53;
    brush.fillStyle = i % 3 ? '#631421' : '#3b1722';
    for (let k = 0; k < end; k++)
      if (random() > (k / end) * 0.76) brush.fillRect(x + Math.floor(k * 0.08), 53 + k, 1, 2);
  }
  tiles.set(key, image);
  return image;
}

function isolation(g: G, at: At, bar: Bar) {
  // A sealed triage pass-through, cracked glass and a flat pulse trace.
  const rand = seed(5157);
  bar(0, 2.16, 0.14, 3.37, 1.5, 0.07, black);
  for (const s of [-1, 1]) {
    bar(s * 0.67, 2.15, 0.18, 1.21, 1.3, 0.04, s < 0 ? '#264553' : '#4a6670');
    bar(s * 0.67, 2.15, 0.205, 1.08, 1.18, 0.018, s < 0 ? '#102431' : '#283f4c');
    bar(1.5 * s, 2.15, 0.17, 0.15, 1.31, 0.11, iron);
    bar(1.5 * s, 2.43, 0.235, 0.06, 0.51, 0.024, s < 0 ? '#ff5a44' : dark);
    bar(0, 2.16 + s * 0.72, 0.2, 3.39, 0.076, 0.09, steel);
  }
  bar(0, 2.16, 0.193, 0.099, 1.44, 0.083, edge);
  for (const side of [-1, 1]) {
    const u = 0.72 * side;
    g.quad(
      at(u - 0.48, 2.71, 0.216),
      at(u - 0.26, 2.71, 0.216),
      at(u + 0.38, 1.61, 0.216),
      at(u + 0.16, 1.61, 0.216),
      side === 1 ? '#324955' : '#16303c',
    );
  }
  panel(g, at, smear(), 0.57, 2.25, 0.36, 0.7, 0.221);
  panel(g, at, stamp(1), 0.74, 1.72, 1.01, 0.36, 0.222);
  bar(-1.08, 1.95, 0.236, 0.9, 0.53, 0.064, black);
  panel(g, at, skin('screen', 1), -1.08, 1.95, 0.82, 0.45, 0.27);
  bar(-1.08, 1.93, 0.272, 0.78, 0.13, 0.007, dark);
  bar(-1.08, 1.93, 0.28, 0.75, 0.018, 0.008, '#ff7056');
  // Splinters track the gasket and force one corner of the blind open.
  for (let i = 0; i < 5; i++) {
    const p = at(-0.26 - i * 0.168, 2.71, 0.207);
    spike(g, ...p, -0.17 - rand() * 0.65, 0.053 + rand() * 0.03, 0.015, rand() * 0.22, rand);
  }
  for (let i = 0; i < 5; i++) {
    const u = 0.65 + rand() * 0.32;
    const shift = u - rand() * 0.18,
      from = at(u, 2.72, 0.225),
      bend = at(shift, 2.52, 0.225);
    g.tri(from, at(u + 0.013, 2.72, 0.225), bend, '#9cbaba');
    g.tri(bend, at(shift + 0.012, 2.51, 0.225), at(u + 0.11, 2.37, 0.225), edge);
  }
}

function storage(g: G, at: At, bar: Bar, archive: boolean, west: boolean) {
  const rand = seed(1554);
  const color = archive ? cold : west ? warm : '#7cd9d6';
  bar(0, 2.19, 0.108, 3.87, 1.47, 0.08, black);
  for (const s of [-1, 1]) {
    bar(0, 2.19 + 0.7 * s, 0.17, 3.92, 0.126, 0.17, steel);
    bar(1.9 * s, 2.18, 0.165, 0.09, 1.28, 0.14, iron);
  }
  // Cryo cells, capacitor fuses or coolant lines, all clamped at both ends.
  const count = archive ? 4 : west ? 6 : 3;
  for (let i = 0; i < count; i++) {
    const u = 3.43 * ((i + 0.5) / count - 0.5);
    const failed = archive ? i === 1 : west && i === 4;
    if (failed) {
      panel(g, at, stamp(archive ? 1 : 0), u, 2.18, 0.73, 1.29, 0.151);
      for (let j = 0; j < 4; j++) {
        const base = at(u + rand() * 0.27 - 0.135, 1.54, 0.179);
        if (archive) spike(g, ...base, 0.32 + rand() * 0.78, 0.063, 0.016, rand() * 0.24 - 0.12, rand);
        else {
          const offset = rand() * 0.24 - 0.12;
          wire(
            g,
            [base, at(u + offset, 1.82, 0.21), at(u + offset * 1.4, 1.91 + rand() * 0.17, 0.25)],
            0.018,
            j % 2 ? copper : dark,
          );
        }
      }
      continue;
    }
    if (archive) {
      bar(u, 2.19, 0.168, 0.71, 1.29, 0.098, dark);
      bar(u, 2.19, 0.206, 0.56, 1.09, 0.06, '#26505a');
      bar(u, 2.24, 0.233, 0.31, 0.87, 0.029, '#427a83');
      bar(u - 0.12, 2.25, 0.254, 0.025, 0.82, 0.017, cold);
    } else {
      const r = west ? 0.068 : 0.115;
      g.rod(at(u, 1.56, 0.154), at(u, 2.8, 0.154), r, west ? copper : steel, 7);
      for (const side of [-1, 1]) {
        const y = 2.16 + side * 0.43;
        g.rod(at(u, y - 0.061, 0.156), at(u, y + 0.061, 0.156), r + 0.026, iron, 6);
      }
      bar(u, 2.16, 0.158 + r, 0.047, 0.57, 0.011, color);
    }
    bar(u, 1.48, 0.265, 0.21, 0.034, 0.025, color);
  }
  if (!west && !archive) {
    for (const s of [-1, 1]) {
      const u = s * 0.58;
      g.rod(at(u, 2.22, 0.139), at(u, 2.22, 0.247), 0.211, edge, 10);
      g.rod(at(u, 2.22, 0.247), at(u, 2.22, 0.253), 0.179, black, 10);
      for (let i = -2; i <= 2; i++) {
        const dx = Math.sin(i * 0.86),
          dy = Math.cos(i * 0.86);
        g.rod(
          at(u + dx * 0.131, 2.22 + dy * 0.131, 0.259),
          at(u + dx * 0.159, 2.22 + dy * 0.159, 0.259),
          0.009,
          i === 2 ? '#e64735' : cold,
          3,
        );
      }
      g.rod(at(u, 2.22, 0.265), at(u + s * 0.112, 2.29, 0.265), 0.013, warm, 4);
    }
  }
}

/** Service-side bays face inward. One instrument set occupies each long wall. */
export function cabinet(g: G, at: At, bar: Bar, x: number, z: number) {
  if (z < -32 && x < 0) isolation(g, at, bar);
  else storage(g, at, bar, z < -32, x < 0);
}
