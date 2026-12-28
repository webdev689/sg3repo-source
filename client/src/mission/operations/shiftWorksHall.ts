// Permanent steel and moving mechanisms occupy separate batches. The upper
// working envelopes start above the cargo sling and clear all four entrances.
import type { Point } from '../render/g.ts';
import { brass, bone } from '../wreck/insignia.ts';
import { black, cold, copper, dark, edge, iron, steel, warm } from '../wreck/kit.ts';
import type { ExpeditionPlan, Room } from './expeditionPlan.ts';
import { cavern, cavernLife } from './shiftCaverns.ts';
import { alarm, amber, enamel, ice, pair, type Kit } from './shiftKit.ts';
import { street, tram } from './shiftStreet.ts';
import { weather } from './shiftVistas.ts';

function freight({ bar, block, panel }: Kit, room: Room) {
  const span = room.w - 2.4;
  for (const side of pair) {
    const z = side * 1.74;
    block(0, 11.4, z, span, 0.76, 0.27, iron);
    for (const y of [10.98, 11.82]) block(0, y, z, span, 0.17, 0.79, steel);
    for (let i = -5; i <= 5; i++) {
      const x = i * (span * 0.09);
      bar([x, 11.7, z], [x, room.h, z], 0.134, copper, 6);
      block(x, 11.44, z + side * 0.24, 0.32, 0.82, 0.21, brass);
      if (i % 3 === 0) block(x, 10.86, z, 2.58, 0.073, 0.39, amber);
    }
    // Numbered bins in the return line. All use the same wheelbase and
    // stop with the rear bogie short of the moving pickup's limit.
    const stop = side * (span * 0.5 - 5.2);
    block(stop, 8.32, 0, 7.14, 3.08, 3.64, side < 0 ? copper : iron);
    for (const s of pair) {
      const v = s * 1.88;
      for (let i = -7; i <= 7; i++) block(stop + i * 0.43, 8.32, v, 0.17, 3.14, 0.16, dark);
      for (const y of [6.76, 9.89]) block(stop, y, v, 7.31, 0.22, 0.24, steel);
      for (const b of pair) {
        const x = stop + 2.65 * b;
        block(x, 10.36, v, 0.56, 0.99, 0.41, iron);
        bar([x, 10.58, v - 0.28], [x, 10.58, v + 0.28], 0.39, black, 8);
        block(x, 9.92, v * 1.11, 0.57, 0.15, 0.09, amber);
      }
    }
    panel(enamel(side < 0 ? 'BAY 04' : 'BAY 05', warm), stop, 8.57, 2.021, 3.9, 0.85);
  }
}

function hook({ bar, block }: Kit, r: Room, t: number) {
  const travel = (r.w * 0.5 - 13.4) * Math.sin(t * 0.28);
  const hang = 7.19 + 0.76 * Math.sin(t * 0.56 + 1.13);
  block(travel, 10.41, 0, 3.89, 0.89, 4.38, copper);
  for (const s of pair) {
    const x = travel + s * 1.48;
    for (const b of pair) bar([x, 10, b * 1.4], [x, hang, b * 1.24], 0.056, steel, 5);
    block(x, hang, 0, 0.44, 0.41, 3.03, iron);
    block(x, 10.31, s * 2.23, 1.16, 0.23, 0.1, amber);
  }
  block(travel, hang, 0, 3.44, 0.22, 0.46, black);
}

// A segmented dish facing the ground. A smaller feed sits at its focus.
// Place the cells on a paraboloid, then incline the entire cradle.
function receiver({ g, p, bar, block }: Kit, r: Room) {
  const at = (radius: number, j: number): Point => {
    const angle = (j * Math.PI) / 12;
    const z = radius * Math.sin(angle);
    const fall = 0.071 * radius * radius;
    return [radius * Math.cos(angle), 14.4 - fall * 0.94 - z * 0.34, z * 0.94 - fall * 0.34];
  };
  for (let j = 0; j < 24; j++) {
    for (const n of [1, 2, 3]) {
      const a = at(n * 2, j),
        b = at(n * 2, j + 1);
      const c = at((n - 1) * 2, j + 1),
        d = at((n - 1) * 2, j);
      if (n === 1) g.tri(p(...a), p(...b), p(...c), steel);
      else g.quad(p(...a), p(...b), p(...c), p(...d), j % 3 === 0 ? edge : j % 2 ? iron : steel);
      bar(a, b, n === 3 ? 0.15 : 0.069, n === 3 ? copper : dark);
      if (j % 2 === 0) bar(a, d, 0.083, black);
    }
    if (j % 6 === 0) {
      bar(at(6, j), [0, 8.31, -2.08], 0.093, brass, 5);
      bar(at(6, j), [at(6, j)[0], r.h, at(6, j)[2]], 0.12, iron);
    }
  }
  block(0, 8.38, -2.12, 1.18, 0.74, 1.19, dark);
  for (const s of pair) block(s * 0.48, 8.33, -2.12, 0.27, 0.81, 1.24, copper);
  bar([0, 8.31, -2.12], [0, 9.35, -1.76], 0.36, steel, 8);
}

