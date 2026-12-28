// Four occupied blocks stand on the four solid footprints on Foundry street.
// Access galleries cross over the carriageway. The passages at either end
// are left open at street level and lead to the adjoining departments.
import type { G } from '../render/g.ts';
import { black, copper, dark, edge, iron, steel, warm } from '../wreck/kit.ts';
import type { Cover, ExpeditionPlan, Room } from './expeditionPlan.ts';
import { random } from './land.ts';
import { amber, deck, enamel, ice, pair, sides, wallKit, type Kit } from './shiftKit.ts';

const names = ['LAUNDRY', 'BAKERY', 'FITTER', 'CANTEEN'];
const lights = [warm, '#bb7749', '#78a4a5', '#df9d68', '#263443'];
const shutter = ['#4a5a54', '#58413d', '#344358', '#4c4640'];

export function streetFront(g: G, c: Cover, i: number, seed: number) {
  const { x, z, w, h, d } = c;
  g.box(x, deck + h * 0.5, z, w - 0.06, h, d - 0.06, shutter[i]!);
  const rng = random(Math.imul(seed, 0x21a903) + i);
  for (const [j, side] of sides.entries()) {
    const k = wallKit(g, x, z, side);
    const { block, panel } = k;
    const width = j % 2 ? w : d;
    const span = j % 2 ? d : w;
    const v = width / 2;
    const bays = Math.max(1, Math.floor(span / 3.17)),
      cell = span / bays;
    for (let n = 0; n < bays; n++) {
      const u = cell * (n + 0.5 - bays / 2);
      block(u, 1.65, v, cell - 0.21, 3.32, 0.061, black);
      const door = n === Math.floor(bays / 2);
      if (door) {
        block(u, 1.4, v + 0.035, cell * 0.66, 2.82, 0.07, steel);
        for (let b = 0; b < 8; b++) block(u, 0.31 + b * 0.32, v + 0.079, cell * 0.65, 0.11, 0.036, iron);
        block(u, 0.23, v + 0.085, cell * 0.69, 0.21, 0.041, black);
        panel(enamel(names[i]!, amber), u, 3.26, v + 0.096, Math.min(3.67, cell - 0.12), 0.64);
      } else {
        block(u, 1.89, v + 0.038, cell * 0.81, 1.86, 0.064, rng() < 0.45 ? '#4d6260' : warm);
        for (const s of pair) {
          block(u + s * 0.38, 1.89, v + 0.081, 0.097, 1.93, 0.048, iron);
          block(u, 1.83 + s * 0.76, v + 0.078, cell * 0.89, 0.117, 0.051, dark);
        }
        for (let b = 0; b < 5; b++)
          block(u + (b - 2) * 0.41, 1.24, v + 0.074, 0.32, 0.26 + 0.37 * rng(), 0.062, b % 3 ? iron : copper);
      }
    }
    const levels = Math.floor((h - 4) / 3.06);
    for (let floor = 0; floor < levels; floor++) {
      const y = 4.14 + ((floor + 0.5) * (h - 4.14)) / levels;
      block(0, y - 1.32, v, span, 0.24, 0.28, iron);
      block(0, y - 1.23, v + 0.14, span, 0.066, 0.055, steel);
      for (let n = 0; n < bays; n++) {
        const u = cell * (n + 0.5 - bays / 2);
        block(u, y, v, cell * 0.84, 2.05, 0.091, black);
        const tone = rng() < 0.44 ? dark : lights[Math.floor(rng() * lights.length)]!;
        for (const s of pair) {
          const a = u + s * cell * 0.19;
          block(a, y, v + 0.036, cell * 0.34, 1.79, 0.036, tone);
          if (rng() < 0.71) {
            const drop = 0.24 + 1.47 * rng();
            block(a, y + 0.9 - drop / 2, v + 0.063, cell * 0.36, drop, 0.042, rng() < 0.4 ? edge : iron);
          }
        }
        if (rng() < 0.42) block(u + 0.13, y - 0.67, v + 0.092, cell * 0.59, 0.37, 0.061, copper);
        block(u, y - 0.51, v + 0.089, cell * 0.88, 0.075, 0.073, black);
      }
    }
  }
}

export function street({ bar, block }: Kit, r: Room, plan: ExpeditionPlan) {
  const span = r.w - 1.73;
  for (const side of pair) {
    block(0, 0.029, side * 2.82, span, 0.012, 0.14, amber);
    block(0, 11.7, side * 1.54, span, 0.45, 0.54, black);
    block(0, 11.4, side * 1.54, span, 0.14, 0.56, steel);
    for (let j = -7; j <= 7; j++) {
      const x = j * (span / 16);
      block(x, 0.022, side * 2.43, 0.84, 0.011, 0.16, steel);
      if (j % 2) bar([x, 11.71, side * 1.54], [x, r.h, side * 1.54], 0.115, iron, 5);
    }
    const u = side * (r.w * 0.25 + 1.2);
    block(u, 14.25, 0, 3.15, 0.53, 16.71, dark);
    for (const edge of pair) {
      const x = u + edge * 1.51;
      for (const y of [14.64, 15.19, 15.75]) bar([x, y, -7], [x, y, 7], 0.074, steel);
      for (let j = -4; j <= 4; j++) bar([x, 14.38, j * 1.44], [x, 15.77, j * 1.44], 0.059, iron);
      block(x, 13.95, 0, 0.18, 0.083, 9.8, plan.variant === 1 ? ice : amber);
    }
    for (let j = -5; j <= 5; j++) block(j * 0.41, 0.027, side * 4.88, 0.257, 0.012, 1.71, '#9d967f');
  }
}

// A stopped car dwells at each platform. The derivative is zero both
// before and after the stop so a passing doorway never jumps in view.
export function tram({ bar, block }: Kit, r: Room, t: number) {
  const fraction = Math.max(-1, Math.min(1, Math.sin(t * 0.17) * 1.24));
  const x = Math.sin(fraction * Math.PI * 0.5) * (r.w / 2 - 7);
  block(x, 9.07, 0, 9.9, 3.41, 3.28, copper);
  block(x, 7.36, 0, 10.2, 0.51, 3.52, iron);
  block(x, 7.06, 0, 8.72, 0.14, 2.67, black);
  for (const s of pair) {
    block(x, 8.56, s * 1.68, 9.92, 1.63, 0.12, dark);
    for (let j = -3; j <= 3; j++) {
      block(x + j * 1.31, 8.69, s * 1.76, 1.14, 1.19, 0.058, j === 0 ? iron : j === s ? ice : warm);
      block(x + j * 1.31, 8.86, s * 1.799, 1.18, 0.085, 0.045, black);
    }
    block(x, 7.66, s * 1.69, 9.97, 0.17, 0.21, amber);
    block(x + 4.97 * s, 8.9, 0, 0.19, 1.81, 2.88, black);
    block(x + 5.071 * s, 9.1, 0, 0.059, 1.23, 2.57, ice);
    for (const v of pair) {
      bar([x + 3.47 * s, 11.01, 1.13 * v], [x + 3.47 * s, 11.01, 1.68 * v], 0.39, black, 8);
      block(x + 4.98 * s, 7.71, v, 0.12, 0.31, 0.51, s < 0 ? warm : amber);
    }
  }
}
