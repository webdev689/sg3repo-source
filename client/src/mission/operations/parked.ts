// The abandoned traffic in the streets and yards. The bonnet faces +x. All trim sits on the body it belongs to,
// including on the burnt-out shell that still stops rounds.
import type { Colour, Point } from '../render/g.ts';
import type { Car } from './cityPlan.ts';
import { colony, sides, type Colony } from './colony.ts';
import { tone } from './ecology.ts';
import { hash, type Level } from './facades.ts';
import { bone, coal, frame, insetKit, lamp, orange, rust, steel, trim, yellow } from './siteKit.ts';

type Finish = { l: number; d: number; drop: number; col: number; pane: number };

export function parked(c: Colony, v: Car, level: Level, { l, d, drop, col, pane }: Finish) {
  const { kind, wreck, x, z, yaw } = v;
  const roll = (i: number) => hash(c.seed, Math.round(x * 20), Math.round(z * 20), i);
  const fleet = roll(1) < 0.48;
  const side = roll(2) < 0.5 ? 1 : -1;
  const end = roll(3) < 0.5 ? 1 : -1;
  // The oil turns with the vehicle. Keep its place in the street's stream even when a vehicle loses a wheel.
  const road = insetKit(c, x, z, yaw, c.seed);
  colony({ ...road, rnd: c.rnd }, c.terrain).stain(0, 0, l * 0.55, d * 0.72, wreck ? 0x1f1e1e : 0x2d2f30, 0.05);
  const { box, quad, tri } = insetKit(road, 0, 0, 0, c.seed, -drop);
  const half = d / 2;
  const stripe = wreck ? rust : fleet ? c.accent : bone;
  const cap = wreck ? tone(col, 0x211f20, 0.62) : tone(col, 0xe5e1ce, 0.24);
  const flank = (s: number, a: number, b: number, low: number, high: number, paint: Colour, out = 0.014) => {
    const t = s * (half + out);
    quad([a, low, t], [b, low, t], [b, high, t], [a, high, t], paint);
  };
  const plate = (u: number, a: number, b: number, low: number, high: number, paint: Colour) =>
    quad([u, low, a], [u, low, b], [u, high, b], [u, high, a], paint);

  // Sloping windshield, rear glass and side lights. The roof tapers in both directions.
  const cab = (back: number, front: number, flat: number, raked: number, base: number, top: number) => {
    const edge = half - 0.035;
    const lower = (a: number, s: number): Point => [a, base, s * edge];
    const upper = (a: number, s: number): Point => [a, top, s * (edge - 0.13)];
    for (const s of sides) {
      quad(lower(back, s), lower(front, s), upper(raked, s), upper(flat, s), pane);
      if (!level) {
        const post = kind === 'car' ? -0.22 : back + 0.18;
        quad(
          lower(post, s * 1.02),
          lower(post + 0.1, s * 1.02),
          upper(post + 0.1, s * 1.02),
          upper(post, s * 1.02),
          frame,
        );
        quad(
          lower(front - 0.1, s * 1.02),
          lower(front, s * 1.02),
          upper(raked, s * 1.02),
          upper(raked - 0.1, s * 1.02),
          col,
        );
      }
    }
    quad(lower(front, -1), lower(front, 1), upper(raked, 1), upper(raked, -1), pane);
    quad(lower(back, -1), lower(back, 1), upper(flat, 1), upper(flat, -1), kind === 'car' ? pane : col);
    box((flat + raked) / 2, top + 0.034, 0, raked - flat + 0.095, 0.1, d - 0.23, cap);
  };

  if (kind === 'car') {
    // A long-roof estate or a short fastback.
    box(0, 0.69, 0, l, 0.54, d, col);
    cab(fleet ? -2.12 : -1.67, 1.17, fleet ? -1.84 : -0.96, 0.56, 0.96, 1.43);
    if (level < 2) {
      box(0, 0.44, 0, l - 0.15, 0.15, d + 0.055, coal);
      const raised = wreck && end > 0;
      box(
        raised ? 1.6 : 1.66,
        raised ? 1.24 : 0.98,
        0,
        1.05,
        0.072,
        d - 0.16,
        raised ? rust : cap,
        0,
        0,
        raised ? 0.61 : -0.048,
      );
      for (const s of sides) {
        flank(s, -1.87, 1.96, 0.77, 0.84, fleet ? stripe : frame);
        if (level) continue;
        for (const u of [-1.04, -0.09]) flank(s, u, u + 0.2, 0.88, 0.93, trim);
        flank(s, -0.24, -0.21, 0.56, 0.94, frame, 0.023);
      }
    }
  } else if (kind === 'van') {
    // A crew shuttle has three ports where the service van carries a sliding tool locker.
    box(-0.99, 1.31, 0, 3.62, 1.72, d, col);
    box(1.81, 0.88, 0, 1.98, 0.86, d, col);
    cab(0.8, 2.63, 0.8, 2.09, 1.31, 2.1);
    for (const s of sides) {
      flank(s, -2.72, 2.71, 1.01, 1.18, stripe);
      if (fleet && level) flank(s, -2.62, 0.59, 1.34, 1.99, pane);
      else if (fleet) {
        for (let i = 0; i < 3; i++) flank(s, -2.62 + i * 1.1, -1.61 + i * 1.1, 1.34, 1.99, pane);
      } else if (!level) {
        flank(s, -2.59, 0.65, 1.32, 2.02, cap);
        for (let i = 0; i < 4; i++) flank(s, -2.44, -1.3, 1.39 + i * 0.14, 1.45 + i * 0.14, frame, 0.029);
      }
    }
    if (!level) {
      box(-0.99, 2.19, 0, 3.61, 0.085, d - 0.09, cap);
      plate(-2.82, -0.035, 0.035, 0.6, 2.16, frame);
      for (const s of sides) {
        for (const a of [-0.84, 0.78]) flank(s, a, a + 0.035, 0.55, 2.08, frame, 0.04);
        for (const a of [-0.7, 1.03]) flank(s, a, a + 0.25, 1.21, 1.27, trim, 0.036);
        flank(s, -2.69, 2.67, 0.53, 0.64, frame, 0.04);
        plate(-2.822, 0.12 * s, 0.91 * s, 1.29, 1.97, pane);
        if (wreck && s === side) box(-0.37, 1.15, s * (half + 0.25), 1.48, 1.29, 0.08, col, 0.34 * s, 0, -0.16);
      }
    }
  } else if (kind === 'truck') {
    // Corrugated freight or a refrigerated box with paired heat exchangers.
    box(-1.35, 2.02, 0, 5.7, 2.36, d, wreck ? tone(col, 0x713825, 0.48) : fleet ? cap : col);
    box(2.95, 1.03, 0, 2.5, 1.24, d, col);
    cab(1.71, 4.17, 1.73, 3.87, 1.65, 2.53);
    box(-1.19, 0.65, 0, 5.98, 0.43, d - 0.25, coal);
    if (level < 2) {
      for (const s of sides) {
        flank(s, -4.15, 1.44, 0.91, 1.13, stripe);
        flank(s, 1.74, 4.18, 1.18, 1.35, stripe);
        if (level) continue;
        if (fleet) {
          flank(s, -3.96, 1.23, 1.42, 2.85, frame);
          for (let i = 0; i < 5; i++) flank(s, -3.84, 1.1, 1.56 + 0.26 * i, 1.66 + 0.26 * i, cap, 0.03);
        } else {
          for (let i = 0; i < 8; i++) {
            if (wreck && s === side && i >= 2 && i <= 5) continue;
            flank(s, -4.06 + i * 0.74, -3.94 + i * 0.74, 1.2, 3.16, steel);
          }
        }
        for (const a of [-4.09, 1.38]) box(a, 2.03, s * half, 0.14, 2.37, 0.09, frame);
        plate(-4.221, 0.66 * s, 0.73 * s, 0.89, 3.16, trim);
      }
      if (!level) {
        box(1.64, 1.48, 0, 0.31, 1.96, 1.29, frame);
        box(2.23, 2.76, 0, 1.01, 0.31, d - 0.38, cap, 0, 0, -0.28);
        if (wreck) {
          // Torn cladding, with two lips folded away from the liner.
          const t = side * (half + 0.055),
            folded = side * (half + 0.43),
            shift = (roll(22) - 0.5) * 1.2;
          const at = (x: number, y: number, z = t): Point => [x + shift, y, z];
          const hole = [
            at(-2.94, 2.6),
            at(-2.09, 2.47),
            at(-1.51, 2.86),
            at(-1.15, 2.24),
            at(-0.25, 1.98),
            at(-1.3, 1.82),
            at(-1.88, 1.29),
            at(-2.26, 1.91),
          ];
          for (let i = 0; i < hole.length; i++)
            tri(hole[i]!, hole[(i + 1) % hole.length]!, at(-1.75, 2.06), i % 3 ? coal : 0x342829);
          tri(hole[0]!, hole[7]!, at(-2.66, 2.04, folded), rust);
          tri(hole[3]!, hole[4]!, at(-0.87, 2.43, folded), steel);
        }
      }
    }
  } else {
    // Long-haul coach or city bus with a second door.
    box(0, 1.7, 0, l, 2.54, d, col);
    box(fleet ? 0 : -1.9, 3.065, 0, fleet ? 9.4 : 5.8, 0.23, d - 0.51, steel);
    plate(6.018, -1.21, 1.21, 1.39, 2.65, pane);
    for (const s of sides) {
      flank(s, -5.94, 5.94, 1.02, 1.31, stripe);
      const n = level ? 1 : fleet ? 10 : 8;
      for (let i = 0; i < n; i++) {
        const a = -5.78 + (11.56 * i) / n;
        const b = a + 11.56 / n - (level ? 0 : 0.1);
        flank(s, a, b, 1.52, 2.62, pane);
        if (!level && wreck && s === side && (i === 0 || roll(25 + i) < 0.46)) {
          const t = s * (half + 0.031),
            edge = 0.23 + roll(36 + i) * 0.51,
            nick = (u: number, h: number): Point => [a + (b - a) * u, h, t];
          tri(nick(0, 2.62), nick(edge, 2.62), nick(edge * 0.4, 2.49 - roll(47 + i) * 0.41), 0x47585b);
          tri(nick(edge, 2.62), nick(1, 2.62), nick(0.93, 2.45 - roll(58 + i) * 0.23), 0x394949);
          tri(nick(0, 1.52), nick(edge, 1.52), nick(edge * 0.6, 1.58 + roll(69 + i) * 0.29), 0x516163);
          tri(nick(1, 1.52), nick(0.86, 1.52), nick(1, 1.71 + roll(80 + i) * 0.32), 0x47585b);
        }
      }
      if (level) continue;
      for (const u of fleet ? [-1.4, 4.52] : [4.52]) {
        flank(s, u, u + 1.12, 0.54, 2.69, frame, 0.047);
        for (let i = 0; i < 2; i++) flank(s, u + 0.06 + 0.53 * i, u + 0.49 + 0.53 * i, 0.98, 2.51, pane, 0.062);
      }
      for (let i = 0; i < 4; i++) flank(s, -5.86, -4.74, 0.55 + i * 0.11, 0.61 + i * 0.11, coal);
    }
    if (!level) {
      plate(6.038, -0.046, 0.046, 1.39, 2.65, frame);
      plate(6.018, -0.94, 0.94, 2.69, 2.9, coal);
      for (const a of [-0.76, -0.56, -0.36]) plate(6.039, a, a + 0.1, 2.73, 2.86, wreck ? rust : yellow);
    }
  }

  if (!level) {
    const nose = l / 2;
    const wide = half - 0.5;
    const grille = kind === 'car' ? 0.9 : kind === 'truck' ? 1.45 : 1.16;
    plate(nose + 0.014, -wide, wide, 0.61, grille, coal);
    for (let y = 0.67; y < grille - 0.02; y += 0.13)
      plate(nose + 0.029, -wide + 0.04, wide - 0.04, y, y + 0.035, steel);
    for (const s of sides) {
      const out = s * (half - 0.06);
      plate(nose + 0.015, s * (wide + 0.04), out, 0.66, 0.91, frame);
      plate(nose + 0.032, s * (wide + 0.09), out - s * 0.04, 0.72, 0.86, wreck ? coal : lamp);
      plate(nose + 0.035, out - s * 0.08, out - s * 0.02, 0.69, 0.89, wreck ? rust : orange);
      plate(-nose - 0.015, s * (wide + 0.09), out, 0.68, 0.87, wreck ? coal : 0xa13a2e);
    }
    if (wreck) {
      for (let i = 0; i < 7; i++) {
        const u = (roll(4 + i) - 0.5) * (l - 0.5),
          t = side * (half + 0.12 + 0.29 * roll(11 + i));
        road.tri([u, 0.064, t], [u + 0.13, 0.065, t + 0.039], [u + 0.051, 0.063, t + 0.15], i % 3 ? 0x58696c : rust);
      }
    }
  }
  return { side, end };
}