function gantry({ bar, block }: Kit, r: Room) {
  for (const side of pair) {
    const x = side * 6.6;
    block(x, 12.86, 0, 1.65, 0.92, 25.24, steel);
    for (const sign of pair) {
      const z = sign * 8.42;
      bar([x, 12.5, z], [x, r.h, z], 0.25, iron, 6);
      block(x, 11.91, z, 1.39, 1.43, 5.04, cold);
      block(x, 11.91, z, 1.42, 0.49, 5.12, alarm);
      block(x, 11.91, z, 1.43, 1.38, 0.49, alarm);
    }
    for (let i = -4; i <= 4; i++) block(x, 12.32, i * 0.67, 1.47, 0.21, 0.21, i % 3 ? dark : ice);
  }
}
function theatre({ bar, block }: Kit, t: number) {
  for (const side of pair) {
    const elbow: Point = [side * 3.8, 9.6, 1.24 * Math.sin(t * 0.29)];
    const x = side * 2.17,
      z = side * (2.3 + 0.29 * Math.sin(t * 0.24));
    const y = 7.13 + 0.83 * Math.sin(0.48 * t);
    bar([side * 6.6, 12.35, 0], elbow, 0.29, iron, 6);
    bar(elbow, [x, y, z], 0.24, steel, 6);
    block(...elbow, 1.18, 1.25, 1.19, cold);
    block(elbow[0], elbow[1], elbow[2] + 0.62, 0.66, 0.58, 0.12, dark);
    bar([x, y, z], [x, y + 0.45, z], 1.58, dark, 12);
    bar([x, y - 0.14, z], [x, y, z], 1.47, cold, 12);
    for (let j = 0; j < 7; j++) {
      const u = x + (j ? Math.sin((j * Math.PI) / 3) : 0),
        v = z + (j ? Math.cos((j * Math.PI) / 3) : 0);
      bar([u, y - 0.21, v], [u, y - 0.13, v], 0.38, iron, 6);
      bar([u, y - 0.26, v], [u, y - 0.19, v], 0.32, j ? ice : bone, 6);
    }
  }
}

function axle({ bar, block }: Kit, r: Room) {
  bar([0, 9, 0], [0, r.h, 0], 1.85, iron, 16);
  for (const side of pair)
    for (const sign of pair) {
      const x = 7.6 * side,
        z = 7.6 * sign;
      bar([0, 16, 0], [x, 16, z], 0.46, steel, 6);
      bar([x, 20, z], [0, 16, 0], 0.27, copper, 6);
      block(x, 16, z, 3.11, 0.79, 3.11, black);
      block(x, 15.64, z, 3.23, 0.12, 3.23, amber);
    }
  for (const y of [8.96, 9.74, 14.1]) bar([0, y, 0], [0, y + 0.32, 0], 2.19, y < 9 ? cold : black, 16);
}

// Each apartment travels with its floor, both reveals and its own lit windows.
// The true swept radius remains inside the four fixed transmission bearings.
function ring({ g, p, bar }: Kit, t: number) {
  const at = (j: number, radius: number, y: number): Point => {
    const a = (j * Math.PI) / 10 + t * 0.087;
    return [radius * Math.cos(a), y, radius * Math.sin(a)];
  };
  for (let j = 0; j < 20; j++) {
    const facet = (a: number, b: number, d: number, u: number, l: number, h: number, c: string) =>
      g.quad(p(...at(a, d, l)), p(...at(b, d, l)), p(...at(b, u, h)), p(...at(a, u, h)), c);
    facet(j, j + 1, 5.8, 8.2, 10.48, 10.48, j % 4 ? iron : copper);
    facet(j, j + 1, 5.8, 8.2, 13.35, 13.35, steel);
    facet(j, j + 1, 5.8, 5.8, 10.48, 13.35, dark);
    facet(j, j + 1, 8.2, 8.2, 10.48, 13.35, j % 4 ? edge : brass);
    facet(j + 0.05, j + 0.95, 8.22, 8.22, 10.9, 12.72, black);
    for (const gap of [0.14, 0.55]) {
      const light = j % 3 === 1 ? steel : (j * 3) % 7 > 3 ? warm : ice;
      facet(j + gap, j + gap + 0.3, 8.24, 8.24, 11.3, 12.31, light);
      facet(j + gap, j + gap + 0.3, 6.1, 7.53, 10.46, 10.46, light);
    }
    if (j % 5 === 0) {
      bar(at(j, 1.8, 11.7), at(j, 5.8, 11.7), 0.45, copper, 6);
      bar(at(j, 1.85, 12.6), at(j + 1, 5.8, 11.6), 0.16, iron);
    }
  }
}

export function worksHall(k: Kit, r: Room, plan: ExpeditionPlan) {
  switch (r.landmark) {
    case 'hold':
      return freight(k, r);
    case 'ring':
      return axle(k, r);
    case 'array':
      return receiver(k, r);
    case 'street':
      return street(k, r, plan);
    case 'theatre':
      return gantry(k, r);
    case undefined:
      return;
    case 'grove':
    case 'shaft':
    case 'sluice':
      return cavern(k, r, plan);
  }
}

export function movingWorks(k: Kit, r: Room, plan: ExpeditionPlan, t: number) {
  switch (r.landmark) {
    case 'hold':
      return hook(k, r, t);
    case 'ring':
      return ring(k, t);
    case 'array': {
      const { bar, block } = k;
      const lamp = weather(plan)[0];
      for (const s of pair) {
        const x = s * 2.8 * Math.cos(0.62 * t),
          z = s * 2.8 * Math.sin(0.62 * t);
        bar([0, 8, -2.12], [x, 8, -2.12 + z], 0.066, steel, 5);
        block(x, 8, z - 2.12, 0.29, 0.34, 0.29, lamp);
      }
      return;
    }
    case 'street':
      return tram(k, r, t);
    case 'theatre':
      return theatre(k, t);
    case undefined:
      return;
    case 'grove':
    case 'shaft':
    case 'sluice':
      return cavernLife(k, r, plan, t);
  }
}
